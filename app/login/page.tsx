"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setMsg("Set Supabase environment variables first.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setMsg(error?.message || "Signed in. You can return to the homepage.");
  }

  async function signUp() {
    if (!supabase) {
      setMsg("Set Supabase environment variables first.");
      return;
    }
    const { error } = await supabase.auth.signUp({ email, password });
    setMsg(error?.message || "Check your email to confirm your account.");
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={signIn}>
        <Link href="/" className="auth-brand">
          ← APPLYRIGHT
        </Link>
        <h1>Welcome back.</h1>
        <p>Sign in to save and track opportunities.</p>
        <label>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="auth-submit">Sign in</button>
        <button type="button" className="auth-secondary" onClick={signUp}>
          Create account
        </button>
        {msg && <small className="auth-msg">{msg}</small>}
      </form>
    </main>
  );
}