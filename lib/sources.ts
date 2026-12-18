/**
 * ApplyRight Rajasthan
 * Official public opportunity sources.
 * Scanner monitors public pages only.
 * It does not bypass CAPTCHA or access controls.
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
  },
  {
    name: "Rajasthan SJE Scholarship Portal",
    url: "https://sjmsnew.rajasthan.gov.in/scholarship",
    allowedHosts: ["sjmsnew.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Department of College Education",
    url: "https://hte.rajasthan.gov.in/",
    allowedHosts: ["hte.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Online Admission Portal",
    url: "https://dceapp.rajasthan.gov.in/",
    allowedHosts: ["dceapp.rajasthan.gov.in"],
    type: "html"
  },
  {
    name: "Rajasthan Employment Department",
    url: "https://employment.rajasthan.gov.in/",
    allowedHosts: ["employment.rajasthan.gov.in"],
    type: "html"
  }
] as const;

export const KEYWORDS = [
  // Government jobs
  "recruitment",
  "advertisement",
  "vacancy",
  "vacancies",
  "notification",
  "recruitment advertisement",
  "apply online",
  "online application",
  "direct recruitment",
  "job opening",
  "post wise vacancy",

  // Scholarships and schemes
  "scholarship",
  "scholarships",
  "fellowship",
  "financial assistance",
  "post matric",
  "pre matric",
  "merit scholarship",
  "student scheme",
  "scheme",
  "student",
  "application",

  // Admissions
  "admission",
  "admissions",
  "online admission",
  "admission schedule",
  "merit list",
  "counselling",
  "entrance examination",
  "prospectus",

  // Internship and skill programs
  "internship",
  "intern",
  "apprenticeship",
  "skill development",
  "skill training",
  "training programme",
  "training program",
  "placement",

  // Hindi keywords
  "भर्ती",
  "विज्ञप्ति",
  "विज्ञापन",
  "आवेदन",
  "पदों",
  "छात्रवृत्ति",
  "छात्रवृत्तियां",
  "योजना",
  "विद्यार्थी",
  "प्रवेश",
  "प्रवेश प्रक्रिया",
  "मेरिट सूची",
  "कौशल विकास",
  "प्रशिक्षण",
  "इंटर्नशिप",
  "अप्रेंटिस"
];