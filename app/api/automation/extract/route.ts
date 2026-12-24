import { NextResponse } from "next/server";
import pdf from "pdf-parse/lib/pdf-parse.js";
import https from "node:https";
import { constants } from "node:crypto";
import { adminDb } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const maxDuration = 60;
export const preferredRegion = "bom1";

const MAX_PDF_SIZE = 10 * 1024 * 1024;
const PDF_TIMEOUT_MS = 20000;

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "rajasthan.gov.in" || host.endsWith(".rajasthan.gov.in");
}

async function verifyAdmin(
  request: Request
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return {
      ok: false,
      status: 500,
      error: "Missing server Supabase configuration.",
    };
  }

  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Administrator sign-in required.",
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Administrator sign-in required.",
    };
  }

  const { data: userData, error: userError } =
    await adminDb.auth.getUser(token);

  if (userError || !userData.user) {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired session. Please sign in again.",
    };
  }

  const { data: profile, error: profileError } = await adminDb
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    return {
      ok: false,
      status: 403,
      error: "Administrator access required.",
    };
  }

  return { ok: true };
}

function downloadPdf(url: string, redirects = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (redirects > 3) {
      reject(new Error("Too many PDF redirects."));
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      reject(new Error("Invalid PDF URL."));
      return;
    }

    if (parsed.protocol !== "https:" || !isAllowedHost(parsed.hostname)) {
      reject(new Error("PDF URL is not an approved government domain."));
      return;
    }

    const agent = new https.Agent({
      secureOptions: constants.SSL_OP_LEGACY_SERVER_CONNECT,
    });

    let settled = false;

    const cleanup = () => {
      clearTimeout(hardTimer);
      agent.destroy();
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = (buf: Buffer) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(buf);
    };

    const request = https.get(
      parsed,
      {
        agent,
        headers: {
          "User-Agent": "Mozilla/5.0 ApplyRight Rajasthan",
          Accept: "application/pdf",
        },
        timeout: PDF_TIMEOUT_MS,
      },
      (response) => {
        const status = response.statusCode || 0;

        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = response.headers.location;
          response.resume();
          cleanup();

          if (!location) {
            fail(new Error("Invalid PDF redirect."));
            return;
          }

          let nextUrl: string;
          try {
            nextUrl = new URL(location, parsed).toString();
          } catch {
            fail(new Error("Invalid PDF redirect URL."));
            return;
          }

          settled = true;
          downloadPdf(nextUrl, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (status !== 200) {
          response.resume();
          fail(new Error(`PDF server returned HTTP ${status}.`));
          return;
        }

        const contentType = response.headers["content-type"] || "";
        if (!contentType.toLowerCase().includes("pdf")) {
          response.resume();
          fail(new Error("The link does not appear to be a PDF."));
          return;
        }

        const chunks: Buffer[] = [];
        let size = 0;

        response.on("data", (chunk: Buffer | string) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += buf.length;

          if (size > MAX_PDF_SIZE) {
            response.destroy();
            fail(new Error("PDF exceeds 10 MB."));
            return;
          }

          chunks.push(buf);
        });

        response.on("end", () => {
          succeed(Buffer.concat(chunks));
        });

        response.on("error", (error) => {
          fail(error);
        });
      }
    );

    const hardTimer = setTimeout(() => {
      request.destroy(new Error("PDF download timed out."));
    }, PDF_TIMEOUT_MS);

    request.on("timeout", () => {
      request.destroy(new Error("PDF download timed out."));
    });

    request.on("error", (error) => {
      fail(error);
    });
  });
}

export async function POST(request: Request) {
  try {
    const auth = await verifyAdmin(request);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    let body: { url?: unknown };
    try {
      body = (await request.json()) as { url?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const url = typeof body.url === "string" ? body.url.trim() : "";
    if (!url) {
      return NextResponse.json(
        { error: "PDF URL is required." },
        { status: 400 }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json(
        { error: "Invalid PDF URL format." },
        { status: 400 }
      );
    }

    if (
      parsedUrl.protocol !== "https:" ||
      !isAllowedHost(parsedUrl.hostname)
    ) {
      return NextResponse.json(
        { error: "Only approved Rajasthan government PDF links are allowed." },
        { status: 400 }
      );
    }

    const buffer = await downloadPdf(parsedUrl.toString());

    if (buffer.length === 0) {
      throw new Error("Downloaded PDF is empty.");
    }

    const result = await pdf(buffer);
    const text = result.text.trim();

    if (!text) {
      return NextResponse.json(
        { error: "No readable text found in this PDF." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      text: text.slice(0, 30000),
      pages: result.numpages,
    });
  } catch (error) {
    console.error("PDF extraction error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "PDF extraction failed.",
      },
      { status: 500 }
    );
  }
}