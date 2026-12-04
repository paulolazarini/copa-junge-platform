"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * /v no desktop: QR code da enquete aberta para votar pelo celular.
 * Só aparece com uma enquete carregada (/v/<código> ou ?poll=) e em tela larga
 * com ponteiro fino; no celular a barra de votação já é a ação principal.
 */
function pollUrl(): string | null {
  const { origin, pathname, search } = window.location;
  const parts = pathname.split("/").filter(Boolean);
  const params = new URLSearchParams(search);
  const code = (parts[0] === "v" || parts[0] === "enquete" || parts[0] === "polls") && parts[1] ? parts[1] : params.get("poll") || params.get("id");
  if (!code) return null;
  return `${origin}/v/${encodeURIComponent(code)}`;
}

export function PollQr() {
  const [data, setData] = useState<{ url: string; svg: string } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);

  // Só mostra quando o legado carregou uma enquete válida (sem banner de erro).
  useEffect(() => {
    const check = () => {
      const main = document.getElementById("poll-main-section");
      const err = document.getElementById("poll-error-banner");
      const title = document.getElementById("poll-title")?.textContent?.trim();
      setReady(!!main && !main.hidden && !!title && !(err && !err.hidden && err.textContent?.trim()));
    };
    check();
    const id = window.setInterval(check, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px) and (pointer: fine)");
    let cancelled = false;
    const update = async () => {
      const url = pollUrl();
      if (!url || !mq.matches) { setData(null); return; }
      const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0A0A0F", light: "#FFFFFF" } });
      if (!cancelled) setData({ url, svg });
    };
    update();
    mq.addEventListener?.("change", update);
    window.addEventListener("popstate", update);
    return () => { cancelled = true; mq.removeEventListener?.("change", update); window.removeEventListener("popstate", update); };
  }, []);

  if (!data || hidden || !ready) return null;
  return (
    <aside className="cj-poll-qr" aria-label="Votar pelo celular" data-testid="poll-qr">
      <button type="button" className="cj-poll-qr__close" aria-label="Fechar QR code" onClick={() => setHidden(true)}>×</button>
      <div className="cj-poll-qr__code" role="img" aria-label={`QR code para ${data.url}`} dangerouslySetInnerHTML={{ __html: data.svg }} />
      <strong>Vote pelo celular</strong>
      <span>Aponte a câmera para abrir esta enquete.</span>
      <code>{data.url.replace(/^https?:\/\//, "")}</code>
    </aside>
  );
}
