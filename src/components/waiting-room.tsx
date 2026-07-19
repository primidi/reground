"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatCountdown, waitingPhase } from "@/utils/matching-timing";
import { createClient } from "@/utils/supabase/client";

type CheckinRow = {
  id: string;
  created_at: string;
  status: "waiting" | "matched" | "expired";
};

type MatchRow = {
  id: string;
  checkin_a: string;
  checkin_b: string;
};

export function WaitingRoom({ checkinId }: { checkinId?: string }) {
  const router = useRouter();
  const [checkin, setCheckin] = useState<CheckinRow | null>(null);
  const [checking, setChecking] = useState(true);
  const [openingDemo, setOpeningDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!checkinId) {
      router.replace("/checkin");
      return;
    }

    let active = true;
    const supabase = createClient();
    const channels: ReturnType<typeof supabase.channel>[] = [];
    const subscribedColumns = new Set<"user_a" | "user_b">();

    function openMatch(matchId: string) {
      if (active) router.replace(`/chat/${matchId}`);
    }

    async function findMatch() {
      const { data, error: matchError } = await supabase
        .from("matches")
        .select("id, checkin_a, checkin_b")
        .or(`checkin_a.eq.${checkinId},checkin_b.eq.${checkinId}`)
        .limit(1)
        .maybeSingle<MatchRow>();

      if (matchError) {
        if (active) setError("We couldn’t check your match status. Please refresh the page.");
        return false;
      }

      if (data) {
        openMatch(data.id);
        return true;
      }

      return false;
    }

    async function startWaiting() {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) {
        if (active) {
          setError("We couldn’t verify your session. Please refresh the page.");
          setChecking(false);
        }
        return;
      }
      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: currentCheckin, error: checkinError } = await supabase
        .from("checkins")
        .select("id, created_at, status")
        .eq("id", checkinId)
        .maybeSingle<CheckinRow>();

      if (checkinError || !currentCheckin) {
        if (active) {
          setError("We couldn’t find this check-in. Please start again.");
          setChecking(false);
        }
        return;
      }

      if (active) {
        setCheckin(currentCheckin);
        setChecking(false);
      }

      if (await findMatch()) return;

      const listenFor = (column: "user_a" | "user_b") => {
        const channel = supabase
          .channel(`waiting-${column}-${user.id}-${checkinId}`)
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "matches", filter: `${column}=eq.${user.id}` },
            (payload) => {
              const match = payload.new as MatchRow;
              if (match.checkin_a === checkinId || match.checkin_b === checkinId) openMatch(match.id);
            },
          )
          .subscribe((status) => {
            if (status === "SUBSCRIBED") {
              subscribedColumns.add(column);
              if (subscribedColumns.size === 2) void findMatch();
            }
            if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && active) {
              setError("We lost the live connection. Please refresh the page.");
            }
          });
        channels.push(channel);
      };

      listenFor("user_a");
      listenFor("user_b");
    }

    void startWaiting();
    return () => {
      active = false;
      channels.forEach((channel) => { void supabase.removeChannel(channel); });
    };
  }, [checkinId, router]);

  async function openDemoPeer() {
    if (!checkinId || openingDemo) return;

    setOpeningDemo(true);
    setError(null);
    const supabase = createClient();
    const { data: matchId, error: fallbackError } = await supabase
      .rpc("match_with_seed_now", { p_checkin_id: checkinId });

    if (fallbackError || !matchId) {
      const { data: concurrentMatch } = await supabase
        .from("matches")
        .select("id")
        .or(`checkin_a.eq.${checkinId},checkin_b.eq.${checkinId}`)
        .limit(1)
        .maybeSingle<{ id: string }>();

      if (concurrentMatch) {
        router.replace(`/chat/${concurrentMatch.id}`);
        return;
      }

      setError("We couldn’t start a demo conversation. A real match may already be connecting—please refresh.");
      setOpeningDemo(false);
      return;
    }

    router.replace(`/chat/${matchId}`);
  }

  const phase = checkin ? waitingPhase(checkin.created_at, now) : null;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-xl items-center px-6 py-12">
      <div aria-busy={checking} className="w-full">
        <div aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-sage" />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">Looking for someone to talk to</h1>

        {checking ? (
          <p className="mt-4 text-base leading-7 text-sage" role="status">Checking your match status…</p>
        ) : checkin && phase ? (
          <div className="mt-4 max-w-md">
            <p aria-live="polite" className="text-base leading-7 text-sage" role="status">{phase.message}</p>
            {phase.remainingMs > 0 ? (
              <p className="mt-5 text-sm font-medium text-ink">
                {phase.countdownLabel} <span aria-label={`${Math.ceil(phase.remainingMs / 1000)} seconds remaining`}>{formatCountdown(phase.remainingMs)}</span>
              </p>
            ) : <p className="mt-5 text-sm text-sage">This should only take a moment.</p>}
            <button
              className="mt-8 text-sm font-medium text-sage underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:cursor-wait disabled:opacity-60"
              disabled={openingDemo}
              onClick={() => void openDemoPeer()}
              type="button"
            >
              {openingDemo ? "Connecting…" : "Connect with a demo peer now"}
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="mt-6" role="alert">
            <p className="text-sm text-red-700">{error}</p>
            <button className="mt-3 text-sm font-medium text-ink underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sage/30" onClick={() => window.location.reload()} type="button">Refresh page</button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
