import { NextResponse } from "next/server";
import { load } from "cheerio";
import { SOURCES, KEYWORDS } from "@/lib/sources";
import { adminDb } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type Source = (typeof SOURCES)[number];

type Candidate = {
  title: string;
  url: string;
  pdf: string | null;
};

type ErrorType =
  | "timeout"
  | "http_error"
  | "tls_error"
  | "network_error"
  | "validation_error"
  | "unknown_error";

type SourceResult = {
  source: string;
  scanned: number;
  discovered: number;
  attempts: number;
  http_status?: number;
  duration_ms: number;
  error_type?: ErrorType;
  error?: string;
};

const CONFIG = {
  timeoutMs: 14000,
  maxAttempts: 2,
  batchSize: 5,
  retryDelayMs: 600,
  maxHtmlSize: 5_000_000,
};

const EXCLUDED_TERMS = [
  "sitemap",
  "privacy policy",
  "feedback",
  "faq",
  "helpdesk",
  "help desk",
  "skip to content",
  "terms and conditions",
  "contact us",
  "about us",
];

const EXTRA_KEYWORDS = [
  "recruitment notice",
  "recruitment advertisement",
  "application form",
  "selection process",
  "scholarship application",
  "merit list",
  "counselling",
  "entrance examination",
  "prospectus",
  "apprenticeship",
  "skill training",
  "training programme",
  "training program",
  "भर्ती",
  "विज्ञप्ति",
  "विज्ञापन",
  "रिक्त पद",
  "रिक्तियां",
  "छात्रवृत्ति",
  "छात्रवृत्तियां",
  "प्रवेश",
  "प्रवेश प्रक्रिया",
  "मेरिट सूची",
  "कौशल विकास",
  "प्रशिक्षण",
  "इंटर्नशिप",
  "अप्रेंटिस",
];

const ALL_KEYWORDS = Array.from(
  new Set(
    [...KEYWORDS, ...EXTRA_KEYWORDS].map((item) =>
      item.normalize("NFC").toLowerCase()
    )
  )
);

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorMessage(error: unknown): string {
  const err = error as {
    name?: string;
    message?: string;
    cause?: {
      code?: string;
      message?: string;
    };
  };

  return (
    [err?.name, err?.message, err?.cause?.code, err?.cause?.message]
      .filter(Boolean)
      .join(" | ") || "Unknown error"
  );
}

function classifyError(error: unknown, httpStatus?: number): ErrorType {
  if (httpStatus && httpStatus >= 400) {
    return "http_error";
  }

  const msg = getErrorMessage(error).toLowerCase();

  if (msg.includes("aborterror") || msg.includes("aborted") || msg.includes("timeout")) {
    return "timeout";
  }

  if (
    msg.includes("certificate") ||
    msg.includes("cert_") ||
    msg.includes("ssl") ||
    msg.includes("tls") ||
    msg.includes("legacy renegotiation")
  ) {
    return "tls_error";
  }

  if (
    msg.includes("outside its approved domain") ||
    msg.includes("unsupported content type") ||
    msg.includes("exceeded the allowed size") ||
    msg.includes("empty page")
  ) {
    return "validation_error";
  }

  if (
    msg.includes("fetch failed") ||
    msg.includes("enotfound") ||
    msg.includes("eai_again") ||
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("socket") ||
    msg.includes("network")
  ) {
    return "network_error";
  }

  return "unknown_error";
}

function isRetryable(error: unknown): boolean {
  const type = classifyError(error);
  if (type === "tls_error" || type === "validation_error") {
    return false;
  }
  return type === "network_error" || type === "http_error";
}

function absolute(href: string, base: string): string | null {
  try {
    const url = new URL(href, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function isOfficial(url: string, hosts: readonly string[]): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hosts.some((allowedHost) => {
      const allowed = allowedHost.toLowerCase();
      return hostname === allowed || hostname.endsWith(`.${allowed}`);
    });
  } catch {
    return false;
  }
}

function cleanText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 240);
}

function looksRelevant(...values: string[]): boolean {
  const text = values.join(" ").normalize("NFC").toLowerCase();

  if (EXCLUDED_TERMS.some((term) => text.includes(term))) {
    return false;
  }

  return ALL_KEYWORDS.some((keyword) => text.includes(keyword));
}

function getPdfTitle(url: string): string {
  try {
    const filename = new URL(url).pathname.split("/").pop() || "";
    return decodeURIComponent(filename)
      .replace(/\.pdf$/i, "")
      .replace(/[-_]/g, " ")
      .trim()
      .slice(0, 240);
  } catch {
    return "Official opportunity document";
  }
}

function extractCandidates(
  html: string,
  baseUrl: string,
  allowedHosts: readonly string[]
): Candidate[] {
  const $ = load(html);
  const found = new Map<string, Candidate>();

  $("a[href]").each((_, element) => {
    const anchor = $(element);
    const rawHref = String(anchor.attr("href") || "");
    const url = absolute(rawHref, baseUrl);

    if (!url || !isOfficial(url, allowedHosts)) {
      return;
    }

    const anchorText = cleanText(anchor.text());
    const titleAttribute = cleanText(anchor.attr("title") || "");
    const ariaLabel = cleanText(anchor.attr("aria-label") || "");
    const parentText = cleanText(anchor.parent().text());
    const sectionText = cleanText(
      anchor.closest("tr, li, article, section").text()
    );

    const isPdf = /\.pdf(?:$|\?)/i.test(url);

    if (
      !looksRelevant(
        anchorText,
        titleAttribute,
        ariaLabel,
        rawHref,
        url,
        parentText,
        sectionText
      )
    ) {
      return;
    }

    const title =
      anchorText ||
      titleAttribute ||
      ariaLabel ||
      (isPdf ? getPdfTitle(url) : "Official opportunity notification");

    found.set(url, {
      title,
      url,
      pdf: isPdf ? url : null,
    });
  });

  return Array.from(found.values());
}

function getIndiaDate(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

async function fetchSource(
  source: Source,
  onAttempt: (attempt: number, status?: number) => void
): Promise<{
  html: string;
  finalUrl: string;
  httpStatus: number;
}> {
  let lastError: unknown = new Error("Source request failed");

  for (let attempt = 1; attempt <= CONFIG.maxAttempts; attempt++) {
    onAttempt(attempt);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONFIG.timeoutMs);

    try {
      const response = await fetch(source.url, {
        method: "GET",
        headers: {
          "User-Agent": "APPLYRIGHT-OpportunityMonitor/1.0 (+https://applyright.vercel.app)",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: controller.signal,
        cache: "no-store",
        redirect: "follow",
      });

      onAttempt(attempt, response.status);

      if (!response.ok) {
        const statusError = new Error(`HTTP ${response.status}`);
        await response.body?.cancel().catch(() => {});

        if (
          attempt < CONFIG.maxAttempts &&
          RETRYABLE_STATUSES.has(response.status)
        ) {
          lastError = statusError;
          await sleep(CONFIG.retryDelayMs);
          continue;
        }

        throw statusError;
      }

      if (!isOfficial(response.url || source.url, source.allowedHosts)) {
        throw new Error("Source redirected outside its approved domain");
      }

      const contentType = response.headers.get("content-type") || "";
      if (
        contentType &&
        !contentType.includes("text/html") &&
        !contentType.includes("application/xhtml+xml")
      ) {
        throw new Error(`Unsupported content type: ${contentType}`);
      }

      const contentLength = Number(response.headers.get("content-length") || 0);
      if (contentLength > CONFIG.maxHtmlSize) {
        throw new Error("Source response exceeded the allowed size");
      }

      const html = await response.text();
      if (Buffer.byteLength(html, "utf8") > CONFIG.maxHtmlSize) {
        throw new Error("Source HTML exceeded the allowed size");
      }

      if (!html.trim()) {
        throw new Error("Source returned an empty page");
      }

      return {
        html,
        finalUrl: response.url || source.url,
        httpStatus: response.status,
      };
    } catch (error) {
      lastError = error;

      if (attempt >= CONFIG.maxAttempts || !isRetryable(error)) {
        throw error;
      }

      await sleep(CONFIG.retryDelayMs);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError;
}

async function saveDiscoveries(
  candidates: Candidate[],
  sourceName: string
): Promise<number> {
  if (candidates.length === 0) {
    return 0;
  }

  const uniqueCandidates = Array.from(
    new Map(candidates.map((item) => [item.url, item])).values()
  );

  const urls = uniqueCandidates.map((item) => item.url);

  const { data: existing, error: lookupError } = await adminDb
    .from("discovered_items")
    .select("source_url")
    .in("source_url", urls);

  if (lookupError) {
    throw new Error(`Duplicate check failed: ${lookupError.message}`);
  }

  const existingUrls = new Set((existing || []).map((item) => item.source_url));
  const newCandidates = uniqueCandidates.filter(
    (item) => !existingUrls.has(item.url)
  );

  if (newCandidates.length === 0) {
    return 0;
  }

  const rows = newCandidates.map((item) => ({
    source_name: sourceName,
    title: item.title,
    source_url: item.url,
    notification_url: item.pdf,
    status: "needs_review",
    detected_at: new Date().toISOString(),
  }));

  const { data, error } = await adminDb
    .from("discovered_items")
    .insert(rows)
    .select("id");

  if (error) {
    throw new Error(`Discovery save failed: ${error.message}`);
  }

  return data?.length ?? 0;
}

async function scanSource(source: Source): Promise<SourceResult> {
  const started = Date.now();
  const result: SourceResult = {
    source: source.name,
    scanned: 0,
    discovered: 0,
    attempts: 0,
    duration_ms: 0,
  };

  try {
    const fetched = await fetchSource(source, (attempt, status) => {
      result.attempts = attempt;
      if (typeof status === "number") {
        result.http_status = status;
      }
    });

    result.http_status = fetched.httpStatus;

    const candidates = extractCandidates(
      fetched.html,
      fetched.finalUrl,
      source.allowedHosts
    );

    result.scanned = candidates.length;
    result.discovered = await saveDiscoveries(candidates, source.name);
  } catch (error) {
    result.error_type = classifyError(error, result.http_status);
    result.error = getErrorMessage(error);
  } finally {
    result.duration_ms = Date.now() - started;
  }

  return result;
}

async function closeExpiredOpportunities(): Promise<{
  closed: number;
  error: string | null;
}> {
  const today = getIndiaDate();

  const { data, error } = await adminDb
    .from("opportunities")
    .update({ status: "Closed" })
    .eq("status", "Open")
    .lt("last_date", today)
    .select("id");

  if (error) {
    return {
      closed: 0,
      error: error.message,
    };
  }

  return {
    closed: data?.length ?? 0,
    error: null,
  };
}

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");

  if (
    !process.env.CRON_SECRET ||
    auth !== `Bearer ${process.env.CRON_SECRET}`
  ) {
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

  const { data: run, error: startError } = await adminDb
    .from("scan_runs")
    .insert({
      started_at: startedAt,
      status: "running",
      total_sources: SOURCES.length,
      successful_sources: 0,
      failed_sources: 0,
      links_found: 0,
      new_links: 0,
      report: [],
    })
    .select("id")
    .single();

  if (startError || !run) {
    return NextResponse.json(
      {
        ok: false,
        error: `Could not create scan history: ${
          startError?.message || "Unknown database error"
        }`,
      },
      { status: 500 }
    );
  }

  const report: SourceResult[] = [];

  try {
    const autoClose = await closeExpiredOpportunities();

    for (let index = 0; index < SOURCES.length; index += CONFIG.batchSize) {
      const batch = SOURCES.slice(index, index + CONFIG.batchSize);
      const batchResults = await Promise.all(
        batch.map((source) => scanSource(source))
      );
      report.push(...batchResults);
    }

    const successfulSources = report.filter((item) => !item.error).length;
    const failedSources = report.length - successfulSources;

    const linksFound = report.reduce((total, item) => total + item.scanned, 0);
    const newLinks = report.reduce((total, item) => total + item.discovered, 0);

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
        total_sources: SOURCES.length,
        successful_sources: successfulSources,
        failed_sources: failedSources,
        links_found: linksFound,
        new_links: newLinks,
        report,
      })
      .eq("id", run.id);

    if (finishError) {
      throw new Error(`Scan history update failed: ${finishError.message}`);
    }

    return NextResponse.json({
      ok: failedSources === 0,
      status,
      scanned_at: finishedAt,
      summary: {
        total_sources: SOURCES.length,
        successful_sources: successfulSources,
        failed_sources: failedSources,
        links_found: linksFound,
        new_links: newLinks,
        auto_closed_opportunities: autoClose.closed,
        auto_close_error: autoClose.error,
      },
      note: "All discoveries require manual administrator approval. No opportunity is automatically published.",
      report,
    });
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const message = getErrorMessage(error);

    const failureReport: SourceResult[] = [
      ...report,
      {
        source: "Scanner",
        scanned: 0,
        discovered: 0,
        attempts: 0,
        duration_ms: 0,
        error_type: classifyError(error),
        error: message,
      },
    ];

    const { error: historyError } = await adminDb
      .from("scan_runs")
      .update({
        finished_at: finishedAt,
        status: "failed",
        total_sources: SOURCES.length,
        successful_sources: report.filter((item) => !item.error).length,
        failed_sources:
          SOURCES.length - report.filter((item) => !item.error).length,
        links_found: report.reduce((total, item) => total + item.scanned, 0),
        new_links: report.reduce((total, item) => total + item.discovered, 0),
        report: failureReport,
      })
      .eq("id", run.id);

    if (historyError) {
      console.error("Failed to update scan history:", historyError.message);
    }

    console.error("ApplyRight scanner error:", message);

    return NextResponse.json(
      {
        ok: false,
        status: "failed",
        error: message,
        scanned_at: finishedAt,
        report: failureReport,
      },
      { status: 500 }
    );
  }
}