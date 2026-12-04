import Script from "next/script";
import { TimesRoute } from "@/components/times/TimesRoute";

export const metadata = { title: "Times CJ7 · Copa Junge" };

export default function Page() {
  return (<><Script src="/modules/cj7-player-photos.js" strategy="afterInteractive" /><TimesRoute /></>);
}
