"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

const navLinkStyle = {
  display: "inline-block",
  padding: "8px 14px",
  borderRadius: "8px",
  border: "1px solid #d1d5db",
  background: "#ffffff",
  color: "#111827",
  textDecoration: "none",
  fontSize: "14px",
  fontWeight: 600,
} as const;

type FormState = {
  title: string;
  department: string;
  category: string;
  location: string;
  posts: string;
  qualification: string;
  last_date: string;
  status: string;
  official_url: string;
  notification_url: string;
  description: string;
};

const initial: FormState = {
  title: "",
  department: "",
  category: "Government Jobs",
  location: "Rajasthan",
  posts: "",
  qualification: "",
  last_date: "",
  status: "Open",
  official_url: "",
  notification_url: "",
  description: "",
};

function extractDate(text: string) {
  const match = text.match(
    /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/
  );

  if (!match) return "";

  const day = match[1].padStart(2, "0");
  const month = match[2].padStart(2, "0");

  return `${match[3]}-${month}-${day}`;
}

export default function Admin() {
  const [form, setForm] = useState<FormState>(initial);
  const [msg, setMsg] = useState("Checking administrator access...");
  const [allowed, setAllowed] = useState(false);
  const [user, setUser] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    async function checkAdmin() {
      if (!supabase) {
        setMsg("Configure Supabase first.");
        return;
      }

      const { data, error: authError } =
        await supabase.auth.getUser();

      if (authError || !data.user) {
        setMsg("Please sign in first.");
        return;
      }

      setUser(data.user.email || "");

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .single();

      if (error) {
        setMsg("Profile Error: " + error.message);
        return;
      }

      if (profile?.role === "admin") {
        setAllowed(true);

        const saved = localStorage.getItem(
          "applyright_discovery_import"
        );

        if (saved) {
          try {
            const item = JSON.parse(saved);

            setForm((old) => ({
              ...old,
              title: item.title || old.title,
              department: item.source_name || old.department,
              official_url: item.source_url || old.official_url,
              notification_url:
                item.notification_url || old.notification_url,
            }));

            localStorage.removeItem(
              "applyright_discovery_import"
            );

            setMsg(
              "Discovery imported. Verify details before publishing."
            );
          } catch {
            localStorage.removeItem(
              "applyright_discovery_import"
            );
            setMsg("Could not import discovery.");
          }
        } else {
          setMsg("Administrator access granted.");
        }
      } else {
        setMsg("Administrator access required.");
      }
    }

    checkAdmin();
  }, []);

  const update = (key: keyof FormState, value: string) => {
    setForm((old) => ({
      ...old,
      [key]: value,
    }));
  };

  async function logout() {
    if (!supabase) return;

    setLoggingOut(true);
    setMsg("Signing out...");

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMsg("Logout failed: " + error.message);
      setLoggingOut(false);
      return;
    }

    setAllowed(false);
    setUser("");
    setForm(initial);
    setMsg("Successfully logged out. Please sign in again.");
    setLoggingOut(false);

    window.location.href = "/";
  }

  async function extractPDF() {
    if (!form.notification_url) {
      setMsg("Please enter the notification PDF URL first.");
      return;
    }

    setExtracting(true);
    setMsg("Reading notification PDF...");

    try {
      const response = await fetch("/api/automation/extract", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: form.notification_url,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "PDF extraction failed."
        );
      }

      const text = result.text as string;

      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const postsMatch = text.match(
        /(?:total\s+)?(?:number\s+of\s+)?(?:vacancies|posts|पदों की संख्या)\s*[:\-]?\s*(\d{1,6})/i
      );

      const qualificationIndex = lines.findIndex((line) =>
        /qualification|educational qualification|शैक्षणिक योग्यता/i.test(
          line
        )
      );

      const qualification =
        qualificationIndex >= 0
          ? lines
              .slice(qualificationIndex, qualificationIndex + 3)
              .join(" ")
              .slice(0, 300)
          : "";

      const dateLine = lines.find((line) =>
        /last date|closing date|application deadline|अंतिम तिथि/i.test(
          line
        )
      );

      const date = extractDate(dateLine || "");

      const title =
        lines.find(
          (line) =>
            line.length > 8 &&
            line.length < 150 &&
            /recruitment|vacancy|advertisement|भर्ती|आवेदन/i.test(
              line
            )
        ) || "";

      setForm((old) => ({
        ...old,
        title: old.title || title,
        posts: old.posts || (postsMatch ? postsMatch[1] : ""),
        qualification: old.qualification || qualification,
        last_date: old.last_date || date,
        description: old.description || text.slice(0, 2000),
      }));

      setMsg(
        "PDF read successfully. Verify all details against the original notification."
      );
    } catch (error) {
      setMsg(
        error instanceof Error
          ? error.message
          : "PDF extraction failed."
      );
    } finally {
      setExtracting(false);
    }
  }

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!supabase || !allowed) {
      setMsg("Supabase connection or admin access missing.");
      return;
    }

    setPublishing(true);
    setMsg("Publishing opportunity...");

    try {
      const { data, error: authError } =
        await supabase.auth.getUser();

      if (authError || !data.user) {
        throw new Error("Please sign in again.");
      }

      const record = {
        title: form.title.trim(),
        department: form.department.trim(),
        category: form.category,
        location: form.location.trim() || "Rajasthan",
        posts: form.posts ? Number(form.posts) : null,
        qualification: form.qualification.trim() || null,
        last_date: form.last_date || null,
        status: form.status,
        official_url: form.official_url.trim(),
        notification_url:
          form.notification_url.trim() || null,
        description: form.description.trim() || null,
        created_by: data.user.id,
        verified_at: new Date().toISOString().slice(0, 10),
      };

      if (
        !record.title ||
        !record.department ||
        !record.official_url
      ) {
        throw new Error(
          "Please fill in title, department and official URL."
        );
      }

      if (
        record.posts !== null &&
        (!Number.isInteger(record.posts) || record.posts < 0)
      ) {
        throw new Error("Please enter a valid number of posts.");
      }

      const { data: inserted, error } = await supabase
        .from("opportunities")
        .insert(record)
        .select("id")
        .single();

      if (error) {
        throw new Error(error.message);
      }

      if (!inserted) {
        throw new Error(
          "Database did not confirm the inserted listing."
        );
      }

      setMsg(
        "SUCCESS! Opportunity published. Listing ID: " +
          inserted.id
      );

      setForm(initial);
    } catch (error) {
      setMsg(
        "PUBLISH ERROR: " +
          (error instanceof Error
            ? error.message
            : "Unknown error")
      );
    } finally {
      setPublishing(false);
    }
  }

  return (
    <main className="admin-page">
      <div className="admin-wrap">
        <div className="admin-header">
          <h1>Opportunity Admin</h1>

          {user && (
            <>
              <p>{user}</p>

              <button
                type="button"
                className="auth-submit"
                onClick={logout}
                disabled={loggingOut}
              >
                {loggingOut ? "Logging out..." : "Logout"}
              </button>
            </>
          )}
        </div>

        <div className="admin-message">
          {msg}
        </div>

        {allowed && (
          <>
            <nav
              aria-label="Admin navigation"
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                marginTop: "12px",
                marginBottom: "16px",
              }}
            >
              <Link href="/" style={navLinkStyle}>
                &larr; Homepage
              </Link>
              <Link href="/admin/discoveries" style={navLinkStyle}>
                Discoveries Queue
              </Link>
              <Link href="/admin/monitoring" style={navLinkStyle}>
                Scan Monitoring
              </Link>
            </nav>
            <form onSubmit={publish} className="admin-form">
            <h2>Publish verified opportunity</h2>

            <div className="admin-grid">
              <label>
                Opportunity title
                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    update("title", e.target.value)
                  }
                />
              </label>

              <label>
                Department / authority
                <input
                  required
                  value={form.department}
                  onChange={(e) =>
                    update("department", e.target.value)
                  }
                />
              </label>

              <label>
                Location
                <input
                  value={form.location}
                  onChange={(e) =>
                    update("location", e.target.value)
                  }
                />
              </label>

              <label>
                Number of posts
                <input
                  type="number"
                  min="0"
                  value={form.posts}
                  onChange={(e) =>
                    update("posts", e.target.value)
                  }
                />
              </label>

              <label>
                Qualification
                <input
                  value={form.qualification}
                  onChange={(e) =>
                    update("qualification", e.target.value)
                  }
                />
              </label>

              <label>
                Last date
                <input
                  type="date"
                  value={form.last_date}
                  onChange={(e) =>
                    update("last_date", e.target.value)
                  }
                />
              </label>

              <label>
                Category
                <select
                  value={form.category}
                  onChange={(e) =>
                    update("category", e.target.value)
                  }
                >
                  {[
                    "Government Jobs",
                    "Scholarships",
                    "Admissions",
                    "Internships",
                    "Skill Programs",
                  ].map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Status
                <select
                  value={form.status}
                  onChange={(e) =>
                    update("status", e.target.value)
                  }
                >
                  {["Open", "Upcoming", "Closed"].map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Official details URL
                <input
                  required
                  type="url"
                  value={form.official_url}
                  onChange={(e) =>
                    update("official_url", e.target.value)
                  }
                />
              </label>

              <label>
                Notification PDF URL
                <input
                  type="url"
                  value={form.notification_url}
                  onChange={(e) =>
                    update("notification_url", e.target.value)
                  }
                />
              </label>
            </div>

            <button
              type="button"
              className="auth-submit"
              onClick={extractPDF}
              disabled={extracting}
            >
              {extracting
                ? "Reading PDF..."
                : "Extract PDF Details"}
            </button>

            <label>
              Description
              <textarea
                value={form.description}
                onChange={(e) =>
                  update("description", e.target.value)
                }
              />
            </label>

            <button
              className="auth-submit"
              disabled={publishing}
              type="submit"
            >
              {publishing
                ? "Publishing..."
                : "Publish Opportunity"}
            </button>

            <p className="admin-hint">
              Verify all extracted details against the original
              official notification before publishing.
            </p>
          </form>
          </>
        )}
      </div>
    </main>
  );
}