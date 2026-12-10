import { NextResponse } from "next/server";
import { load } from "cheerio";
import { SOURCES, KEYWORDS } from "@/lib/sources";
import { adminDb } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

function absolute(href: string, base: string) {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function isOfficial(url: string, hosts: readonly string[]) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return hosts.some(
      h => host === h || host.endsWith("." + h)
    );
  } catch {
    return false;
  }
}

function looksRelevant(text: string, href: string) {
  const haystack = `${text} ${href}`.toLowerCase();

  return (
    KEYWORDS.some(k => haystack.includes(k.toLowerCase())) ||
    /\.(pdf)(\?|$)/i.test(href)
  );
}

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");

  if (
    !process.env.CRON_SECRET ||
    auth !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL
  ) {
    return NextResponse.json(
      { error: "Missing server Supabase configuration" },
      { status: 500 }
    );
  }

  const report: {
    source: string;
    scanned: number;
    discovered: number;
    error?: string;
  }[] = [];

  for (const source of SOURCES) {
    const row = {
      source: source.name,
      scanned: 0,
      discovered: 0
    } as {
      source: string;
      scanned: number;
      discovered: number;
      error?: string;
    };

    try {
      const response = await fetch(source.url, {
        headers: {
          "User-Agent":
            "APPLYRIGHT-OpportunityMonitor/1.0 (public-page monitoring; contact: admin@applyright.in)"
        },
        signal: AbortSignal.timeout(18000),
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(
          `Source returned HTTP ${response.status}`
        );
      }

      const html = await response.text();
      const $ = load(html);

      const found = new Map<
        string,
        { title: string; url: string; pdf: string | null }
      >();

      $("a[href]").each((_, el) => {
        const title = $(el)
          .text()
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 240);

        const href = absolute(
          String($(el).attr("href") || ""),
          source.url
        );

        if (
          !href ||
          !title ||
          !isOfficial(href, source.allowedHosts)
        ) {
          return;
        }

        if (!looksRelevant(title, href)) {
          return;
        }

        const pdf = /\.pdf(?:$|\?)/i.test(href)
          ? href
          : null;

        found.set(href, {
          title,
          url: href,
          pdf
        });
      });

      row.scanned = found.size;

      const items = Array.from(found.values());

      for (let i = 0; i < items.length; i++) {
        const item = items[i];

        const { error } = await adminDb
          .from("discovered_items")
          .upsert(
            {
              source_name: source.name,
              title: item.title,
              source_url: item.url,
              notification_url: item.pdf,
              status: "needs_review",
              detected_at: new Date().toISOString()
            },
            {
              onConflict: "source_url",
              ignoreDuplicates: true
            }
          );

        if (error) {
          throw new Error(
            "Database save failed: " + error.message
          );
        }

        row.discovered++;
      }

    } catch (e) {
      row.error =
        e instanceof Error
          ? e.message
          : "Unknown scanner error";
    }

    report.push(row);
  }

  return NextResponse.json({
    ok: true,
    scanned_at: new Date().toISOString(),
    note:
      "Detected links are stored in the review queue. They are not published automatically until checked.",
    report
  });
}
