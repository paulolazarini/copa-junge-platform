"use client";
/** CJ Wrapped (CJ-010) em React: mesmo conteúdo estático do legado (wrapped.html), stories de 6 s, setas/toque/teclado. */
import { useCallback, useEffect, useState, type ReactNode } from "react";

const DURATION = 6000;
const THEME: Record<string, string> = { orange: "from-[#2a1206] to-[#0A0A0F]", purple: "from-[#1d0f33] to-[#0A0A0F]", cyan: "from-[#062430] to-[#0A0A0F]", emerald: "from-[#062a1d] to-[#0A0A0F]" };
type Slide = { theme: string; tag: string; season: string; sub: string; title: string; body: ReactNode; foot: ReactNode };
const Stat = ({ v, c, s, color = "text-white" }: { v: ReactNode; c: ReactNode; s?: string; color?: string }) => (
  <div className="flex w-full flex-col items-center gap-1 rounded-2xl bg-black/30 p-5 text-center"><span className={`font-display text-[56px] leading-none ${color}`}>{v}</span><p className="text-[14px] text-[#D1D5DB]">{c}</p>{s && <span className="text-[12px] text-[#9CA3AF]">{s}</span>}</div>
);
const SLIDES: Slide[] = [
  { theme: "orange", tag: "CJ Wrapped", season: "Season 2026", sub: "A retrospectiva oficial", title: "O ano da Copa Junge em números", body: <Stat v="15.062" c="Partidas computadas no ecossistema e confrontos decisivos" s="30 atletas avaliados · 5 edições consolidadas" />, foot: "Toque ou clique à direita para avançar →" },
  { theme: "orange", tag: "Prêmio Artilheiro", season: "Frag Leader", sub: "Maior impacto de eliminações", title: "umone1", body: (<>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="https://distribution.faceit-cdn.net/images/95c89501-2379-4425-b5e4-684b536df851.jpg" alt="umone1" className="mx-auto size-24 rounded-full object-cover" onError={(e) => { (e.target as HTMLImageElement).src = "/assets/icons/user.svg"; }} />
    <Stat v="4.620" c={<>Abates totais com K/D de <b>1.18</b> e 16.5 kills/jogo</>} s="Constância absoluta na linha de frente" /></>), foot: "Inimigo número 1 dos defensores" },
  { theme: "purple", tag: "Mestre dos Clutches", season: "Frio & Calculista", sub: "1 contra o mundo", title: "Sangue Frio nas Decisões", body: (<><div className="text-center text-[48px]" aria-hidden="true">👑</div><Stat v="74" color="text-[#C084FC]" c="Situações de 1v1 e 1v2 vencidas nos momentos de pressão" s="50 clutches de 1v1 convertidos com taxa de 25.7%" /></>), foot: "Nunca dê uma vantagem de 1v1 para ele" },
  { theme: "cyan", tag: "Arena Oficial", season: "Mapa Favorito", sub: "O território mais disputado", title: "O lar da comunidade", body: (<><div className="grid h-28 place-items-center rounded-2xl bg-cover bg-center" style={{ backgroundImage: "url('/assets/maps/de_mirage.png')" }}><span className="rounded-lg bg-black/60 px-3 py-1 font-display text-[28px] text-white">DE_MIRAGE</span></div><Stat v="42%" color="text-[#22D3EE]" c="De todas as partidas da temporada foram travadas na Mirage" s="Seguido por Inferno (26%) e Anubis (14%)" /></>), foot: "Smoke no meio e ligação cravada" },
  { theme: "orange", tag: "Dossiê de Rivalidades", season: "Pato & Carrasco", sub: "A rivalidade mais quente", title: "O Pato e o Carrasco", body: (
    <div className="flex w-full flex-col gap-3 rounded-2xl bg-black/30 p-5">
      <div className="flex items-center justify-between border-b border-white/10 pb-3"><div><span className="text-[11px] font-bold uppercase text-[#10B981]">🦆 Maior Pato (Freguês)</span><div className="font-display text-[24px] text-white">daftzera</div></div><span className="font-display text-[20px] text-[#10B981]">20 Vitórias</span></div>
      <div className="flex items-center justify-between"><div><span className="text-[11px] font-bold uppercase text-[#EF4444]">⚔️ Maior Carrasco</span><div className="font-display text-[24px] text-white">Snoop-D0gg</div></div><span className="font-display text-[20px] text-[#EF4444]">29 Derrotas</span></div>
    </div>), foot: "Amizades à parte na hora do defuse" },
];

export function WrappedStories() {
  const total = SLIDES.length + 1;
  const [i, setI] = useState(0);
  const [msg, setMsg] = useState("");
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(total - 1, n))), [total]);
  useEffect(() => { if (i >= total - 1) return; const t = setTimeout(() => go(i + 1), DURATION); return () => clearTimeout(t); }, [i, go, total]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "ArrowLeft") go(i - 1); if (e.key === "ArrowRight") go(i + 1); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [i, go]);
  const share = () => {
    if (navigator.share) navigator.share({ title: "Meu CJ Wrapped 2026", text: "Confira minhas estatísticas e retrospectiva oficial da Copa Junge!", url: location.href }).catch(() => {});
    else navigator.clipboard.writeText(location.href).then(() => setMsg("Link do CJ Wrapped copiado para a área de transferência! Compartilhe nos grupos!"));
  };
  const s = SLIDES[i];
  const theme = s ? s.theme : "emerald";
  return (
    <main className="flex min-h-[calc(100dvh-140px)] items-center justify-center px-3 py-6">
      <div className="relative flex w-full max-w-[440px] items-center gap-3">
        <button type="button" id="btn-prev-story" aria-label="Slide anterior" onClick={() => go(i - 1)} className="absolute -left-16 hidden size-11 rounded-full bg-[#1F1F2E] text-white md:block">❮</button>
        <div id="wrapped-box" className={`relative flex aspect-[9/16] max-h-[78dvh] w-full flex-col overflow-hidden rounded-3xl bg-gradient-to-b ${THEME[theme]} p-5`} aria-roledescription="stories" aria-label={`Story ${i + 1} de ${total}`}>
          <div id="wrapped-progress" className="flex gap-1" aria-hidden="true">
            {Array.from({ length: total }, (_, n) => <span key={n} className="h-1 flex-1 overflow-hidden rounded bg-white/20"><span key={`${n}-${i}`} className={`block h-full bg-white ${n < i ? "w-full" : n === i ? "wrapped-fill" : "w-0"}`} style={n === i && i < total - 1 ? { animation: `wrapped-fill ${DURATION}ms linear forwards` } : n === i ? { width: "100%" } : undefined} /></span>)}
          </div>
          <style>{`@keyframes wrapped-fill{from{width:0}to{width:100%}}@keyframes fadeIn{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion: reduce){.wrapped-fill{animation:none!important;width:100%}}`}</style>
          <div className="absolute inset-0 top-8 z-10 grid grid-cols-2" aria-hidden="true"><div id="touch-prev" title="Toque para voltar" onClick={() => go(i - 1)} /><div id="touch-next" title="Toque para avançar" onClick={() => go(i + 1)} /></div>
          <div className="mt-4 flex items-center justify-between">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="flex items-center gap-2 text-[13px] font-semibold text-white"><img src="/assets/CJL-logo-color-s1.png" alt="CJL" className="size-6" />{s ? s.tag : "Card Oficial CJ"}</span>
            <span className="rounded-full border border-white/30 px-2 py-0.5 text-[11px] text-white">{s ? s.season : "Consolidado"}</span>
          </div>
          <div key={i} className="flex flex-1 flex-col justify-center gap-3 animate-[fadeIn_240ms_ease-out] motion-reduce:animate-none">
            <span className="text-center text-[13px] uppercase tracking-wide text-[#D1D5DB]">{s ? s.sub : "Meu Resumo Competitivo"}</span>
            <h2 className="text-center font-display text-[32px] leading-9 text-white">{s ? s.title : "Copa Junge 2026"}</h2>
            {s ? s.body : (<>
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-black/30 p-4">
                {[["Rating Médio", "1.04", "text-white"], ["ADR Global", "78.4", "text-[#22D3EE]"], ["HS Rate", "57.2%", "text-[#FF5500]"], ["Tier Atribuído", "Tier S", "text-[#10B981]"]].map(([k, v, c]) => <div key={k}><span className="text-[10px] uppercase text-[#9CA3AF]">{k}</span><div className={`font-display text-[28px] ${c}`}>{v}</div></div>)}
              </div>
              <button type="button" id="btn-share-card" onClick={share} className="relative z-20 min-h-11 rounded-[10px] bg-[#D44400] px-4 font-semibold text-white hover:bg-[#BF3F00]">Compartilhar retrospectiva</button>
              {msg && <p role="status" className="text-center text-[13px] text-[#6EE7B7]">{msg}</p>}
            </>)}
          </div>
          <div className="text-center text-[11px] text-[#9CA3AF]">{s ? s.foot : <button type="button" onClick={() => go(0)} className="relative z-20 min-h-11 px-3 text-[#D1D5DB] hover:text-white">↺ Rever stories</button>}</div>
        </div>
        <button type="button" id="btn-next-story" aria-label="Próximo slide" onClick={() => go(i + 1)} className="absolute -right-16 hidden size-11 rounded-full bg-[#1F1F2E] text-white md:block">❯</button>
      </div>
    </main>
  );
}
