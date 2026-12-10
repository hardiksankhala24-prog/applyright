"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

type Item = {
  id: string;
  source_name: string;
  title: string;
  source_url: string;
  notification_url: string | null;
  status: string;
  detected_at: string;
};

export default function Discoveries() {
  const [items, setItems] = useState<Item[]>([]);
  const [msg, setMsg] = useState("Loading...");
  const [ok, setOk] = useState(false);

  async function load() {
    if (!supabase) {
      setMsg("Supabase is not configured.");
      return;
    }

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      setMsg("Please sign in first.");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .single();

    if (profileError) {
      setMsg("Profile Error: " + profileError.message);
      return;
    }

    if (profile?.role !== "admin") {
      setMsg("Admin access required.");
      return;
    }

    setOk(true);

    const { data, error } = await supabase
      .from("discovered_items")
      .select("*")
      .eq("status", "needs_review")
      .order("detected_at", { ascending: false });

    if (error) {
      setMsg(error.message);
    } else {
      setItems((data || []) as Item[]);
      setMsg(`${(data || []).length} links waiting for review.`);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function mark(id: string, status: "approved" | "rejected") {
    if (!supabase) return;

    const { error } = await supabase
      .from("discovered_items")
      .update({
        status,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      setMsg(error.message);
    } else {
      setItems((old) => old.filter((item) => item.id !== id));
      setMsg(`Marked ${status}.`);
    }
  }

  return (
    <main className="admin-page">
      <div className="admin-wrap">
        <Link href="/admin">← Admin publishing</Link>

        <h1>Detected official links</h1>

        <p>
          Automation finds possible recruitment links.
          Check the original source before publishing.
        </p>

        <div className="admin-status">{msg}</div>

        {ok && (
          <>
            <button className="refresh" onClick={load}>
              Refresh queue
            </button>

            {items.length === 0 ? (
              <p>No pending links right now.</p>
            ) : (
              items.map((item) => (
                <article key={item.id} className="discovery-card">
                  <strong>{item.title}</strong>

                  <small>
                    {item.source_name} ·{" "}
                    {new Date(item.detected_at).toLocaleString("en-IN")}
                  </small>

                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open official source ↗
                  </a>

                  {item.notification_url && (
                    <a
                      href={item.notification_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open PDF ↗
                    </a>
                  )}

                  <div className="discovery-actions">
                    <button onClick={() => mark(item.id, "approved")}>
                      Mark reviewed
                    </button>

                    <button onClick={() => mark(item.id, "rejected")}>
                      Reject
                    </button>
                  </div>
                </article>
              ))
            )}
          </>
        )}
      </div>
    </main>
  );
}