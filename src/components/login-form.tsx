"use client";

import { FormEvent, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useMagicLinkCooldown } from "@/components/use-magic-link-cooldown";

function formatCooldown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function LoginForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [loading, setLoading] = useState(false);
  const requestInFlight = useRef(false);
  const {
    announcement,
    cooldownSeconds,
    isCoolingDownForRequestedEmail,
    requestedEmail,
    startCooldown,
  } = useMagicLinkCooldown(email);

  async function requestMagicLink() {
    if (!requestedEmail || requestInFlight.current) return;

    if (isCoolingDownForRequestedEmail) {
      setError("Please wait a minute before requesting another magic link.");
      return;
    }

    requestInFlight.current = true;
    setError(null);
    setLoading(true);

    const origin = window.location.origin;
    const { error: authError } = await createClient().auth.signInWithOtp({
      email: requestedEmail,
      options: { emailRedirectTo: `${origin}/auth/callback` },
    });

    requestInFlight.current = false;
    setLoading(false);

    if (authError) {
      if (authError.status === 429) {
        startCooldown(requestedEmail, "Please wait a minute before requesting another magic link.");
        setError("Please wait a minute before requesting another magic link.");
      } else {
        setError("We couldn’t send that magic link. Please check the address and try again.");
      }
      return;
    }

    setEmail(requestedEmail);
    startCooldown(requestedEmail, "A magic link was sent. You can request another link in 60 seconds.");
    setSent(true);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void requestMagicLink();
  }

  function useDifferentEmail() {
    setSent(false);
    setEmail("");
    setError(null);
  }

  const cooldownCopy = cooldownSeconds > 0
    ? `You can request another link in ${formatCooldown(cooldownSeconds)}.`
    : "You can request another link now.";

  return (
    <>
      <p aria-live="polite" className="sr-only">{announcement}</p>

      {sent ? (
        <div className="border border-line bg-white p-6">
          <h2 className="text-lg font-medium">Check your inbox</h2>
          <p className="mt-2 text-sm leading-6 text-sage">
            We sent a magic link to <span className="font-medium text-ink">{email}</span>. You can close this tab after opening it.
          </p>
          <p className="mt-3 text-sm text-sage" id="magic-link-cooldown">
            {cooldownCopy}
          </p>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium">
            <button
              aria-describedby="magic-link-cooldown"
              className="text-ink underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={loading || isCoolingDownForRequestedEmail}
              onClick={() => void requestMagicLink()}
              type="button"
            >
              {loading ? "Sending link…" : "Resend magic link"}
            </button>
            <button
              className="text-sage underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sage/30"
              onClick={useDifferentEmail}
              type="button"
            >
              Use a different email
            </button>
          </div>
          {error ? <p className="mt-4 text-sm text-red-700" role="alert">{error}</p> : null}
        </div>
      ) : (
        <form className="border border-line bg-white p-6" onSubmit={submit}>
          <label className="text-sm font-medium" htmlFor="email">Work email</label>
          <input
            aria-describedby={isCoolingDownForRequestedEmail ? "magic-link-cooldown" : undefined}
            autoComplete="email"
            className="mt-2 w-full border border-line bg-mist px-4 py-3 text-base outline-none transition focus:border-sage focus:ring-2 focus:ring-sage/20"
            id="email"
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            required
            type="email"
            value={email}
          />
          <p className="mt-3 text-xs leading-5 text-sage">No password needed. We’ll email you a secure sign-in link.</p>
          {isCoolingDownForRequestedEmail ? (
            <p className="mt-3 text-sm text-sage" id="magic-link-cooldown">{cooldownCopy}</p>
          ) : null}
          {error ? <p className="mt-4 text-sm text-red-700" role="alert">{error}</p> : null}
          <button
            className="mt-6 w-full bg-ink px-4 py-3 text-sm font-medium text-white transition hover:bg-ink/90 focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={loading || isCoolingDownForRequestedEmail}
            type="submit"
          >
            {loading ? "Sending link…" : "Send magic link"}
          </button>
        </form>
      )}
    </>
  );
}
