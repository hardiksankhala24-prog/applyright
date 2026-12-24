"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Search, MapPin, CalendarDays, ArrowUpRight, ShieldCheck, Bell, Bookmark, GraduationCap, BriefcaseBusiness, FileCheck2, Sparkles, Menu, X, RefreshCw } from "lucide-react";

type Vacancy = {
  id: string;
  title: string;
  department: string;
  category: string;
  location: string;
  posts: number | null;
  qualification: string;
  last_date: string | null;
  status: string;
  official_url: string;
  notification_url: string | null;
  description: string | null;
  created_at?: string;
  verified_at?: string | null;
};

const categories = ["All Opportunities", "Government Jobs", "Scholarships", "Admissions", "Internships", "Skill Programs"];
const fallback: Vacancy[] = [];

function dateLabel(date: string | null) {
  if (!date) return "Check notification";
  return new Date(date + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Home() {
  const [items, setItems] = useState<Vacancy[]>(fallback);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All Opportunities");
  const [status, setStatus] = useState("Open");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState("Connect Supabase and publish verified listings to show live opportunities.");
  const [saved, setSaved] = useState<string[]>([]);
  const [showSaved, setShowSaved] = useState(false);

  async function load() {
    setLoading(true);
    if (!supabase) { setItems([]); setLoading(false); return; }
    const { data, error } = await supabase.from("opportunities").select("*").order("last_date", { ascending: true });
    if (error) setNotice("Could not load opportunities. Check Supabase setup and table permissions.");
    else { setItems((data || []) as Vacancy[]); setNotice("Listings are served from the APPLYRIGHT database."); }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const visible = useMemo(() => items.filter((x) => {
    const text = `${x.title} ${x.department} ${x.qualification} ${x.location}`.toLowerCase();
    const matches = !query || text.includes(query.toLowerCase());
    const cat = category === "All Opportunities" || x.category === category;
    const st = status === "All" || x.status === status;
    const sv = !showSaved || saved.includes(x.id);
    return matches && cat && st && sv;
  }), [items, query, category, status, showSaved, saved]);

  function toggleSave(id: string) {
    setSaved((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">A</span><span>APPLY<span className="brand-light">RIGHT</span><small>RAJASTHAN OPPORTUNITIES</small></span></a>
        <nav className={mobileOpen ? "nav open" : "nav"}>
          <a href="#opportunities" onClick={() => setMobileOpen(false)}>Explore</a>
          <a href="#how" onClick={() => setMobileOpen(false)}>How it works</a>
          <a href="#tools" onClick={() => setMobileOpen(false)}>Tools</a>
          <a href="/login" className="nav-login">Sign in</a>
        </nav>
        <button className="menu-btn" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle menu">{mobileOpen ? <X /> : <Menu />}</button>
      </header>

      <section className="hero">
        <div className="hero-glow"></div>
        <div className="hero-content">
          <div className="eyebrow"><span className="pulse"></span> RAJASTHAN CAREER &amp; OPPORTUNITY PLATFORM</div>
          <h1>Your next opportunity.<br /><em>Right on time.</em></h1>
          <p className="hero-copy">Government vacancies, scholarships, admissions and career updates — organised in one trusted place.</p>
          <div className="hero-actions">
            <a className="btn-primary" href="#opportunities">Explore opportunities <ArrowUpRight size={18} /></a>
            <a className="btn-ghost" href="#how">How APPLYRIGHT works</a>
          </div>
          <div className="trust-row">
            <span><ShieldCheck size={16} /> Source-linked listings</span>
            <span><CalendarDays size={16} /> Deadline tracking</span>
            <span><Sparkles size={16} /> AI-assisted guidance</span>
          </div>
        </div>
        <div className="hero-card">
          <div className="card-top"><span className="live-dot"></span> OPPORTUNITY RADAR <span className="card-date">RAJASTHAN</span></div>
          <div className="radar-number">{items.length.toString().padStart(2, "0")}<small> live listings</small></div>
          <div className="radar-line"></div>
          <div className="radar-bottom"><span>Verified source links</span><strong>↗</strong></div>
          <p className="micro">Only published listings appear here. Always confirm details in the official notification.</p>
        </div>
      </section>

      <section className="stats">
        <div><strong>01</strong><span>Find opportunities</span></div>
        <div><strong>02</strong><span>Check eligibility</span></div>
        <div><strong>03</strong><span>Prepare documents</span></div>
        <div><strong>04</strong><span>Track deadlines</span></div>
      </section>

      <section className="section" id="opportunities">
        <div className="section-heading">
          <div>
            <div className="eyebrow dark">OPPORTUNITY RADAR</div>
            <h2>Explore what’s next.</h2>
            <p>Find relevant opportunities and go directly to their official source.</p>
          </div>
          <button className="refresh" onClick={load}><RefreshCw size={15} /> Refresh</button>
        </div>
        <div className="search-panel">
          <div className="searchbox"><Search size={19} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search post, department, qualification..." /></div>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}><option>Open</option><option>All</option><option>Upcoming</option><option>Closed</option></select>
          <button className={showSaved ? "saved-filter active" : "saved-filter"} onClick={() => setShowSaved(!showSaved)}><Bookmark size={16} /> Saved</button>
        </div>
        <div className="notice"><ShieldCheck size={16} />{notice}</div>
        {loading ? (
          <div className="empty">Loading opportunities…</div>
        ) : visible.length === 0 ? (
          <div className="empty"><div className="empty-icon"><Search /></div><h3>No matching opportunities yet</h3><p>New verified listings will appear here when published by the APPLYRIGHT team.</p></div>
        ) : (
          <div className="op-grid">
            {visible.map((v) => (
              <article className="op-card" key={v.id}>
                <div className="op-top">
                  <span className="tag">{v.category}</span>
                  <button className="bookmark" onClick={() => toggleSave(v.id)} aria-label="Save opportunity"><Bookmark size={18} fill={saved.includes(v.id) ? "currentColor" : "none"} /></button>
                </div>
                <h3>{v.title}</h3>
                <p className="department">{v.department}</p>
                <div className="op-meta">
                  <span><MapPin size={15} />{v.location || "Rajasthan"}</span>
                  <span><BriefcaseBusiness size={15} />{v.posts ?? "As notified"} posts</span>
                </div>
                <div className="qualification"><GraduationCap size={16} />{v.qualification || "See official notification"}</div>
                <div className="deadline"><span><CalendarDays size={15} /> Last date</span><strong>{dateLabel(v.last_date)}</strong></div>
                <div className="op-footer">
                  <span className={`status ${v.status.toLowerCase()}`}>{v.status}</span>
                  <div className="links">
                    {v.notification_url && <a href={v.notification_url} target="_blank" rel="noreferrer">PDF</a>}
                    <a className="apply" href={v.official_url} target="_blank" rel="noreferrer">Official details <ArrowUpRight size={15} /></a>
                  </div>
                </div>
                {v.verified_at && <div className="verified">Last verified: {dateLabel(v.verified_at)}</div>}
              </article>
            ))}
          </div>
        )}
        <p className="disclaimer">APPLYRIGHT is an independent information platform, not a government website. Official notifications and recruiting authority websites are final. Verify eligibility, dates and fees before applying.</p>
      </section>

      <section className="tools-section" id="tools">
        <div className="eyebrow">YOUR APPLICATION TOOLKIT</div>
        <h2>From discovery to ready-to-apply.</h2>
        <div className="tools-grid">
          <div className="tool"><span className="tool-icon"><FileCheck2 /></span><h3>Eligibility &amp; documents</h3><p>Understand qualification requirements and build a document checklist for each opportunity.</p></div>
          <div className="tool"><span className="tool-icon"><Bell /></span><h3>Deadline intelligence</h3><p>Keep track of application deadlines, admit cards, answer keys and result announcements.</p></div>
          <div className="tool"><span className="tool-icon"><Sparkles /></span><h3>AI notification explainer</h3><p>Turn complex notification language into clear, simple explanations with source references.</p></div>
          <div className="tool"><span className="tool-icon"><Bookmark /></span><h3>Saved opportunities</h3><p>Shortlist opportunities and return to their official application pages when ready.</p></div>
        </div>
      </section>

      <section className="how-section" id="how">
        <div>
          <div className="eyebrow dark">BUILT FOR CLARITY</div>
          <h2>Information you can act on.</h2>
          <p>Every published listing should carry its official source, notification document, application dates and last verification date.</p>
        </div>
        <div className="how-list">
          <div><b>01</b><span><strong>Discover</strong><small>Search vacancies, scholarships and admissions.</small></span></div>
          <div><b>02</b><span><strong>Understand</strong><small>Review eligibility, age limits, fees and selection process.</small></span></div>
          <div><b>03</b><span><strong>Apply with confidence</strong><small>Use official links and track your next steps.</small></span></div>
        </div>
      </section>

      <footer>
        <a className="brand footer-brand" href="#"><span className="brand-mark">A</span><span>APPLY<span className="brand-light">RIGHT</span><small>RAJASTHAN OPPORTUNITIES</small></span></a>
        <p>Find clearly. Prepare smartly. Apply right.</p>
        <div className="footer-links"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/admin">Admin</a></div>
        <small>© {new Date().getFullYear()} APPLYRIGHT. Independent information platform.</small>
      </footer>
    </main>
  );
}