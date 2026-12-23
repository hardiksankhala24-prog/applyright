import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "APPLYRIGHT | Rajasthan Opportunities",
  description:
    "Rajasthan government jobs, scholarships, admissions and career opportunities — verified information in one place.",
  verification: {
    google: "YuvE9QPymJbk2foN0l0b9Lq6gn_vG-k7yqak52ajGaI",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}