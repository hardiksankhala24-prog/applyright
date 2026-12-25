import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { constants } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { load } from "cheerio";
import { createClient } from "@supabase/supabase-js";

const execFileAsync = promisify(execFile);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

const rootDir = process.cwd();
loadEnvFile(path.join(rootDir, ".env.local"));
loadEnvFile(path.join(rootDir, ".env"));

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("ERROR: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const adminDb = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const SOURCES = [
  {
    name: "Rajasthan Recruitment Portal",
    url: "https://recruitment.rajasthan.gov.in/",
    allowedHosts: ["recruitment.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Staff Selection Board (RSSB)",
    url: "https://rssb.rajasthan.gov.in/",
    allowedHosts: ["rssb.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Public Service Commission (RPSC)",
    url: "https://rpsc.rajasthan.gov.in/",
    allowedHosts: ["rpsc.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Unified Scholarship Portal",
    url: "https://scholarship.rajasthan.gov.in/",
    allowedHosts: ["scholarship.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Social Justice and Empowerment Department",
    url: "https://sje.rajasthan.gov.in/",
    allowedHosts: ["sje.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan SJE Scholarship Portal",
    url: "https://sjmsnew.rajasthan.gov.in/scholarship",
    allowedHosts: ["sjmsnew.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Department of College Education",
    url: "https://hte.rajasthan.gov.in/",
    allowedHosts: ["hte.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Online Admission Portal",
    url: "https://dceapp.rajasthan.gov.in/",
    allowedHosts: ["dceapp.rajasthan.gov.in"],
  },
  {
    name: "Rajasthan Employment Department",
    url: "https://employment.rajasthan.gov.in/",
    allowedHosts: ["employment.rajasthan.gov.in"],
  },
];

const ALL_KEYWORDS = Array.from(
  new Set(
    [
      "recruitment",
      "recruitment notice",
      "recruitment advertisement",
      "advertisement",
      "vacancy",
      "vacancies",
      "notification",
      "apply online",
      "online application",
      "application form",
      "selection process",
      "direct recruitment",
      "job opening",
      "post wise vacancy",
      "scholarship",
      "scholarships",
      "scholarship application",
      "fellowship",
      "financial assistance",
      "post matric",
      "pre matric",
      "merit scholarship",
      "student scheme",
      "scheme",
      "student",
      "application",
      "admission",
      "admissions",
      "online admission",
      "admission schedule",
      "merit list",
      "counselling",
      "entrance examination",
      "prospectus",
      "internship",
      "intern",
      "apprenticeship",
      "skill development",
      "skill training",
      "training programme",
      "training program",
      "placement",
      "\u092D\u0930\u094D\u0924\u0940",
      "\u0935\u093F\u091C\u094D\u091E\u092A\u094D\u0924\u093F",
      "\u0935\u093F\u091C\u094D\u091E\u093E\u092A\u0928",
      "\u0906\u0935\u0947\u0926\u0928",
      "\u092A\u0926\u094B\u0902",
      "\u0930\u093F\u0915\u094D\u0924 \u092A\u0926",
      "\u0930\u093F\u0915\u094D\u0924\u093F\u092F\u093E\u0902",
      "\u091B\u093E\u0924\u094D\u0930\u0935\u0943\u0924\u094D\u0924\u093F",
      "\u092F\u094B\u091C\u0928\u093E",
      "\u0935\u093F\u0926\u094D\u092F\u093E\u0930\u094D\u0925\u0940",
      "\u092A\u094D\u0930\u0935\u0947\u0936",
      "\u092E\u0947\u0930\u093F\u091F \u0938\u0942\u091A\u0940",
      "\u0915\u094C\u0936\u0932 \u0935\u093F\u0915\u093E\u0938",
      "\u092A\u094D\u0930\u0936\u093F\u0915\u094D\u0937\u0923",
      "\u0907\u0902\u091F\u0930\u094D\u0928\u0936\u093F\u092A",
      "\u0905\u092A\u094D\u0930\u0947\u0902\u091F\u093F\u0938",
    ].map((item) => item.normalize("NFC").toLowerCase())
  )
);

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

const CONFIG = {
  timeoutMs: 20000,
  browserTimeoutMs: 30000,
  maxAttempts: 2,
  batchSize: 3,
  retryDelayMs: 1200,
  maxHtmlSize: 5_000_000,
  maxRedirects: 6,
};

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

class HttpStatusError extends Error {
  constructor(statusCode) {
    super(`HTTP ${statusCode}`);
    this.name = "HttpStatusError";
    this.statusCode = statusCode;
  }
}

class ErrorPageError extends Error {
  constructor(message, code = "error_page") {
    super(message);
    this.name = "ErrorPageError";
    this.errorType = code;
  }
}

function findBrowserPath() {
  const candidates = [
    process.env.APPLYRIGHT_BROWSER_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe")
      : "",
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Microsoft\\Edge\\Application\\msedge.exe")
      : "",
  ].filter(Boolean);

  return candidates.find((p) => fs.existsSync(p)) || null;
}

const BROWSER_PATH = findBrowserPath();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorMessage(error) {
  return (
    [error?.name, error?.message, error?.code, error?.cause?.code, error?.cause?.message]
      .filter(Boolean)
      .join(" | ") || "Unknown error"
  );
}

function classifyError(error, httpStatus) {
  if (error instanceof ErrorPageError) return error.errorType;
  if (error instanceof HttpStatusError || (httpStatus && httpStatus >= 400)) {
    return "http_error";
  }

  const msg = getErrorMessage(error).toLowerCase();
  if (
    msg.includes("aborterror") ||
    msg.includes("aborted") ||
    msg.includes("timed out") ||
    msg.includes("timedout") ||
    msg.includes("etimedout") ||
    msg.includes("timeout")
  ) {
    return "timeout";
  }
  if (
    msg.includes("certificate") ||
    msg.includes("cert_") ||
    msg.includes("ssl") ||
    msg.includes("tls") ||
    msg.includes("legacy renegotiation") ||
    msg.includes("unable_to_verify")
  ) {
    return "tls_error";
  }
  if (
    msg.includes("outside its approved domain") ||
    msg.includes("unsupported content type") ||
    msg.includes("exceeded the allowed size") ||
    msg.includes("empty page") ||
    msg.includes("too many redirects") ||
    msg.includes("invalid redirect")
  ) {
    return "validation_error";
  }
  if (
    msg.includes("fetch failed") ||
    msg.includes("enotfound") ||
    msg.includes("eai_again") ||
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("ehostunreach") ||
    msg.includes("enetunreach") ||
    msg.includes("socket") ||
    msg.includes("network")
  ) {
    return "network_error";
  }
  return "unknown_error";
}

function isRetryable(error) {
  if (error instanceof ErrorPageError) return false;
  if (error instanceof HttpStatusError) {
    return RETRYABLE_STATUSES.has(error.statusCode);
  }
  const type = classifyError(error);
  return type === "network_error" || type === "timeout";
}

function absolute(href, base) {
  try {
    const raw = String(href || "").trim();
    if (!raw || raw.startsWith("#") || /^(?:javascript|mailto|tel):/i.test(raw)) {
      return null;
    }
    const url = new URL(raw, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function isOfficial(url, hosts) {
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

function cleanText(value) {
  return String(value || "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

function looksRelevant(...values) {
  const text = values.join(" ").normalize("NFC").toLowerCase();
  if (EXCLUDED_TERMS.some((term) => text.includes(term))) return false;
  return ALL_KEYWORDS.some((keyword) => text.includes(keyword));
}

function getPdfTitle(url) {
  try {
    const filename = new URL(url).pathname.split("/").pop() || "";
    return decodeURIComponent(filename)
      .replace(/\.pdf$/i, "")
      .replace(/[-_]+/g, " ")
      .trim()
      .slice(0, 240);
  } catch {
    return "Official opportunity document";
  }
}

function detectErrorPage(html, contentType) {
  const lowerCt = String(contentType || "").toLowerCase();
  if (lowerCt && !lowerCt.includes("text/html") && !lowerCt.includes("xhtml")) {
    return null;
  }
  const $ = load(html);
  const title = cleanText($("title").text()).toLowerCase().replace(/[.!]+$/, "");
  const bodyClone = $("body").clone();
  bodyClone.find("script, style, noscript").remove();
  const bodyText = cleanText(bodyClone.text());
  const bodyLower = bodyText.toLowerCase();

  if (
    bodyLower.includes("the requested url was rejected") ||
    bodyLower.includes("this page can't be displayed") ||
    bodyLower.includes("the incident id is:") ||
    (bodyLower.includes("request rejected") && bodyLower.includes("support id"))
  ) {
    return new ErrorPageError(
      `WAF rejected request: ${bodyText.slice(0, 140)}`,
      "waf_blocked"
    );
  }

  const badTitles = new Set([
    "error",
    "server error",
    "500 - internal server error",
    "403 forbidden",
    "404 not found",
    "access denied",
    "request rejected",
    "service unavailable",
    "runtime error",
    "application error",
    "bad gateway",
    "this site can’t be reached",
    "this site can't be reached",
  ]);

  if (badTitles.has(title) || /\b(?:500|502|503|403)\b/.test(title)) {
    return new ErrorPageError(
      `Error page returned (title="${title}"): ${bodyText.slice(0, 140) || "no body text"}`,
      "error_page"
    );
  }

  if (html.length < 1500 && /\b(?:error|denied|forbidden|unavailable)\b/i.test(title)) {
    return new ErrorPageError(
      `Short error page (${html.length}B, title="${title}"): ${bodyText.slice(0, 140)}`,
      "error_page"
    );
  }

  return null;
}

function extractCandidates(html, baseUrl, allowedHosts) {
  const $ = load(html);
  const found = new Map();

  $("a[href], [data-href]").each((_, element) => {
    const el = $(element);
    const rawHref = String(el.attr("href") || el.attr("data-href") || "");
    const url = absolute(rawHref, baseUrl);
    if (!url || !isOfficial(url, allowedHosts)) return;

    const anchorText = cleanText(el.text());
    const titleAttribute = cleanText(el.attr("title") || "");
    const ariaLabel = cleanText(el.attr("aria-label") || "");
    const parentText = cleanText(el.parent().text());
    const sectionText = cleanText(el.closest("tr, li, article, section").text());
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

    found.set(url, { title, url, pdf: isPdf ? url : null });
  });

  const absPdfRe = /https?:\/\/[^\s"'<>\\]+?\.pdf(?:\?[^\s"'<>\\]*)?/gi;
  const relPdfRe = /\/[a-zA-Z0-9/_\-.%]+?\.pdf(?:\?[^\s"'<>\\]*)?/gi;

  for (const match of html.matchAll(absPdfRe)) {
    const url = absolute(match[0], baseUrl);
    if (url && isOfficial(url, allowedHosts) && !found.has(url)) {
      const title = getPdfTitle(url);
      if (looksRelevant(title, url)) {
        found.set(url, { title, url, pdf: url });
      }
    }
  }

  for (const match of html.matchAll(relPdfRe)) {
    const url = absolute(match[0], baseUrl);
    if (url && isOfficial(url, allowedHosts) && !found.has(url)) {
      const title = getPdfTitle(url);
      if (looksRelevant(title, url)) {
        found.set(url, { title, url, pdf: url });
      }
    }
  }

  return Array.from(found.values());
}

function getIndiaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

function decompressBody(buffer, encodingHeader) {
  const encoding = String(encodingHeader || "").toLowerCase().trim();
  if (!encoding || encoding === "identity") return buffer;
  if (encoding.includes("gzip")) {
    return zlib.gunzipSync(buffer, { maxOutputLength: CONFIG.maxHtmlSize });
  }
  if (encoding.includes("deflate")) {
    return zlib.inflateSync(buffer, { maxOutputLength: CONFIG.maxHtmlSize });
  }
  if (encoding.includes("br")) {
    return zlib.brotliDecompressSync(buffer, { maxOutputLength: CONFIG.maxHtmlSize });
  }
  return buffer;
}

function requestHtmlOnce(
  targetUrl,
  allowedHosts,
  timeoutMs,
  onStatus,
  redirects = 0,
  cookieJar = new Map(),
  referer = ""
) {
  return new Promise((resolve, reject) => {
    if (redirects > CONFIG.maxRedirects) {
      reject(new Error("Too many redirects"));
      return;
    }

    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch {
      reject(new Error("Invalid source URL"));
      return;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      reject(new Error("Unsupported URL protocol"));
      return;
    }
    if (!isOfficial(parsed.toString(), allowedHosts)) {
      reject(new Error("Source redirected outside its approved domain"));
      return;
    }

    const isHttps = parsed.protocol === "https:";
    const agent = isHttps
      ? new https.Agent({ secureOptions: constants.SSL_OP_LEGACY_SERVER_CONNECT })
      : undefined;

    let settled = false;
    const cleanup = () => {
      clearTimeout(hardTimer);
      agent?.destroy();
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    const succeed = (data) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(data);
    };

    const headers = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Encoding": "gzip, deflate, br",
      "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8,hi;q=0.7",
      "Cache-Control": "no-cache",
      "Upgrade-Insecure-Requests": "1",
      Connection: "close",
    };

    if (referer) headers.Referer = referer;
    if (cookieJar.size > 0) {
      headers.Cookie = Array.from(cookieJar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    }

    const client = isHttps ? https : http;
    const req = client.get(
      parsed,
      { agent, headers, timeout: timeoutMs },
      (res) => {
        const status = res.statusCode || 0;
        onStatus(status);

        const setCookies = res.headers["set-cookie"];
        if (Array.isArray(setCookies)) {
          for (const rawCookie of setCookies) {
            const pair = String(rawCookie).split(";")[0]?.trim() || "";
            const eq = pair.indexOf("=");
            if (eq > 0) {
              cookieJar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
            }
          }
        }

        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = res.headers.location;
          res.resume();
          cleanup();
          if (!location) {
            fail(new Error("Invalid redirect location"));
            return;
          }
          let nextUrl;
          try {
            nextUrl = new URL(location, parsed).toString();
          } catch {
            fail(new Error("Invalid redirect URL"));
            return;
          }
          settled = true;
          requestHtmlOnce(
            nextUrl,
            allowedHosts,
            timeoutMs,
            onStatus,
            redirects + 1,
            cookieJar,
            parsed.toString()
          )
            .then(resolve)
            .catch(reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          fail(new HttpStatusError(status));
          return;
        }

        const contentType = String(res.headers["content-type"] || "");
        if (
          contentType &&
          !contentType.toLowerCase().includes("text/html") &&
          !contentType.toLowerCase().includes("application/xhtml+xml")
        ) {
          res.resume();
          fail(new Error(`Unsupported content type: ${contentType}`));
          return;
        }

        const chunks = [];
        let totalSize = 0;

        res.on("data", (chunk) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalSize += buf.length;
          if (totalSize > CONFIG.maxHtmlSize) {
            res.destroy();
            fail(new Error("Source HTML exceeded the allowed size"));
            return;
          }
          chunks.push(buf);
        });

        res.on("end", () => {
          if (settled) return;
          try {
            const rawBuffer = Buffer.concat(chunks);
            const decoded = decompressBody(rawBuffer, res.headers["content-encoding"]);
            const html = decoded.toString("utf8");
            if (!html.trim()) {
              fail(new Error("Source returned an empty page"));
              return;
            }
            const pageErr = detectErrorPage(html, contentType);
            if (pageErr) {
              fail(pageErr);
              return;
            }
            succeed({ html, finalUrl: parsed.toString(), httpStatus: status });
          } catch (error) {
            fail(error instanceof Error ? error : new Error("Failed to read source HTML"));
          }
        });

        res.on("error", fail);
      }
    );

    const hardTimer = setTimeout(() => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    req.on("timeout", () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on("error", fail);
  });
}

async function fetchSource(source, onAttempt) {
  let lastError = new Error("Source request failed");
  for (let attempt = 1; attempt <= CONFIG.maxAttempts; attempt++) {
    onAttempt(attempt);
    try {
      return await requestHtmlOnce(
        source.url,
        source.allowedHosts,
        CONFIG.timeoutMs,
        (status) => onAttempt(attempt, status)
      );
    } catch (error) {
      lastError = error;
      if (attempt >= CONFIG.maxAttempts || !isRetryable(error)) {
        throw error;
      }
      await sleep(CONFIG.retryDelayMs * attempt);
    }
  }
  throw lastError;
}

async function fetchViaBrowser(source) {
  if (!BROWSER_PATH) {
    throw new Error("No local Edge/Chrome browser found for fallback");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "applyright-browser-"));
  try {
    const args = [
      "--headless=new",
      "--dump-dom",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-blink-features=AutomationControlled",
      "--virtual-time-budget=9000",
      `--user-data-dir=${tmpDir}`,
      source.url,
    ];

    const { stdout } = await execFileAsync(BROWSER_PATH, args, {
      timeout: CONFIG.browserTimeoutMs,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
    });

    const html = String(stdout || "");
    if (!html.trim() || html.length < 100) {
      throw new Error("Browser returned an empty DOM");
    }

    const pageErr = detectErrorPage(html, "text/html");
    if (pageErr) {
      throw pageErr;
    }

    return {
      html,
      finalUrl: source.url,
      httpStatus: 200,
      viaBrowser: true,
    };
  } catch (error) {
    if (error?.killed || error?.signal === "SIGTERM") {
      throw new Error(`Browser fetch timed out after ${CONFIG.browserTimeoutMs}ms`);
    }
    throw error;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp file lock cleanup races
    }
  }
}

async function saveDiscoveries(candidates, sourceName) {
  if (candidates.length === 0) return 0;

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
  const newCandidates = uniqueCandidates.filter((item) => !existingUrls.has(item.url));
  if (newCandidates.length === 0) return 0;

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

async function scanSource(source) {
  const started = Date.now();
  const result = {
    source: source.name,
    scanned: 0,
    discovered: 0,
    attempts: 0,
    duration_ms: 0,
  };

  console.log(`Scanning: ${source.name}...`);

  let fetched = null;
  let primaryError = null;

  try {
    fetched = await fetchSource(source, (attempt, status) => {
      result.attempts = attempt;
      if (typeof status === "number") result.http_status = status;
    });
    result.http_status = fetched.httpStatus;
  } catch (error) {
    primaryError = error;
    if (error instanceof HttpStatusError) result.http_status = error.statusCode;
  }

  let candidates = fetched
    ? extractCandidates(fetched.html, fetched.finalUrl, source.allowedHosts)
    : [];

  // Fallback to local Edge/Chrome if HTTP failed (WAF/500/TLS) or returned 0 links (JS-rendered)
  const shouldTryBrowser =
    BROWSER_PATH &&
    ((primaryError && classifyError(primaryError, result.http_status) !== "timeout") ||
      (fetched && candidates.length === 0));

  if (shouldTryBrowser) {
    try {
      result.attempts += 1;
      const browserFetched = await fetchViaBrowser(source);
      const browserCandidates = extractCandidates(
        browserFetched.html,
        browserFetched.finalUrl,
        source.allowedHosts
      );
      if (!fetched || browserCandidates.length >= candidates.length) {
        fetched = browserFetched;
        candidates = browserCandidates;
        primaryError = null;
        result.http_status = 200;
      }
    } catch (browserError) {
      if (!fetched) {
        primaryError = browserError;
      }
    }
  }

  try {
    if (!fetched && primaryError) {
      throw primaryError;
    }

    result.scanned = candidates.length;
    result.discovered = await saveDiscoveries(candidates, source.name);

    const mode = fetched?.viaBrowser ? "browser" : "http";
    console.log(
      `  OK [${mode}]: ${source.name} | HTTP ${result.http_status} | ${result.scanned} links, ${result.discovered} new (${Date.now() - started}ms)`
    );
  } catch (error) {
    if (error instanceof HttpStatusError) result.http_status = error.statusCode;
    result.error_type = classifyError(error, result.http_status);
    result.error = getErrorMessage(error);
    console.log(`  FAIL [${result.error_type}]: ${source.name} | ${result.error}`);
  } finally {
    result.duration_ms = Date.now() - started;
  }

  return result;
}

async function closeExpiredOpportunities() {
  const today = getIndiaDate();
  const { data, error } = await adminDb
    .from("opportunities")
    .update({ status: "Closed" })
    .eq("status", "Open")
    .lt("last_date", today)
    .select("id");

  if (error) return { closed: 0, error: error.message };
  return { closed: data?.length ?? 0, error: null };
}

async function main() {
  console.log("=== ApplyRight Rajasthan Local Scanner ===");
  console.log(`Browser fallback: ${BROWSER_PATH || "not found"}\n`);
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
    console.error("Could not start scan_runs record:", startError?.message);
    process.exit(1);
  }

  const report = [];

  try {
    const autoClose = await closeExpiredOpportunities();

    for (let i = 0; i < SOURCES.length; i += CONFIG.batchSize) {
      const batch = SOURCES.slice(i, i + CONFIG.batchSize);
      const batchResults = await Promise.all(batch.map(scanSource));
      report.push(...batchResults);
    }

    const successfulSources = report.filter((r) => !r.error).length;
    const failedSources = report.length - successfulSources;
    const linksFound = report.reduce((sum, r) => sum + r.scanned, 0);
    const newLinks = report.reduce((sum, r) => sum + r.discovered, 0);
    const status =
      successfulSources === 0
        ? "failed"
        : failedSources > 0
          ? "partial"
          : "success";

    const { error: finishError } = await adminDb
      .from("scan_runs")
      .update({
        finished_at: new Date().toISOString(),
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

    console.log("\n=== SCAN COMPLETE ===");
    console.log(`Status: ${status.toUpperCase()}`);
    console.log(`Sources: ${successfulSources}/${SOURCES.length} successful`);
    console.log(`Links checked: ${linksFound} | New links saved: ${newLinks}`);
    console.log(`Auto-closed expired opportunities: ${autoClose.closed}`);
  } catch (error) {
    const message = getErrorMessage(error);
    await adminDb
      .from("scan_runs")
      .update({
        finished_at: new Date().toISOString(),
        status: "failed",
        report: [
          ...report,
          {
            source: "Local Scanner",
            scanned: 0,
            discovered: 0,
            attempts: 0,
            duration_ms: 0,
            error_type: classifyError(error),
            error: message,
          },
        ],
      })
      .eq("id", run.id);
    console.error("\nScanner Error:", message);
    process.exit(1);
  }
}

main();