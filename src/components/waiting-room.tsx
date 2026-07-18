"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

type MatchRow = { id: string };

export function WaitingRoom() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    const channels: ReturnType<typeof supabase.channel>[] = [];

    function openMatch(matchId: string) {
      if (active) router.replace(`/chat/${matchId}`);
    }

    async function waitForMatch() {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) {
        if (active) setError("We couldn’t verify your session. Please refresh the page.");
        return;
      }
      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: existingMatch, error: existingMatchError } = await supabase
        .from("matches")
        .select("id")
        .or(`user_a.eq.${user.id},user_b.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<MatchRow>();

      if (existingMatchError) {
        if (active) setError("We couldn’t check your match status. Please refresh the page.");
        return;
      }
      if (existingMatch) {
        openMatch(existingMatch.id);
        return;
      }

      const listenFor = (column: "user_a" | "user_b") => {
        const channel = supabase
          .channel(`waiting-${column}-${user.id}`)
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "matches", filter: `${column}=eq.${user.id}` },
            (payload) => openMatch((payload.new as MatchRow).id),
          )
          .subscribe((status) => {
            if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && active) {
              setError("We lost the live connection. Please refresh the page.");
            }
          });
        channels.push(channel);
      };

      listenFor("user_a");
      listenFor("user_b");
    }

    void waitForMatch();
    return () => {
      active = false;
      channels.forEach((channel) => { void supabase.removeChannel(channel); });
    };
  }, [router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-6 py-12">
      <div aria-busy="true" aria-live="polite">
        <p className="text-sm font-semibold tracking-[0.18em] text-sage">REGROUND</p>
        <div aria-hidden="true" className="mt-10 h-2 w-2 animate-pulse rounded-full bg-sage" />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Looking for someone to talk to</h1>
        <p className="mt-4 max-w-md text-base leading-7 text-sage">We’re finding a peer from another company. This should only take a moment.</p>
        {error ? <p className="mt-6 text-sm text-red-700" role="alert">{error}</p> : null}
      </div>
    </main>
  );
}
