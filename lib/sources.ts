/**
 * Official Rajasthan opportunity sources.
 * Scanner monitors public pages only.
 * It does not bypass CAPTCHA, access controls or SSL security.
 */

export const SOURCES = [
  {
    name: "Rajasthan Recruitment Portal",
    url: "https://recruitment.rajasthan.gov.in/",
    allowedHosts: ["recruitment.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Public Service Commission (RPSC)",
    url: "https://rpsc.rajasthan.gov.in/",
    allowedHosts: ["rpsc.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Unified Scholarship Portal",
    url: "https://scholarship.rajasthan.gov.in/",
    allowedHosts: ["scholarship.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Social Justice and Empowerment Department",
    url: "https://sje.rajasthan.gov.in/",
    allowedHosts: ["sje.rajasthan.gov.in"],
    type: "html"
  }
] as const;

export const KEYWORDS = [
  "recruitment",
  "advertisement",
  "vacancy",
  "vacancies",
  "notification",
  "recruitment advertisement",
  "apply online",
  "online application",
  "scholarship",
  "scholarships",
  "scheme",
  "student",
  "application",
  "छात्रवृत्ति",
  "छात्रवृत्तियां",
  "योजना",
  "विद्यार्थी",
  "भर्ती",
  "विज्ञप्ति",
  "विज्ञापन",
  "आवेदन",
  "पदों"
];