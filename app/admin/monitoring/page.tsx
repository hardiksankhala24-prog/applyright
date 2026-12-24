"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

type SourceReport = {
  source: string;
  scanned: number;
  discovered: number;
  attempts?: number;
  http_status?: number;
  duration_ms?: number;
  error_type?: string;
  error?: string;
};

type Run = {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: "running" | "success" | "partial" | "failed";
  total_sources: number;
  successful_sources: number;
  failed_sources: number;
  links_found: number;
  new_links: number;
  report: SourceReport[];
};

function formatDuration(ms?: number) {
  if (typeof ms !== "number" || ms <= 0) return "-";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export default function AutomationMonitoring() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [message, setMessage] = useState("Checking administrator access...");

  async function load() {
    if (!supabase) {
      setMessage("Supabase is not configured.");
      return;
    }

    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setMessage("Please sign in first.");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", auth.user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
      setMessage("Administrator access required.");
      return;
    }

    const { data, error } = await supabase
      .from("scan_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(30);

    if (error) {
      setMessage(
        `Could not load scan history: ${error.message}. Confirm supabase/monitoring.sql has been run.`
      );
      return;
    }

    setRuns((data || []) as Run[]);
    setMessage(`${(data || []).length} recent scan records loaded.`);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <main className="admin-page">
      <div className="admin-wrap">
        <Link href="/admin">← Back to Admin</Link>
        <h1>Automation Monitoring</h1>
        <p>
          Historical scanner health stored in your Supabase database. Vercel log
          retention is not required.
        </p>
        <div className="admin-status">{message}</div>
        <button className="refresh" onClick={() => void load()}>
          Refresh scan history
        </button>

        {runs.length === 0 ? (
          <p>
            No scan history yet. Run the scheduled scan after applying the
            database migration.
          </p>
        ) : (
          runs.map((run) => (
            <article className="discovery-card" key={run.id}>
              <strong>
                {run.status.toUpperCase()} ·{" "}
                {new Date(run.started_at).toLocaleString("en-IN")}
              </strong>
              <small>
                Sources: {run.successful_sources}/{run.total_sources} successful
                · Failed: {run.failed_sources} · Links checked:{" "}
                {run.links_found} · New links: {run.new_links}
              </small>

              {run.report?.map((source) => (
                <div key={source.source} style={{ marginTop: "8px" }}>
                  <b>{source.source}</b> — {source.scanned} candidates,{" "}
                  {source.discovered} new · Attempts: {source.attempts ?? 0}
                  {source.http_status ? ` · HTTP ${source.http_status}` : ""}
                  {source.duration_ms
                    ? ` · Time: ${formatDuration(source.duration_ms)}`
                    : ""}
                  {source.error_type ? ` · Type: ${source.error_type}` : ""}
                  {source.error && (
                    <p className="monitor-error">{source.error}</p>
                  )}
                </div>
              ))}
            </article>
          ))
        )}
      </div>
    </main>
  );
}