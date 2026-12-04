import { PollQr } from "@/components/v/PollQr";
import { PollVote } from "@/components/v/PollVote";

export const metadata = { title: "Enquete · Copa Junge" };

// CJ-010: React (sem LegacyMount). Voto: /api/polls/:id/vote (fallback RPC cj7_polls_vote), igual ao legado.
export default function Page() {
  return (
    <div className="shell flex max-w-[720px] flex-col gap-6 py-6 lg:py-8">
      <PollVote />
      <PollQr />
    </div>
  );
}
