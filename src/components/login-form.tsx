"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/utils/supabase/client";

export function LoginForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setLoading(true);
    const origin = window.location.origin;
    const { error: authError } = await createClient().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${origin}/auth/callback` } });
    setLoading(false);
    if (authError) setError("We couldn’t send that magic link. Please check the address and try again."); else setSent(true);
  }

  if (sent) return <div role="status" className="border border-line bg-white p-6"><h2 className="text-lg font-medium">Check your inbox</h2><p className="mt-2 text-sm leading-6 text-sage">We sent a magic link to <span className="font-medium text-ink">{email}</span>. You can close this tab after opening it.</p><button className="mt-6 text-sm font-medium text-sage underline underline-offset-4" onClick={() => setSent(false)}>Use a different email</button></div>;
  return <form onSubmit={submit} className="border border-line bg-white p-6"><label htmlFor="email" className="text-sm font-medium">Work email</label><input id="email" name="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" className="mt-2 w-full border border-line bg-mist px-4 py-3 text-base outline-none transition focus:border-sage focus:ring-2 focus:ring-sage/20" /><p className="mt-3 text-xs leading-5 text-sage">No password needed. We’ll email you a secure sign-in link.</p>{error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}<button type="submit" disabled={loading} className="mt-6 w-full bg-ink px-4 py-3 text-sm font-medium text-white transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-60">{loading ? "Sending link…" : "Send magic link"}</button></form>;
}
