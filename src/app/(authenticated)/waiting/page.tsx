import { WaitingRoom } from "@/components/waiting-room";

export default function WaitingPage({ searchParams }: { searchParams: { checkinId?: string } }) {
  return <WaitingRoom checkinId={searchParams.checkinId} />;
}
