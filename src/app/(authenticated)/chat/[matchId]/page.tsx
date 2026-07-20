import Link from "next/link";
import { redirect } from "next/navigation";
import { ChatRoom, type ChatMessage } from "@/components/chat-room";
import { createClient } from "@/utils/supabase/server";

type MatchContext = {
  match_id: string;
  match_tier: number;
  expires_at: string;
  other_label: string;
};

type MatchSessionState = "active" | "ended" | "expired" | null;

function ChatUnavailable() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-6 py-12">
      <div>
        <p className="text-sm font-semibold tracking-[0.18em] text-sage">REGROUND</p>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">We couldn’t open this chat.</h1>
        <p className="mt-4 max-w-md text-base leading-7 text-sage">The session may have ended, expired, or become temporarily unavailable.</p>
        <Link className="mt-8 inline-block text-sm font-medium text-ink underline underline-offset-4" href="/checkin">Return to check-in</Link>
      </div>
    </main>
  );
}

export default async function ChatPage({ params }: { params: { matchId: string } }) {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: context, error: contextError } = await supabase
    .rpc("get_match_chat_context", { p_match_id: params.matchId })
    .maybeSingle<MatchContext>();

  if (contextError) return <ChatUnavailable />;
  if (!context) {
    const { data: state, error: stateError } = await supabase.rpc("get_match_session_state", {
      p_match_id: params.matchId,
    });

    if (stateError) return <ChatUnavailable />;
    if ((state as MatchSessionState) === "ended") {
      redirect(`/done?matchId=${encodeURIComponent(params.matchId)}`);
    }

    redirect("/checkin");
  }

  const { data: messages, error: messagesError } = await supabase
    .from("messages")
    .select("id, sender_id, content, created_at")
    .eq("match_id", params.matchId)
    .order("created_at", { ascending: true });

  if (messagesError) return <ChatUnavailable />;

  return <ChatRoom currentUserId={user.id} expiresAt={context.expires_at} initialMessages={(messages ?? []) as ChatMessage[]} matchId={context.match_id} matchTier={context.match_tier} otherLabel={context.other_label} />;
}
