import { NextResponse } from "next/server";
import pdf from "pdf-parse/lib/pdf-parse.js";
import https from "node:https";
import { constants } from "node:crypto";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_PDF_SIZE = 10 * 1024 * 1024;

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();

  return (
    host === "rajasthan.gov.in" ||
    host.endsWith(".rajasthan.gov.in")
  );
}

function downloadPdf(url: string, redirects = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (redirects > 3) {
      reject(new Error("Too many PDF redirects."));
      return;
    }

    const parsed = new URL(url);

    if (
      parsed.protocol !== "https:" ||
      !isAllowedHost(parsed.hostname)
    ) {
      reject(new Error("PDF URL is not an approved government domain."));
      return;
    }

    const agent = new https.Agent({
      secureOptions: constants.SSL_OP_LEGACY_SERVER_CONNECT,
    });

    const request = https.get(
      parsed,
      {
        agent,
        headers: {
          "User-Agent": "Mozilla/5.0 ApplyRight Rajasthan",
          Accept: "application/pdf",
        },
        timeout: 20000,
      },
      (response) => {
        const status = response.statusCode || 0;

        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = response.headers.location;
          response.destroy();
          agent.destroy();

          if (!location) {
            reject(new Error("Invalid PDF redirect."));
            return;
          }

          const nextUrl = new URL(location, parsed).toString();

          downloadPdf(nextUrl, redirects + 1)
            .then(resolve)
            .catch(reject);

          return;
        }

        if (status !== 200) {
          response.destroy();
          agent.destroy();
          reject(new Error(`PDF server returned HTTP ${status}.`));
          return;
        }

        const contentType = response.headers["content-type"] || "";

        if (!contentType.toLowerCase().includes("pdf")) {
          response.destroy();
          agent.destroy();
          reject(new Error("The link does not appear to be a PDF."));
          return;
        }

        const chunks: Buffer[] = [];
        let size = 0;

        response.on("data", (chunk: Buffer) => {
          size += chunk.length;

          if (size > MAX_PDF_SIZE) {
            response.destroy(new Error("PDF exceeds 10 MB."));
            return;
          }

          chunks.push(chunk);
        });

        response.on("end", () => {
          agent.destroy();
          resolve(Buffer.concat(chunks));
        });

        response.on("error", (error) => {
          agent.destroy();
          reject(error);
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(new Error("PDF download timed out."));
    });

    request.on("error", (error) => {
      agent.destroy();
      reject(error);
    });
  });
}

export async function POST(request: Request) {
  try {
    const { url } = await request.json();

    if (!url || typeof url !== "string") {
      return NextResponse.json(
        { error: "PDF URL is required." },
        { status: 400 }
      );
    }

    const parsedUrl = new URL(url);

    if (
      parsedUrl.protocol !== "https:" ||
      !isAllowedHost(parsedUrl.hostname)
    ) {
      return NextResponse.json(
        { error: "Only approved Rajasthan government PDF links are allowed." },
        { status: 400 }
      );
    }

    const buffer = await downloadPdf(url);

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
          error instanceof Error
            ? error.message
            : "PDF extraction failed.",
      },
      { status: 500 }
    );
  }
}