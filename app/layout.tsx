import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  metadataBase: new URL("https://applyright.vercel.app"),

  title: {
    default: "ApplyRight Rajasthan | Government Jobs, Scholarships & Admissions",
    template: "%s | ApplyRight Rajasthan",
  },

  description:
    "Find Rajasthan government jobs, recruitment notifications, scholarships, college admissions, internships and skill development opportunities in one trusted place.",

  applicationName: "ApplyRight Rajasthan",

  keywords: [
    "Rajasthan Government Jobs",
    "Rajasthan Recruitment",
    "Rajasthan Scholarships",
    "Rajasthan Admissions",
    "Rajasthan Vacancy 2026",
    "Rajasthan Employment",
    "Government Jobs Rajasthan",
    "ApplyRight Rajasthan",
  ],

  alternates: {
    canonical: "/",
  },

  openGraph: {
    title: "ApplyRight Rajasthan | Your Next Opportunity",
    description:
      "Discover Rajasthan government vacancies, scholarships, admissions and career opportunities.",
    url: "https://applyright.vercel.app",
    siteName: "ApplyRight Rajasthan",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        alt: "ApplyRight Rajasthan - Your Next Opportunity",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: "ApplyRight Rajasthan",
    description:
      "Government vacancies, scholarships, admissions and career updates — organised in one trusted place.",
    images: ["/og-image.png"],
  },

  robots: {
    index: true,
    follow: true,
  },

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