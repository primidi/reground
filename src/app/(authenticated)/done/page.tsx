import { DoneFeedback } from "@/components/done-feedback";

export default function DonePage({ searchParams }: { searchParams: { matchId?: string } }) {
  return <DoneFeedback matchId={searchParams.matchId} />;
}
