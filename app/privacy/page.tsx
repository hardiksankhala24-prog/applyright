import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | APPLYRIGHT Rajasthan",
  description:
    "How APPLYRIGHT handles account information, saved opportunities, and notification text.",
};

const pageStyle = {
  maxWidth: "820px",
  margin: "0 auto",
  padding: "40px 20px 64px",
  lineHeight: 1.7,
  color: "#111827",
} as const;

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  padding: "28px",
  marginTop: "20px",
} as const;

export default function PrivacyPage() {
  return (
    <main style={pageStyle}>
      <Link
        href="/"
        style={{
          color: "#1d4ed8",
          textDecoration: "none",
          fontWeight: 600,
          fontSize: "14px",
        }}
      >
        &larr; Back to APPLYRIGHT
      </Link>

      <div style={cardStyle}>
        <h1 style={{ marginTop: 0, marginBottom: "8px", fontSize: "28px" }}>
          Privacy Policy
        </h1>
        <p style={{ color: "#6b7280", marginTop: 0, fontSize: "14px" }}>
          Last updated: 25 December 2026
        </p>

        <p>
          APPLYRIGHT is an independent information platform that organises
          publicly available Rajasthan government job, scholarship, admission,
          internship, and skill program links. APPLYRIGHT is not a government
          website or recruiting authority.
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>
          Information We Process
        </h2>
        <ul>
          <li>
            <strong>Account data:</strong> If you sign in or create an account,
            your email address and authentication credentials are processed
            through Supabase Auth to manage access and role permissions.
          </li>
          <li>
            <strong>Public listings:</strong> Published opportunity listings
            are served from our database and link directly to official
            government sources.
          </li>
          <li>
            <strong>Saved opportunities:</strong> Bookmark selections on the
            homepage are stored in your active browser session.
          </li>
          <li>
            <strong>AI explainer input:</strong> When the optional explainer
            endpoint is enabled and used, submitted notification text is sent to
            the configured AI provider strictly to generate a summary.
          </li>
        </ul>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>
          External Official Websites
        </h2>
        <p>
          Clicking official detail or PDF links takes you to third-party
          government websites governed by their own privacy policies and terms.
          Always submit applications and personal documents directly on the
          relevant official portal.
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>Security</h2>
        <p>
          Administrative routes and automation endpoints require authenticated
          credentials or server-side secrets. Never share account passwords on
          public channels.
        </p>
      </div>
    </main>
  );
}