import Script from "next/script";
import { PlayerDirectory } from "@/components/player/PlayerDirectory";

export const metadata = { title: "Jogadores · Copa Junge" };

export default function Page() {
  return (<><Script src="/modules/cj7-player-photos.js" strategy="afterInteractive" /><PlayerDirectory /></>);
}
