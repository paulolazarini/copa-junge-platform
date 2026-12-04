import { getAllParticipants, getPodiumPlayers, getAwards } from "@/lib/cj-data";
import { HomeClient } from "@/components/home/HomeClient";
import { HistoricalEntryBoundary } from "@/components/portal/HistoricalEntryBoundary";

export default function HomePage() {
  const participants = getAllParticipants();
  const podiumPlayers = getPodiumPlayers();
  const awards = getAwards();

  return (
    <HistoricalEntryBoundary>
      <HomeClient participants={participants} podiumPlayers={podiumPlayers} awards={awards} />
    </HistoricalEntryBoundary>
  );
}
