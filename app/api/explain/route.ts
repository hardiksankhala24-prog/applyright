import { NextResponse } from "next/server";
export async function POST(req: Request) {
  const { text } = await req.json();
  if (!text || typeof text !== "string" || text.length > 20000) {
    return NextResponse.json({ error: "Provide notification text (maximum 20,000 characters)." }, { status: 400 });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "AI explainer is not configured. Add GEMINI_API_KEY on the server." }, { status: 503 });
  const prompt = `Explain this recruitment/scholarship notification in simple Hindi. Use headings: पद/योजना, योग्यता, आयु सीमा, फीस, महत्वपूर्ण तिथियां, चयन प्रक्रिया, जरूरी दस्तावेज, आवेदन कैसे करें. Do not invent missing facts. Mark anything not stated as "notification में स्पष्ट नहीं". End by telling the user to verify the original official notification. Text:\\n${text}`;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`, {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})
  });
  const data = await response.json();
  if (!response.ok) return NextResponse.json({error:"AI provider request failed."},{status:502});
  const answer = data?.candidates?.[0]?.content?.parts?.map((p:{text?:string})=>p.text||"").join("\\n") || "No explanation returned.";
  return NextResponse.json({answer});
}
