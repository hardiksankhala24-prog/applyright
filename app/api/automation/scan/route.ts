import { NextResponse } from "next/server";
import { load } from "cheerio";
import { SOURCES, KEYWORDS } from "@/lib/sources";
import { adminDb } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

function absolute(href: string, base: string) {
  try { return new URL(href, base).toString(); } catch { return null; }
}

function isOfficial(url: string, hosts: readonly string[]) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return hosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch { return false; }
}

function looksRelevant(text: string, href: string) {
  const haystack = `${text} ${href}`.toLowerCase();
  return KEYWORDS.some((k) => haystack.includes(k.toLowerCase())) || /\.pdf(?:\?|$)/i.test(href);
}

type SourceResult = { source: string; scanned: number; discovered: number; error?: string };

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return NextResponse.json({ error: "Missing server Supabase configuration" }, { status: 500 });
  }

  const startedAt = new Date().toISOString();
  const report: SourceResult[] = [];

  for (const source of SOURCES) {
    const row: SourceResult = { source: source.name, scanned: 0, discovered: 0 };
    try {
      const response = await fetch(source.url, {
        headers: { "User-Agent": "APPLYRIGHT-OpportunityMonitor/1.1 (public-page monitoring)" },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`);
      const $ = load(await response.text());
      const found = new Map<string, { title: string; url: string; pdf: string | null }>();

      $("a[href]").each((_, el) => {
        const title = $(el).text().replace(/\s+/g, " ").trim().slice(0, 240);
        const href = absolute(String($(el).attr("href") || ""), source.url);
        if (!href || !title || !isOfficial(href, source.allowedHosts) || !looksRelevant(title, href)) return;
        found.set(href, { title, url: href, pdf: /\.pdf(?:$|\?)/i.test(href) ? href : null });
      });

      row.scanned = found.size;
      for (const item of found.values()) {
        const { data, error } = await adminDb
          .from("discovered_items")
          .upsert({
            source_name: source.name,
            title: item.title,
            source_url: item.url,
            notification_url: item.pdf,
            status: "needs_review",
          }, { onConflict: "source_url", ignoreDuplicates: true })
          .select("id");
        if (error) throw new Error(`Database save failed: ${error.message}`);
        // With ignoreDuplicates, returned rows are only newly inserted records.
        row.discovered += data?.length ?? 0;
      }
    } catch (e) {
      row.error = e instanceof Error ? e.message : "Unknown scanner error";
    }
    report.push(row);
  }

  const successful = report.filter((r) => !r.error).length;
  const failed = report.length - successful;
  const linksFound = report.reduce((n, r) => n + r.scanned, 0);
  const newLinks = report.reduce((n, r) => n + r.discovered, 0);
  const status = successful === 0 ? "failed" : failed > 0 ? "partial" : "success";
  const finishedAt = new Date().toISOString();

  const { error: historyError } = await adminDb.from("scan_runs").insert({
    started_at: startedAt,
    finished_at: finishedAt,
    status,
    total_sources: report.length,
    successful_sources: successful,
    failed_sources: failed,
    links_found: linksFound,
    new_links: newLinks,
    report,
  });

  if (historyError) {
    return NextResponse.json({
      ok: false,
      error: `Scan completed, but history could not be saved: ${historyError.message}`,
      scanned_at: finishedAt,
      report,
    }, { status: 500 });
  }

  return NextResponse.json({
    ok: failed === 0,
    status,
    scanned_at: finishedAt,
    summary: { total_sources: report.length, successful_sources: successful, failed_sources: failed, links_found: linksFound, new_links: newLinks },
    note: "Detected links remain in the admin review queue; they are never auto-published.",
    report,
  });
}
