"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkinCategories, type CheckinCategory } from "@/utils/checkins";
import { createClient } from "@/utils/supabase/client";

type InsertedCheckin = { id: string };

export function CheckinForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState<CheckinCategory | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(category: CheckinCategory) {
    if (submitting) return;
    setSubmitting(category);
    setError(null);

    const supabase = createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError) {
      setError("We couldn’t verify your session. Please refresh and try again.");
      setSubmitting(null);
      return;
    }

    if (!user) {
      router.replace("/login");
      return;
    }

    const { data: checkin, error: insertError } = await supabase
      .from("checkins")
      .insert({ user_id: user.id, category })
      .select("id")
      .single<InsertedCheckin>();

    if (insertError || !checkin) {
      setError("We couldn’t save your check-in. Please try again.");
      setSubmitting(null);
      return;
    }

    router.push(`/waiting?checkinId=${encodeURIComponent(checkin.id)}`);
  }

  return (
    <div className="mt-8">
      <div className="space-y-3" role="list" aria-label="How are you feeling today?">
        {checkinCategories.map((category) => (
          <div key={category.value} role="listitem">
            <button
              className="w-full border border-line bg-white px-5 py-4 text-left transition hover:border-sage hover:bg-mist focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:cursor-wait disabled:opacity-60"
              disabled={submitting !== null}
              onClick={() => submit(category.value)}
              type="button"
            >
              <span className="block text-base font-medium">{category.title}</span>
              <span className="mt-1 block text-sm leading-6 text-sage">{category.description}</span>
            </button>
          </div>
        ))}
      </div>
      {error ? <p className="mt-4 text-sm text-red-700" role="alert">{error}</p> : null}
      <p className="mt-5 text-xs leading-5 text-sage">Choose the one that feels closest. There’s no right answer.</p>
    </div>
  );
}
