import { NextResponse } from "next/server";
import { load } from "cheerio";
import { SOURCES, KEYWORDS } from "@/lib/sources";
import { adminDb } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type SourceResult = {
  source: string;
  scanned: number;
  discovered: number;
  error?: string;
};

function absolute(href: string, base: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function isOfficial(url: string, hosts: readonly string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return hosts.some((allowedHost) =>
      host === allowedHost || host.endsWith(`.${allowedHost}`)
    );
  } catch {
    return false;
  }
}

function looksRelevant(text: string, href: string): boolean {
  const haystack = `${text} ${href}`.toLowerCase();
  return (
    KEYWORDS.some((keyword) => haystack.includes(keyword.toLowerCase())) ||
    /\.pdf(?:\?|$)/i.test(href)
  );
}

export async function GET(req: Request) {
  // Keep the endpoint private: only Vercel Cron (or an authorized caller) can run it.
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

  const startedAt = new Date().toISOString();
  const report: SourceResult[] = [];

  // Create a history row immediately so a started scan is visible in Monitoring.
  const { data: run, error: startError } = await adminDb
    .from("scan_runs")
    .insert({
      started_at: startedAt,
      status: "running",
      total_sources: SOURCES.length,
      report: [],
    })
    .select("id")
    .single();

  if (startError || !run) {
    return NextResponse.json(
      {
        error: `Could not start scan history: ${startError?.message ?? "No scan record returned"}`,
      },
      { status: 500 }
    );
  }

  try {
    for (const source of SOURCES) {
      const row: SourceResult = {
        source: source.name,
        scanned: 0,
        discovered: 0,
      };

      try {
        const response = await fetch(source.url, {
          headers: {
            "User-Agent":
              "APPLYRIGHT-OpportunityMonitor/1.0 (public-page monitoring; contact: admin@applyright.in)",
          },
          signal: AbortSignal.timeout(15000),
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Source returned HTTP ${response.status}`);
        }

        const html = await response.text();
        const $ = load(html);
        const found = new Map<
          string,
          { title: string; url: string; pdf: string | null }
        >();

        $("a[href]").each((_, element) => {
          const title = $(element)
            .text()
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 240);

          const href = absolute(
            String($(element).attr("href") || ""),
            source.url
          );

          if (
            !href ||
            !title ||
            !isOfficial(href, source.allowedHosts) ||
            !looksRelevant(title, href)
          ) {
            return;
          }

          found.set(href, {
            title,
            url: href,
            pdf: /\.pdf(?:$|\?)/i.test(href) ? href : null,
          });
        });

        row.scanned = found.size;

        for (const item of found.values()) {
          const { data, error } = await adminDb
            .from("discovered_items")
            .upsert(
              {
                source_name: source.name,
                title: item.title,
                source_url: item.url,
                notification_url: item.pdf,
                status: "needs_review",
                detected_at: new Date().toISOString(),
              },
              { onConflict: "source_url", ignoreDuplicates: true }
            )
            .select("id");

          if (error) {
            throw new Error(`Database save failed: ${error.message}`);
          }

          // With ignoreDuplicates, returned rows represent newly inserted items.
          row.discovered += data?.length ?? 0;
        }
      } catch (error) {
        if (error instanceof Error) {
          const cause = (error as Error & { cause?: unknown }).cause;
          if (cause && typeof cause === "object") {
            const details = cause as { code?: string; message?: string };
            row.error = [
              error.message,
              details.code ? `code=${details.code}` : "",
              details.message ? `cause=${details.message}` : "",
            ].filter(Boolean).join(" | ");
          } else {
            row.error = error.message;
          }
        } else {
          row.error = "Unknown scanner error";
        }
      }

      report.push(row);
    }

    const successfulSources = report.filter((item) => !item.error).length;
    const failedSources = report.length - successfulSources;
    const linksFound = report.reduce((total, item) => total + item.scanned, 0);
    const newLinks = report.reduce(
      (total, item) => total + item.discovered,
      0
    );

    const status =
      successfulSources === 0
        ? "failed"
        : failedSources > 0
          ? "partial"
          : "success";

    const finishedAt = new Date().toISOString();

    const { error: finishError } = await adminDb
      .from("scan_runs")
      .update({
        finished_at: finishedAt,
        status,
        total_sources: report.length,
        successful_sources: successfulSources,
        failed_sources: failedSources,
        links_found: linksFound,
        new_links: newLinks,
        report,
      })
      .eq("id", run.id);

    if (finishError) {
      return NextResponse.json(
        {
          ok: false,
          error: `Scan finished, but history update failed: ${finishError.message}`,
          scanned_at: finishedAt,
          report,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: failedSources === 0,
      status,
      scanned_at: finishedAt,
      summary: {
        total_sources: report.length,
        successful_sources: successfulSources,
        failed_sources: failedSources,
        links_found: linksFound,
        new_links: newLinks,
      },
      note:
        "Detected links remain in the admin review queue; they are never auto-published.",
      report,
    });
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const message =
      error instanceof Error ? error.message : "Unknown scanner error";

    await adminDb
      .from("scan_runs")
      .update({
        finished_at: finishedAt,
        status: "failed",
        failed_sources: SOURCES.length,
        report: [...report, { source: "Scanner", scanned: 0, discovered: 0, error: message }],
      })
      .eq("id", run.id);

    return NextResponse.json(
      { ok: false, status: "failed", error: message, scanned_at: finishedAt },
      { status: 500 }
    );
  }
}
