/**
 * Configure official public pages here.
 * Add only pages you are permitted to monitor. Avoid login-only/private pages.
 * Scanner follows links found on these pages; it does not bypass CAPTCHA or access controls.
 */
export const SOURCES = [
  {
    name: "Rajasthan Recruitment Portal",
    url: "https://recruitment.rajasthan.gov.in/",
    allowedHosts: ["recruitment.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Staff Selection Board (RSSB)",
    url: "https://rssb.rajasthan.gov.in/",
    allowedHosts: ["rssb.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Public Service Commission (RPSC)",
    url: "https://rpsc.rajasthan.gov.in/",
    allowedHosts: ["rpsc.rajasthan.gov.in"],
    type: "html"
  }
] as const;

export const KEYWORDS = [
  "recruitment","advertisement","vacancy","vacancies","notification",
  "recruitment advertisement","apply online","online application",
  "भर्ती","विज्ञप्ति","विज्ञापन","आवेदन","पदों"
];
