import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "APPLYRIGHT | Rajasthan Opportunities",
  description: "Rajasthan government jobs, scholarships, admissions and career opportunities — verified information in one place.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
