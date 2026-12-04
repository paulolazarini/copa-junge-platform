"use client";

import { Select } from "@/components/ui/cj";
import { useState, useMemo } from "react";
import Image from "next/image";
import { Participant, getPlayerPhoto } from "@/lib/cj-data";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowUpDown, Search } from "lucide-react";

interface RankingTableProps {
  initialPlayers: Participant[];
}

type SortKey = "rankingPoints" | "kd" | "adr" | "winRate" | "rating" | "matchesPlayed" | "headshotPercentage";

export function RankingTable({ initialPlayers }: RankingTableProps) {
  const [search, setSearch] = useState("");
  const [selectedPot, setSelectedPot] = useState<string>("");
  const [minMatches, setMinMatches] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("rankingPoints");
  const [sortAsc, setSortAsc] = useState(false);

  const filtered = useMemo(() => {
    return initialPlayers
      .filter((p) => {
        const matchesName = p.name.toLowerCase().includes(search.toLowerCase().trim());
        const matchesPot = !selectedPot || (selectedPot === "cap" ? p.role === "captain" : p.pote === Number(selectedPot));
        const matchesCount = !minMatches || p.statsCJ.matchesPlayed >= 10;
        return matchesName && matchesPot && matchesCount;
      })
      .sort((a, b) => {
        let diff = 0;
        if (sortKey === "rankingPoints") diff = a.statsCJ.rankingPoints - b.statsCJ.rankingPoints;
        else if (sortKey === "kd") diff = a.statsCJ.kd - b.statsCJ.kd;
        else if (sortKey === "adr") diff = a.statsCJ.adr - b.statsCJ.adr;
        else if (sortKey === "winRate") diff = a.statsCJ.winRate - b.statsCJ.winRate;
        else if (sortKey === "rating") diff = a.statsCJ.rating - b.statsCJ.rating;
        else if (sortKey === "matchesPlayed") diff = a.statsCJ.matchesPlayed - b.statsCJ.matchesPlayed;
        else if (sortKey === "headshotPercentage") diff = a.statsCJ.headshotPercentage - b.statsCJ.headshotPercentage;

        return sortAsc ? diff : -diff;
      });
  }, [initialPlayers, search, selectedPot, minMatches, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Filters Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-ink-muted" />
            <Input
              type="search"
              placeholder="Buscar por nickname..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 bg-surface border-border text-xs h-9"
            />
          </div>

          <Select
            value={selectedPot}
            onChange={(e) => setSelectedPot(e.target.value)}
            className="w-auto"
            aria-label="Filtrar por pote"
          >
            <option value="">Todos os potes</option>
            <option value="cap">Capitães</option>
            <option value="1">Pote 1</option>
            <option value="2">Pote 2</option>
            <option value="3">Pote 3</option>
            <option value="4">Pote 4</option>
            <option value="5">Pote 5</option>
          </Select>

          <label className="flex items-center gap-2 text-xs text-ink-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={minMatches}
              onChange={(e) => setMinMatches(e.target.checked)}
              className="rounded border-border bg-surface text-faceit focus:ring-hud"
            />
            10+ partidas
          </label>
        </div>

        <div className="text-xs text-ink-muted">
          Exibindo <b className="text-ink">{filtered.length}</b> de {initialPlayers.length} atletas
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table className="w-full text-xs">
          <TableHeader className="bg-medium/60 text-ink-muted uppercase tracking-wider text-[11px]">
            <TableRow className="border-border">
              <TableHead className="w-12 text-center">#</TableHead>
              <TableHead className="min-w-[160px]">Jogador</TableHead>
              <TableHead className="w-20 text-center">Pote</TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("rankingPoints")}
              >
                <div className="inline-flex items-center gap-1 font-semibold text-faceit">
                  Pontos <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("matchesPlayed")}
              >
                <div className="inline-flex items-center gap-1">
                  Jogos <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("winRate")}
              >
                <div className="inline-flex items-center gap-1">
                  Winrate <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("kd")}
              >
                <div className="inline-flex items-center gap-1">
                  K/D <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("adr")}
              >
                <div className="inline-flex items-center gap-1">
                  ADR <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("headshotPercentage")}
              >
                <div className="inline-flex items-center gap-1">
                  HS% <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer text-right hover:text-ink select-none"
                onClick={() => handleSort("rating")}
              >
                <div className="inline-flex items-center gap-1">
                  Rating <ArrowUpDown className="size-3" />
                </div>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-32 text-center text-sm text-ink-muted">
                  Nenhum atleta encontrado para os filtros selecionados.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((player, idx) => {
                const photo = getPlayerPhoto(player.name, player.avatar);
                return (
                  <TableRow
                    key={player.id}
                    className="border-border hover:bg-medium/40 transition-colors"
                  >
                    <TableCell className="text-center font-display text-sm text-ink-muted">
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="relative size-7 shrink-0 overflow-hidden rounded-full border border-border">
                          <Image
                            src={photo}
                            alt=""
                            fill
                            className="object-cover"
                            sizes="28px"
                          />
                        </div>
                        <span className="font-semibold text-ink">{player.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {player.pote ? (
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          player.pote === 1 ? "bg-red-500/10 border-red-500/30 text-red-300" :
                          player.pote === 2 ? "bg-purple-500/10 border-purple-500/30 text-purple-300" :
                          player.pote === 3 ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" :
                          player.pote === 4 ? "bg-orange-500/10 border-orange-500/30 text-orange-300" :
                          "bg-amber-500/10 border-amber-500/30 text-amber-300"
                        }`}>
                          Pote {player.pote}
                        </span>
                      ) : (
                        <Badge variant="outline" className="h-4 px-1.5 text-[10px] border-hud/30 text-hud">
                          Capitão
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-display text-sm tabular-nums text-faceit font-bold">
                      {player.statsCJ.rankingPoints.toLocaleString("pt-BR")}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink-muted">
                      {player.statsCJ.matchesPlayed}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink font-medium">
                      {player.statsCJ.winRate.toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink font-medium">
                      {player.statsCJ.kd.toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink font-medium">
                      {player.statsCJ.adr.toFixed(1)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink font-medium">
                      {player.statsCJ.headshotPercentage.toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-success font-semibold">
                      {player.statsCJ.rating.toFixed(2)}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
