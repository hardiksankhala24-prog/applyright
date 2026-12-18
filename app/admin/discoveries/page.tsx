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
  const [expanded, setExpanded] = useState<string | null>(null);

  async function load() {
    if (!supabase) {
      setMsg("Supabase is not configured.");
      return;
    }

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      setMsg("Please sign in first.");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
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

  function importItem(item: Item) {
    localStorage.setItem(
      "applyright_discovery_import",
      JSON.stringify(item)
    );
    window.location.href = "/admin";
  }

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
          Check the original official source before publishing.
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

                  <button
                    type="button"
                    onClick={() =>
                      setExpanded(expanded === item.id ? null : item.id)
                    }
                  >
                    {expanded === item.id ? "Hide Details" : "View Details"}
                  </button>

                  {expanded === item.id && (
                    <div>
                      <p>Source: {item.source_name}</p>
                      <a href={item.source_url} target="_blank" rel="noreferrer">
                        Open official source ↗
                      </a>

                      {item.notification_url && (
                        <p>
                          <a
                            href={item.notification_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open notification PDF ↗
                          </a>
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => importItem(item)}
                  >
                    Import to Publish Form
                  </button>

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