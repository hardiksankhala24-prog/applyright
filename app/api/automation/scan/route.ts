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
  attempts?: number;
  error?: string;
};

type Candidate = {
  title: string;
  url: string;
  pdf: string | null;
};

const REQUEST_TIMEOUT_MS = 6500;
const MAX_ATTEMPTS = 2;
const BATCH_SIZE = 3;

const EXCLUDED_TERMS = [
  "sitemap",
  "policy",
  "feedback",
  "faq",
  "helpdesk",
  "help desk",
  "skip to content",
  "privacy",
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

const ALL_KEYWORDS = [
  ...KEYWORDS,
  ...EXTRA_KEYWORDS,
].map((keyword) =>
  keyword.normalize("NFC").toLowerCase()
);

const RETRYABLE_STATUSES = new Set<number>([
  429,
  500,
  502,
  503,
  504,
]);

function absolute(
  href: string,
  base: string
): string | null {
  try {
    const url = new URL(href, base);

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:"
    ) {
      return null;
    }

    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function isOfficial(
  url: string,
  hosts: readonly string[]
): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();

    return hosts.some((allowedHost) => {
      const allowed = allowedHost.toLowerCase();

      return (
        host === allowed ||
        host.endsWith(`.${allowed}`)
      );
    });
  } catch {
    return false;
  }
}

function cleanText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

function looksRelevant(...values: string[]): boolean {
  const details = values
    .join(" ")
    .normalize("NFC")
    .toLowerCase();

  if (
    EXCLUDED_TERMS.some((term) =>
      details.includes(term)
    )
  ) {
    return false;
  }

  return ALL_KEYWORDS.some((term) =>
    details.includes(term)
  );
}

function getPdfTitle(url: string): string {
  try {
    const filename =
      new URL(url).pathname.split("/").pop() || "";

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

    const rawHref = String(
      anchor.attr("href") || ""
    );

    const url = absolute(rawHref, baseUrl);

    if (!url || !isOfficial(url, allowedHosts)) {
      return;
    }

    const anchorText = cleanText(anchor.text());

    const titleAttribute = cleanText(
      anchor.attr("title") || ""
    );

    const ariaLabel = cleanText(
      anchor.attr("aria-label") || ""
    );

    const parentText = cleanText(
      anchor.parent().text()
    );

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
      (isPdf
        ? getPdfTitle(url)
        : "Official opportunity notification");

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

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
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

  return [
    err.name,
    err.message,
    err.cause?.code,
    err.cause?.message,
  ]
    .filter(Boolean)
    .join(" | ") || "Unknown error";
}

function isRetryable(error: unknown): boolean {
  const message = getErrorMessage(error).toLowerCase();

  if (
    message.includes("certificate") ||
    message.includes("cert_") ||
    message.includes("ssl") ||
    message.includes("tls") ||
    message.includes("legacy renegotiation")
  ) {
    return false;
  }

  return (
    message.includes("timeout") ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("socket") ||
    message.includes("econnreset") ||
    message.includes("econnrefused") ||
    message.includes("enotfound")
  );
}

async function fetchSource(
  source: (typeof SOURCES)[number]
): Promise<{
  response: Response;
  attempts: number;
}> {
  let lastError: unknown = new Error(
    "Source request failed"
  );

  for (
    let attempt = 1;
    attempt <= MAX_ATTEMPTS;
    attempt++
  ) {
    try {
      const response = await fetch(source.url, {
        headers: {
          "User-Agent":
            "APPLYRIGHT-OpportunityMonitor/1.0",
          Accept:
            "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(
          REQUEST_TIMEOUT_MS
        ),
        cache: "no-store",
        redirect: "follow",
      });

      if (!response.ok) {
        const error = new Error(
          `HTTP ${response.status}`
        );

        if (
          attempt < MAX_ATTEMPTS &&
          RETRYABLE_STATUSES.has(response.status)
        ) {
          lastError = error;

          await response.body?.cancel();

          await new Promise((resolve) =>
            setTimeout(resolve, 600)
          );

          continue;
        }

        throw error;
      }

      return {
        response,
        attempts: attempt,
      };
    } catch (error) {
      lastError = error;

      if (
        attempt >= MAX_ATTEMPTS ||
        !isRetryable(error)
      ) {
        throw error;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, 600)
      );
    }
  }

  throw lastError;
}

async function scanSource(
  source: (typeof SOURCES)[number]
): Promise<SourceResult> {
  const row: SourceResult = {
    source: source.name,
    scanned: 0,
    discovered: 0,
    attempts: 0,
  };

  try {
    const result = await fetchSource(source);

    row.attempts = result.attempts;

    const response = result.response;

    if (
      response.url &&
      !isOfficial(response.url, source.allowedHosts)
    ) {
      throw new Error(
        "Source redirected outside its approved domain"
      );
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (
      contentType &&
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml+xml")
    ) {
      throw new Error(
        `Unsupported content type: ${contentType}`
      );
    }

    const html = await response.text();

    const candidates = extractCandidates(
      html,
      response.url || source.url,
      source.allowedHosts
    );

    row.scanned = candidates.length;

    if (candidates.length > 0) {
      const rows = candidates.map((item) => ({
        source_name: source.name,
        title: item.title,
        source_url: item.url,
        notification_url: item.pdf,
        status: "needs_review",
        detected_at: new Date().toISOString(),
      }));

      const { data, error } = await adminDb
        .from("discovered_items")
        .upsert(rows, {
          onConflict: "source_url",
          ignoreDuplicates: true,
        })
        .select("id");

      if (error) {
        throw new Error(
          `Database save failed: ${error.message}`
        );
      }

      row.discovered = data?.length ?? 0;
    }
  } catch (error) {
    row.error = getErrorMessage(error);
  }

  return row;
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
      {
        error: "Missing server Supabase configuration",
      },
      { status: 500 }
    );
  }

  const startedAt = new Date().toISOString();
  const report: SourceResult[] = [];

  const { data: run, error: startError } =
    await adminDb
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
        error: `Could not start scan history: ${
          startError?.message ??
          "No scan record returned"
        }`,
      },
      { status: 500 }
    );
  }

  let autoClosed = 0;
  let autoCloseError: string | undefined;

  try {
    // Automatically close expired open opportunities.
    const today = getIndiaDate();

    const {
      data: closedRows,
      error: closeError,
    } = await adminDb
      .from("opportunities")
      .update({ status: "Closed" })
      .eq("status", "Open")
      .lt("last_date", today)
      .select("id");

    if (closeError) {
      autoCloseError = closeError.message;
    } else {
      autoClosed = closedRows?.length ?? 0;
    }

    // Scan official public sources in batches.
    for (
      let i = 0;
      i < SOURCES.length;
      i += BATCH_SIZE
    ) {
      const batch = SOURCES.slice(
        i,
        i + BATCH_SIZE
      );

      const batchResults = await Promise.all(
        batch.map((source) => scanSource(source))
      );

      report.push(...batchResults);
    }

    const successfulSources = report.filter(
      (item) => !item.error
    ).length;

    const failedSources =
      report.length - successfulSources;

    const linksFound = report.reduce(
      (total, item) => total + item.scanned,
      0
    );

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

    const finishResult = await adminDb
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

    if (finishResult.error) {
      return NextResponse.json(
        {
          ok: false,
          error:
            `Scan finished, but history update failed: ${finishResult.error.message}`,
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
        auto_closed_opportunities: autoClosed,
        auto_close_error: autoCloseError ?? null,
      },
      note:
        "Detected links remain in the admin review queue and are never auto-published. Expired open opportunities are automatically closed when database permissions allow.",
      report,
    });
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const message = getErrorMessage(error);

    const failureResult = await adminDb
      .from("scan_runs")
      .update({
        finished_at: finishedAt,
        status: "failed",
        failed_sources: SOURCES.length,
        report: [
          ...report,
          {
            source: "Scanner",
            scanned: 0,
            discovered: 0,
            error: message,
          },
        ],
      })
      .eq("id", run.id);

    if (failureResult.error) {
      console.error(
        "Could not save failed scan history:",
        failureResult.error.message
      );
    }

    return NextResponse.json(
      {
        ok: false,
        status: "failed",
        error: message,
        scanned_at: finishedAt,
      },
      { status: 500 }
    );
  }
}