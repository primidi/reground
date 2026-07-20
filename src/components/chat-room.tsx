"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMatchLifecycle } from "@/components/use-match-lifecycle";
import { createClient } from "@/utils/supabase/client";

export type ChatMessage = {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

type ChatRoomProps = {
  matchId: string;
  currentUserId: string;
  matchTier: number;
  expiresAt: string;
  otherLabel: string;
  initialMessages: ChatMessage[];
};

function timeRemaining(expiresAt: string, now: number) {
  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return "This session has ended.";
  const totalMinutes = Math.ceil(remaining / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `Session ends in ${hours}h ${minutes}m.` : `Session ends in ${minutes}m.`;
}

export function ChatRoom({ matchId, currentUserId, matchTier, expiresAt, otherLabel, initialMessages }: ChatRoomProps) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [now, setNow] = useState(Date.now());
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const replyTimers = useRef<number[]>([]);
  const sessionClosed = useRef(false);
  const handleSessionEnded = useCallback(() => {
    sessionClosed.current = true;
    replyTimers.current.forEach((timer) => window.clearTimeout(timer));
    replyTimers.current = [];
    setDraft("");
    setEnding(true);
    router.replace(`/done?matchId=${encodeURIComponent(matchId)}`);
  }, [matchId, router]);
  const { closeSession, matchEnded } = useMatchLifecycle({
    matchId,
    onEnded: handleSessionEnded,
    onConnectionError: setError,
  });
  const sessionEnded = matchEnded || new Date(expiresAt).getTime() <= now;
  const sessionNote = useMemo(() => timeRemaining(expiresAt, now), [expiresAt, now]);

  function addMessage(message: ChatMessage) {
    setMessages((current) => current.some(({ id }) => id === message.id) ? current : [...current, message]);
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => () => {
    replyTimers.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`chat-${matchId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `match_id=eq.${matchId}` },
        (payload) => addMessage(payload.new as ChatMessage),
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setError("We lost the live message connection. Please refresh the page.");
        }
      });

    return () => { void supabase.removeChannel(channel); };
  }, [matchId]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending || sessionEnded || sessionClosed.current) return;

    setSending(true);
    setError(null);
    const supabase = createClient();
    const { data, error: messageError } = await supabase
      .from("messages")
      .insert({ match_id: matchId, sender_id: currentUserId, content })
      .select("id, sender_id, content, created_at")
      .single<ChatMessage>();

    if (messageError || !data) {
      setError("Your message could not be sent. Please try again.");
      setSending(false);
      return;
    }

    addMessage(data);
    setDraft("");
    setSending(false);

    if (sessionClosed.current) return;

    if (matchTier === 3) {
      const delay = 1500 + Math.floor(Math.random() * 1501);
      const timer = window.setTimeout(() => {
        void (async () => {
          const { error: replyError } = await supabase.rpc("send_seed_reply", { p_match_id: matchId });
          if (replyError && !sessionClosed.current) setError("The simulated peer couldn’t respond. You can keep writing if it helps.");
        })();
      }, delay);
      replyTimers.current.push(timer);
    }
  }

  async function endChat() {
    if (ending || sessionEnded || sessionClosed.current) return;
    setEnding(true);
    setError(null);
    const { error: endError } = await createClient()
      .rpc("end_match", { p_match_id: matchId });

    if (endError) {
      setError("We couldn’t end this chat. Please try again.");
      setEnding(false);
      return;
    }

    closeSession();
  }

  async function reportChat() {
    if (ending || sessionEnded || sessionClosed.current) return;
    setEnding(true);
    setError(null);
    const { error: reportError } = await createClient()
      .rpc("report_and_end_match", { p_match_id: matchId, p_reason: "Reported from chat" });

    if (reportError) {
      setError("We couldn’t submit the report. Please try again.");
      setEnding(false);
      return;
    }

    closeSession();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-4 sm:px-6 sm:py-6">
      <header className="border-b border-line pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-[0.18em] text-sage">REGROUND</p>
            <h1 className="mt-3 text-lg font-semibold">{otherLabel}</h1>
            <p className="mt-1 text-sm text-sage">{sessionNote}</p>
          </div>
          <div className="flex shrink-0 gap-3 text-sm">
            <button className="text-sage underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sage/30" disabled={ending || sessionEnded} onClick={reportChat} type="button">Report</button>
            <button className="text-ink underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:opacity-50" disabled={ending || sessionEnded} onClick={endChat} type="button">End chat</button>
          </div>
        </div>
        {matchTier === 3 ? <p className="mt-4 border-l-2 border-sage pl-3 text-sm leading-6 text-sage">You’re matched with a simulated peer for demo purposes.</p> : null}
      </header>

      <section aria-label="Messages" className="flex-1 py-6">
        {messages.length === 0 ? <p className="text-sm leading-6 text-sage" role="status">Say hello when you’re ready. There’s no pressure to explain everything.</p> : null}
        <ol className="space-y-4">
          {messages.map((message) => {
            const mine = message.sender_id === currentUserId;
            return (
              <li className={mine ? "ml-auto max-w-[85%]" : "max-w-[85%]"} key={message.id}>
                <p className="mb-1 text-xs text-sage">{mine ? "You" : otherLabel}</p>
                <div className={mine ? "bg-ink px-4 py-3 text-sm leading-6 text-white" : "border border-line bg-white px-4 py-3 text-sm leading-6"}>{message.content}</div>
              </li>
            );
          })}
        </ol>
      </section>

      <footer className="border-t border-line pt-4">
        <p className="mb-3 text-xs leading-5 text-sage">This is peer support, not therapy or crisis care. If you need immediate help, visit <a className="underline underline-offset-2" href="https://findahelpline.com/" rel="noreferrer" target="_blank">Find A Helpline</a>.</p>
        <form className="flex gap-3" onSubmit={sendMessage}>
          <label className="sr-only" htmlFor="message">Message</label>
          <input className="min-w-0 flex-1 border border-line bg-white px-3 py-3 text-sm outline-none focus:border-sage focus:ring-2 focus:ring-sage/20 disabled:bg-mist" disabled={sending || ending || sessionEnded} id="message" maxLength={2000} onChange={(event) => setDraft(event.target.value)} placeholder={sessionEnded ? "This session has ended" : "Write a message…"} value={draft} />
          <button className="bg-ink px-4 py-3 text-sm font-medium text-white transition hover:bg-ink/90 focus:outline-none focus:ring-2 focus:ring-sage/30 disabled:cursor-not-allowed disabled:opacity-60" disabled={!draft.trim() || sending || ending || sessionEnded} type="submit">{sending ? "Sending…" : "Send"}</button>
        </form>
        {error ? <p className="mt-3 text-sm text-red-700" role="alert">{error}</p> : null}
      </footer>
    </main>
  );
}
