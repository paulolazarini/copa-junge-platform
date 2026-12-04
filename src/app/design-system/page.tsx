"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";
import { Sparkles, Check, Copy, Flame, Shield, Trophy } from "lucide-react";
import { Field as CjField, Select as CjSelect } from "@/components/ui/cj";

export default function DesignSystemPage() {
  const [copiedColor, setCopiedColor] = useState<string | null>(null);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedColor(text);
    toast.success(`Copiado para a área de transferência: ${text}`);
    setTimeout(() => setCopiedColor(null), 1500);
  };

  const colors = [
    { name: "Canvas", hex: "#0A0A0F", desc: "Fundo base do app (--bg-canvas)" },
    { name: "Superfície", hex: "#13131A", desc: "Header e superfícies (--bg-surface)" },
    { name: "Cartão", hex: "#1F1F2E", desc: "Cards e painéis (--bg-card)" },
    { name: "Elevated", hex: "#2D2D3D", desc: "Bordas e popovers (--bg-elevated)" },
    { name: "FACEIT Orange", hex: "#FF5500", desc: "Acento primário da competição" },
    { name: "HUD Cyan", hex: "#0EA5E9", desc: "Acento secundário e foco" },
    { name: "Sucesso", hex: "#10B981", desc: "Vitórias e estados positivos" },
    { name: "Perigo", hex: "#EF4444", desc: "Derrotas e ações destrutivas" },
    { name: "Aviso", hex: "#F59E0B", desc: "Alertas e pendências" },
    { name: "Especial", hex: "#A855F7", desc: "Destaques raros e potes roxos" },
  ];

  const potes = [
    { pote: 1, solid: "#C0392B", pastel: "#FCA5A5", border: "rgba(192, 57, 43, 0.4)", bg: "rgba(252, 165, 165, 0.15)" },
    { pote: 2, solid: "#9A58B5", pastel: "#D8B4FE", border: "rgba(154, 88, 181, 0.4)", bg: "rgba(216, 180, 254, 0.15)" },
    { pote: 3, solid: "#2ECC71", pastel: "#86EFAC", border: "rgba(46, 204, 113, 0.4)", bg: "rgba(134, 239, 172, 0.15)" },
    { pote: 4, solid: "#3498DB", pastel: "#FDBA74", border: "rgba(52, 152, 219, 0.4)", bg: "rgba(253, 186, 116, 0.15)" },
    { pote: 5, solid: "#F0C30F", pastel: "#FDE68A", border: "rgba(240, 195, 15, 0.4)", bg: "rgba(253, 230, 138, 0.15)" },
  ];

  return (
    <div className="shell flex flex-col gap-12 py-10">
      {/* Heading */}
      <section className="flex flex-col gap-3 border-b border-border/50 pb-6">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="border-faceit/40 text-faceit">
            Next.js App Router + Tailwind v4 + shadcn/ui
          </Badge>
          <span className="text-xs text-ink-muted">·</span>
          <span className="text-xs text-hud">Fase 2 de Migração</span>
        </div>
        <h1 className="font-display text-4xl text-ink sm:text-5xl">
          Design System & Catálogo Canônico
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Tokens visuais, componentes shadcn/ui estilizados, diretrizes do contêiner canônico{" "}
          <code className="rounded bg-medium px-1.5 py-0.5 text-xs text-faceit">.shell</code> e
          micro-interações BeUI Motion.
        </p>
      </section>

      {/* 01 · Cores & Tokens */}
      <section className="flex flex-col gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-hud">01 · Tokens</span>
          <h2 className="font-display text-2xl text-ink">Paleta Cromática & Potes</h2>
          <p className="text-xs text-ink-muted">Clique em uma amostra para copiar o código HEX.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {colors.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => copyToClipboard(c.hex)}
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card p-3 text-left transition-all hover:border-faceit/50 hover:-translate-y-0.5"
            >
              <div
                className="h-14 w-full rounded-lg border border-white/10 shadow-inner flex items-center justify-center"
                style={{ backgroundColor: c.hex }}
              >
                {copiedColor === c.hex ? (
                  <Check className="size-5 text-white drop-shadow-md" />
                ) : (
                  <Copy className="size-4 text-white/0 transition-all group-hover:text-white/80" />
                )}
              </div>
              <div className="mt-2.5">
                <div className="text-xs font-bold text-ink">{c.name}</div>
                <div className="text-[11px] font-mono text-ink-muted">{c.hex}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Potes */}
        <div className="mt-2 flex flex-col gap-2">
          <span className="text-xs font-semibold text-ink-muted">Cromática dos Potes Competitivos</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {potes.map((p) => (
              <div
                key={p.pote}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold"
                style={{ backgroundColor: p.bg, border: `1px solid ${p.border}`, color: p.pastel }}
              >
                <span>Pote {p.pote}</span>
                <span className="font-mono text-[10px] opacity-80">{p.solid}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 · Tipografia */}
      <section className="flex flex-col gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-hud">02 · Tipografia</span>
          <h2 className="font-display text-2xl text-ink">Escala e Hierarquia Esportiva</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-xl text-faceit">Display · Bebas Neue</CardTitle>
              <CardDescription>Títulos, cabeçalhos de torneio, pódio e números de pontuação.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="font-display text-4xl text-ink">COPA JUNGE 7 · TEMPORADA 2026</div>
              <div className="font-display text-5xl text-faceit tabular-nums">2.148 PONTOS</div>
              <div className="font-display text-2xl text-ink-muted">#1 NATUS VINTCHERE</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-bold text-hud">Interface · Inter</CardTitle>
              <CardDescription>Corpo de texto, controles, navegação e tabelas densas.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-ink-secondary">
              <p>
                A interface densa do ecossistema mantém facilidade de escaneamento através de contraste WCAG AA,
                alvos de toque mínimos de 44px e alinhamento de números tabulares.
              </p>
              <div className="flex gap-4 pt-2 text-xs font-medium">
                <span className="text-success font-semibold">1.29 Rating</span>
                <span className="text-ink">88.4 ADR</span>
                <span className="text-ink-muted">64.2% Winrate</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 03 · Contêiner Canônico .shell */}
      <section className="flex flex-col gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-hud">03 · Layout</span>
          <h2 className="font-display text-2xl text-ink">Contêiner Canônico .shell</h2>
          <p className="text-xs text-ink-muted">
            Regra rígida de AGENTS.md: nenhum elemento encosta nas bordas da viewport (respiro lateral garantido).
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <span className="text-xs font-bold text-faceit">Desktop (&gt; 900px)</span>
            <p className="mt-1 font-mono text-xs text-ink">min(1360px, 100% - 80px)</p>
            <p className="mt-2 text-xs text-ink-muted">40px de respiro lateral de cada lado.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <span className="text-xs font-bold text-hud">Tablet (681px a 900px)</span>
            <p className="mt-1 font-mono text-xs text-ink">calc(100% - 48px)</p>
            <p className="mt-2 text-xs text-ink-muted">24px de respiro lateral de cada lado.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <span className="text-xs font-bold text-emerald-400">Mobile (481px a 680px)</span>
            <p className="mt-1 font-mono text-xs text-ink">calc(100% - 32px)</p>
            <p className="mt-2 text-xs text-ink-muted">16px de respiro lateral de cada lado.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <span className="text-xs font-bold text-amber-400">Compact (&le; 480px)</span>
            <p className="mt-1 font-mono text-xs text-ink">calc(100% - 24px)</p>
            <p className="mt-2 text-xs text-ink-muted">12px de respiro lateral mínimo.</p>
          </div>
        </div>
      </section>

      {/* 04 · Componentes shadcn/ui */}
      <section className="flex flex-col gap-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-hud">04 · Componentes</span>
          <h2 className="font-display text-2xl text-ink">Catálogo shadcn/ui Customizado</h2>
        </div>

        {/* Botões */}
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-bold text-ink">Botões (Button Variants)</h3>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="default" onClick={() => toast.success("Ação primária executada!")}>
              <Flame className="size-4" /> Primário FACEIT
            </Button>
            <Button variant="secondary">Secundário</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destrutivo</Button>
            <Button variant="default" className="bg-hud text-black hover:bg-hud/80">
              <Shield className="size-4" /> HUD Ciano
            </Button>
            <Button disabled>Desabilitado</Button>
          </div>
        </div>

        {/* Badges */}
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-bold text-ink">Badges & Chips de Status</h3>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="default">Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="outline" className="border-faceit/40 text-faceit">FACEIT</Badge>
            <Badge variant="outline" className="border-hud/40 text-hud">HUD Active</Badge>
            <Badge variant="destructive">Eliminado</Badge>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">
              <span className="size-1.5 rounded-full bg-emerald-400" /> Ativo
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-500/10 px-2.5 py-0.5 text-xs font-semibold text-zinc-400 border border-zinc-500/30">
              Finalizada
            </span>
          </div>
        </div>

        {/* Formulários & Controles */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-ink">Campo de Busca (Input)</label>
            <Input placeholder="Buscar por jogador ou time..." className="bg-surface border-border text-xs" />
          </div>
          <div className="flex flex-col gap-2">
            <CjField label="Mapa"><CjSelect defaultValue=""><option value="">Todos os mapas</option><option>Mirage</option><option>Inferno</option></CjSelect></CjField>
            <label className="text-xs font-semibold text-ink">Seletor Canônico (Select do kit ui/cj)</label>
            <CjSelect aria-label="Seletor demonstrativo">
              <option>Copa Junge 7 · Season Oficial</option>
              <option>Copa Junge 6 · Histórico</option>
              <option>CJ League · Season 2</option>
            </CjSelect>
          </div>
        </div>

        {/* Alerts & Feedback */}
        <div className="flex flex-col gap-3">
          <Alert className="border-hud/30 bg-hud/10 text-hud">
            <Shield className="size-4" />
            <AlertTitle>Informação Competitiva</AlertTitle>
            <AlertDescription className="text-xs text-ink-secondary">
              O Draft da Copa Junge 7 está com inscrições homologadas e pontuações consolidadas.
            </AlertDescription>
          </Alert>
        </div>
      </section>

      {/* 05 · Micro-interações Motion */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-hud">05 · Motion</span>
          <h2 className="font-display text-2xl text-ink">BeUI Motion & Skeletons</h2>
          <p className="text-xs text-ink-muted">
            Transições leves, hover lifts táteis e respeito estrito a <code>prefers-reduced-motion</code>.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5 motion-interactive cursor-pointer">
            <div className="text-xs font-bold text-faceit">.motion-interactive</div>
            <p className="mt-1 text-xs text-ink-muted">Passe o cursor: elevação sutil translateY(-1px) e border-glow.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="text-xs font-bold text-hud">.cj-skeleton</div>
            <div className="mt-3 flex flex-col gap-2">
              <div className="cj-skeleton h-4 w-3/4 rounded" />
              <div className="cj-skeleton h-3 w-1/2 rounded" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="text-xs font-bold text-emerald-400">Interatividade & Sonner</div>
            <Button
              size="sm"
              className="mt-3 w-full"
              onClick={() => toast("Notificação BeUI disparada com sucesso!", { icon: "⚡" })}
            >
              Testar Toast
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
