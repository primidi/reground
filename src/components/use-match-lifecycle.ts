"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type MatchUpdate = { ended_at: string | null };
type MatchSessionState = "active" | "ended" | "expired" | null;

type UseMatchLifecycleOptions = {
  matchId: string;
  onEnded: () => void;
  onConnectionError: (message: string) => void;
};

export function useMatchLifecycle({ matchId, onEnded, onConnectionError }: UseMatchLifecycleOptions) {
  const [matchEnded, setMatchEnded] = useState(false);
  const closeStarted = useRef(false);

  const closeSession = useCallback(() => {
    if (closeStarted.current) return;

    closeStarted.current = true;
    setMatchEnded(true);
    onEnded();
  }, [onEnded]);

  useEffect(() => {
    closeStarted.current = false;
    setMatchEnded(false);
  }, [matchId]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function revalidateSession() {
      const { data, error } = await supabase.rpc("get_match_session_state", {
        p_match_id: matchId,
      });

      if (!active || error) return;
      if ((data as MatchSessionState) === "ended") closeSession();
    }

    const channel = supabase
      .channel(`match-lifecycle-${matchId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "matches", filter: `id=eq.${matchId}` },
        (payload) => {
          if ((payload.new as MatchUpdate).ended_at) closeSession();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void revalidateSession();
        if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && active) {
          onConnectionError("We lost the session connection. We’ll keep checking whether this chat has ended.");
        }
      });

    const interval = window.setInterval(() => { void revalidateSession(); }, 5000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void revalidateSession();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void revalidateSession();

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void supabase.removeChannel(channel);
    };
  }, [closeSession, matchId, onConnectionError]);

  return { closeSession, matchEnded };
}
