"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cj7RankingRows, loadCj7Ranking, DEFAULT_RANKING_FILTERS } from "@/lib/stats/ranking.mjs";
import { TABLE_PRIMARY_METRICS, format, labels, tips } from "@/lib/stats/present.mjs";
import { statsPlayerHref } from "../../../modules/cj7-stats-profile.mjs";
import type { Any } from "@/lib/legacy/runtime";
import { playerPhoto } from "@/lib/player-photo";
import { Field, inputCls } from "@/components/ui/cj";
import "@/styles/cj7-stats.css";

const getJson = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };

/** Classificação geral de jogadores da Home: mesma fonte e computação de /stats?season=COPA_JUNGE_7 (tabela). */
export function CJ7Ranking() {
  const [src, setSrc] = useState<Any>(null);
  const [err, setErr] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<string>(DEFAULT_RANKING_FILTERS.sort);
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  useEffect(() => { loadCj7Ranking(getJson).then(setSrc, () => setErr(true)); }, []);
  const rows: Any[] = useMemo(() => (src ? cj7RankingRows(src.dataset, { query, sort, direction }) : []), [src, query, sort, direction]);
  const sortBy = (k: string) => { if (k === sort) setDirection(direction === "desc" ? "asc" : "desc"); else { setSort(k); setDirection("desc"); } };

  const sortLabel = (k: string) => <><span className="cj-control-label">{labels[k]}</span><span className="cj-icon cj-icon-chevron-down cj-control-icon" aria-hidden="true" /></>;

  if (err) return <p className="text-[15px] text-[#9CA3AF]">Estatísticas indisponíveis no momento.</p>;
  return (
    <div className="stats-page flex flex-col gap-3" data-testid="home-cj7-ranking">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Buscar jogador" className="w-full max-w-xs"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome ou alias" autoComplete="off" className={inputCls} /></Field>
        <Link href="/stats?season=COPA_JUNGE_7&view=table" prefetch={false} className="btn-secondary">Ver stats completas</Link>
      </div>
      {!src ? <p className="text-[15px] text-[#9CA3AF]">Carregando estatísticas…</p> : (
        <div className="stats-scroll" role="region" aria-label="Classificação geral de jogadores; tabela com rolagem horizontal" tabIndex={0}>
          <table className="stats-table stats-table-ranked">
            <caption className="sr-only">Classificação geral de jogadores CJ7 · mesma ordem e números de /stats</caption>
            <colgroup><col className="stats-col-rank" /><col className="stats-col-player" />{TABLE_PRIMARY_METRICS.map((k) => <col key={k} className="stats-col-metric" />)}</colgroup>
            <thead><tr><th scope="col">#</th><th scope="col">Jogador / time</th>
              {TABLE_PRIMARY_METRICS.map((k) => <th key={k} scope="col" aria-sort={k === sort ? (direction === "asc" ? "ascending" : "descending") : undefined}>
                <button className="cj-sort-button" type="button" data-sort={k} title={tips[k] || labels[k]} onClick={() => sortBy(k)}>{sortLabel(k)}</button></th>)}
            </tr></thead>
            <tbody>{rows.map((p, i) => (
              <tr key={p.id} data-player-id={p.id}>
                <td className="stats-rank">{i + 1}</td>
                <th scope="row"><div className="stats-person">{/* eslint-disable-next-line @next/next/no-img-element */}<img className="stats-portrait" src={playerPhoto(p, p.photo || "/assets/CJL-logo-color-s1.png")} width={44} height={52} alt="" loading="lazy" /><div><div className="stats-name-team"><a className="stats-player-link" href={statsPlayerHref(p)}>{p.nickname}</a><small>{p.team}</small></div></div></div></th>
                {TABLE_PRIMARY_METRICS.map((k) => <td key={k} data-metric={k} className={k === "rating" ? "stats-rating" : undefined}>{format(p, k)}</td>)}
              </tr>))}</tbody>
          </table>
        </div>)}
    </div>
  );
}
