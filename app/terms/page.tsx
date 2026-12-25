import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Use | APPLYRIGHT Rajasthan",
  description:
    "Terms governing the use of APPLYRIGHT Rajasthan opportunity listings and tools.",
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

export default function TermsPage() {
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
          Terms of Use
        </h1>
        <p style={{ color: "#6b7280", marginTop: 0, fontSize: "14px" }}>
          Last updated: 25 December 2026
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "20px" }}>
          Independent Information Platform
        </h2>
        <p>
          APPLYRIGHT is an independent informational portal and is not
          affiliated with, endorsed by, or operating on behalf of the Government
          of Rajasthan, RSSB, RPSC, or any other government body.
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>
          Verify Official Notifications
        </h2>
        <p>
          Every listing is provided for discovery and convenience only. Official
          notifications, corrigenda, and recruiting authority websites are
          final. Always confirm eligibility, post counts, fees, reservation
          rules, and deadlines on the linked official website before applying.
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>
          AI Summaries and Automated Tools
        </h2>
        <p>
          Extracted PDF text and AI-generated explanations are assistive tools
          and may miss formatting details, tables, or subsequent updates. Do not
          rely solely on automated outputs for application decisions.
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>
          Acceptable Use
        </h2>
        <p>
          You agree not to attempt unauthorised access to administrative pages,
          automation routes, APIs, or underlying databases. Accounts used for
          abuse may be restricted.
        </p>

        <h2 style={{ fontSize: "18px", marginTop: "24px" }}>
          No Guarantee of Availability
        </h2>
        <p>
          Listing updates depend on the availability of official source portals
          and manual review. APPLYRIGHT does not guarantee uninterrupted access
          or real-time notice coverage.
        </p>
      </div>
    </main>
  );
}