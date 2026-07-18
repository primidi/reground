"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type FeedbackRow = { helpful: boolean };

export function DoneFeedback({ matchId }: { matchId?: string }) {
  const [submitted, setSubmitted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(Boolean(matchId));

  useEffect(() => {
    let active = true;

    async function loadExistingFeedback() {
      if (!matchId) {
        if (active) setChecking(false);
        return;
      }

      const { data, error: feedbackError } = await createClient()
        .from("match_feedback")
        .select("helpful")
        .eq("match_id", matchId)
        .maybeSingle<FeedbackRow>();

      if (!active) return;
      if (feedbackError) {
        setError("We couldn’t check whether you already responded. Please refresh and try again.");
      } else if (data) {
        setSubmitted(data.helpful);
      }
      setChecking(false);
    }

    void loadExistingFeedback();
    return () => { active = false; };
  }, [matchId]);

  async function submitFeedback(helpful: boolean) {
    if (!matchId || submitted !== null || saving || checking) return;

    setSaving(true);
    setError(null);
    const { data: inserted, error: feedbackError } = await createClient()
      .rpc("submit_match_feedback", { p_match_id: matchId, p_helpful: helpful });

    if (feedbackError) {
      setError("We couldn’t save that response. Please try again.");
      setSaving(false);
      return;
    }

    if (!inserted) {
      setError("That response has already been saved. Please refresh to see it.");
      setSaving(false);
      return;
    }

    setSubmitted(helpful);
    setSaving(false);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-6 py-12">
      <div className="w-full">
        <p className="text-sm font-semibold tracking-[0.18em] text-sage">REGROUND</p>
        <h1 className="mt-10 text-3xl font-semibold tracking-tight sm:text-4xl">Thanks for making space for this.</h1>
        <p className="mt-4 max-w-md text-base leading-7 text-sage">Was this conversation helpful?</p>

        {checking ? (
          <p className="mt-8 text-sm leading-6 text-sage" role="status">Checking your response…</p>
        ) : submitted === null && matchId ? (
          <div className="mt-8 flex gap-3">
            <button
              aria-label="Yes, this conversation was helpful"
              className="border border-line bg-white px-5 py-3 text-sm font-medium transition hover:border-sage hover:bg-mist focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:opacity-50"
              disabled={saving}
              onClick={() => void submitFeedback(true)}
              type="button"
            >
              {saving ? "Saving…" : "Thumbs up"}
            </button>
            <button
              aria-label="No, this conversation was not helpful"
              className="border border-line bg-white px-5 py-3 text-sm font-medium transition hover:border-sage hover:bg-mist focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:opacity-50"
              disabled={saving}
              onClick={() => void submitFeedback(false)}
              type="button"
            >
              Thumbs down
            </button>
          </div>
        ) : submitted === null ? (
          <p className="mt-8 text-sm leading-6 text-sage" role="status">This session has already been closed. You can start a new check-in whenever you’re ready.</p>
        ) : (
          <p className="mt-8 text-sm text-sage" role="status">Thanks for letting us know.</p>
        )}

        {error ? <p className="mt-4 text-sm text-red-700" role="alert">{error}</p> : null}
      </div>
    </main>
  );
}
