"use client";

/**
 * Pick'em CJ7 · edição em React (CJ-010 fase 2, parte 2).
 * Estado/regras: src/lib/pickem/edit.mjs (paridade com modules/pickem.js em tests/pickem-react-edit-parity.test.mjs).
 * Escrita: o MESMO cliente do legado (services/pickem.js → RPC cj7_pickem_save_stage / publish_standings / publish_seeds),
 * rascunho de desempate no MESMO localStorage (cj7_pickem_pending_group_tie_order:<user>).
 * Login: modal compartilhado (AuthModalBridge.requestLogin); o pick tocado deslogado é aplicado após o login.
 */
import { Select } from "@/components/ui/cj";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { PlayoffBracket, type BracketTeam } from "@/components/ui/playoff-bracket";
import { calculateCommunityOdds, calculatePlayoffOdds } from "../../../modules/cj7-community-odds.mjs";
import resultsMod from "../../../modules/cj7-match-results.js";
import {
  CJ7_GROUP_MATCHES, CJ7_PLAYOFF_PICKEM_DEADLINE, CJ7_ROUND_LABELS, CJ7_TEAMS, getGroupTieBlocks, getRoundDeadline, groupTieResolutionSummary,
  isGroupStageComplete, isGroupTieOrderLocked, isRoundLocked, projectStandings, projectedSemifinals,
  setGroupTieOrder, teamCaptain, teamLogo, teamName, validateGroupPicks, validateGroupTieOrders,
} from "../../../modules/pickem-core.mjs";
import { pickemResultFeedback } from "../../../modules/pickem-results.mjs";
import {
  PLAYOFF_RELEASE_NOT_BEFORE, allGroupLocked, applyPick, initialEditState, moveTie, pendingTieOrderMessage,
  playoffsLocked, playoffsReleased, publishSeeds, restoreWithPending, savePickemStage, seedsOf, stageErrors,
  stageLocked, validateSeedPublish,
} from "@/lib/pickem/edit.mjs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const load = (src: string): Promise<Any> => import(/* webpackIgnore: true */ /* @vite-ignore */ src);
const CONFIG = { url: "https://ofutztjbepyurgcvhegn.supabase.co", publishableKey: "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0" };
const registry = resultsMod as Any;
const fmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const when = (v?: string | number | null) => (v ? fmt.format(new Date(v)) : "—");
const uname = (u: Any) => String(u?.user_metadata?.username || u?.email?.split("@")[0] || "Conta").trim();
// Rascunho de desempate: mesmas funções/chave de localStorage do legado (services/pickem.js).
let svcModule: Any = null;
const STORE = {
  read: (id: string) => svcModule?.readPendingGroupTieOrder(id) || [],
  persist: (id: string, o: Any) => Boolean(svcModule?.persistPendingGroupTieOrder(id, o)),
  clear: (id: string) => svcModule?.clearPendingGroupTieOrder(id),
};
type Pending = { pickType: string; pickId?: string; teamId: string } | null;

const TEAM_META: Record<string, { captain: string; color: string }> = {
  imb4: { captain: "imb4", color: "#EF4444" },
  semxocah: { captain: "imb4", color: "#EF4444" },
  jubalecsttv: { captain: "JubalecsTTV", color: "#F59E0B" },
  natus: { captain: "JubalecsTTV", color: "#F59E0B" },
  iagolas: { captain: "iAgoLas", color: "#8B5CF6" },
  gnus: { captain: "iAgoLas", color: "#8B5CF6" },
  daftzera: { captain: "daftzera", color: "#FF5500" },
  refluxo: { captain: "daftzera", color: "#FF5500" },
  lbasqueira: { captain: "LBasqueira", color: "#10B981" },
  pina: { captain: "LBasqueira", color: "#10B981" },
  umone1: { captain: "umone1", color: "#0EA5E9" },
  luminoia: { captain: "umone1", color: "#0EA5E9" },
};

const TEAM_COLORS: Record<string, string> = {
  imb4: "#EF4444",
  semxocah: "#EF4444",
  jubalecsttv: "#F59E0B",
  natus: "#F59E0B",
  iagolas: "#8B5CF6",
  gnus: "#8B5CF6",
  daftzera: "#FF5500",
  refluxo: "#FF5500",
  lbasqueira: "#10B981",
  pina: "#10B981",
  umone1: "#0EA5E9",
  luminoia: "#0EA5E9",
};

function Logo({ id, size = 24 }: { id?: string | null; size?: number }) {
  const src = id ? teamLogo(id) : "";
  return src ? <Image src={src} alt="" width={size} height={size} unoptimized className="shrink-0 object-contain" style={{ width: size, height: size }} /> : <span style={{ width: size, height: size }} className="shrink-0" />;
}

function countdown(target: number, now: number) {
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 86400))}d ${p(Math.floor((s % 86400) / 3600))}h ${p(Math.floor((s % 3600) / 60))}m ${p(s % 60)}s`;
}

const STATE_ICON: Record<string, string> = { correct: "✓", incorrect: "✕", pending: "◷", unpicked: "–", unavailable: "–" };
const TONE: Record<string, string> = { correct: "text-[#10B981]", incorrect: "text-[#EF4444]" };

/** Setas navegam entre as opções de um radiogroup (Space/Enter seleciona pelo próprio botão). */
function radioKeys(e: React.KeyboardEvent<HTMLDivElement>) {
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!(e.key in keys)) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const i = items.indexOf(document.activeElement as HTMLElement);
  if (i < 0) return;
  e.preventDefault();
  const next = items[(i + keys[e.key] + items.length) % items.length];
  next?.focus();
}

/** Opção de palpite padrão: nome completo visível, com placar e seleção também anunciados ao leitor de tela. */
function Option({
  selected,
  disabled,
  saving,
  onClick,
  label,
  sub,
  logo,
  testid,
  outcome,
}: {
  selected: boolean;
  disabled: boolean;
  saving?: boolean;
  onClick: () => void;
  label: string;
  sub: string;
  logo?: string;
  testid?: string;
  outcome?: string;
}) {
  const hit = selected && outcome === "correct";
  const miss = selected && outcome === "incorrect";
  const tone = hit
    ? "border-2 border-[#10B981] bg-[rgba(16,185,129,.10)]"
    : miss
    ? "border-2 border-[#EF4444] bg-[rgba(239,68,68,.08)]"
    : selected
    ? "border-2 border-[#FF5500] bg-[#3A2528]"
    : disabled
    ? "border border-[#2D2D3D] bg-[#1F1F2E]"
    : "border border-[#3D3D4D] bg-[#1F1F2E] hover:border-[#FF5500]";
  const scoreText = sub === "2–0" ? `vence por 2–0` : sub === "1–1" ? "1–1" : sub;
  return (
    <button
      type="button"
      role="radio" aria-checked={selected}
      aria-disabled={disabled || undefined}
      data-pick-option
      data-testid={testid}
      onClick={() => {
        if (!disabled) onClick();
      }}
      title={label}
      aria-label={`${label} ${scoreText}${selected ? ", selecionado" : ""}`}
      className={`pickem-option relative flex min-h-14 w-full min-w-0 items-center gap-3 rounded-[10px] px-3 py-2 text-left text-white transition-[transform,border-color,background-color] duration-150 ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0EA5E9] motion-reduce:transition-none ${
        disabled ? "cursor-default" : "active:scale-[0.97] motion-reduce:active:scale-100"
      } ${tone}`}
    >
      {logo && <Logo id={logo} size={24} />}
      <span className="min-w-0 flex-1 break-words text-[13px] font-semibold uppercase leading-4">
        {label}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <small className="whitespace-nowrap text-[12px] text-[#B7BDCA]">{sub}</small>
        {selected && (
          <b
            aria-hidden="true"
            className={`text-[14px] ${
              hit ? "text-[#10B981]" : miss ? "text-[#EF4444]" : "text-[#FF5500]"
            }`}
          >
            {saving ? "…" : miss ? "✕" : "✓"}
          </b>
        )}
      </span>
    </button>
  );
}

interface OptionProps {
  selected: boolean;
  label: string;
  scoreText: string;
  oddsText: string;
  disabled?: boolean;
  feedbackState?: string;
  onClick: () => void;
}

function OptionButton({ selected, label, scoreText, oddsText, disabled, feedbackState, onClick }: OptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${label} ${scoreText}`}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={onClick}
      className={`pickem-option relative flex min-h-14 w-full min-w-0 tactical-pick-btn ${selected ? "selected" : ""} ${selected && feedbackState === "correct" ? "is-correct" : ""} ${selected && feedbackState === "incorrect" ? "is-incorrect" : ""}`}
    >
      <span className="min-w-0 flex-1 break-words pick-result-label">{label} {scoreText}</span>
      <span className="pick-odds-indicator">{oddsText}</span>
      <span className="pick-badge-active">Escolhido</span>
    </button>
  );
}

export type PickemViewMode = "confronto";

export interface PickemEditorProps {
  sidebar?: React.ReactNode;
  mode?: string;
  onModeChange?: (mode: string) => void;
}

export function PickemEditor({
  sidebar,
}: PickemEditorProps = {}) {

  const [now, setNow] = useState(0); // 0 até montar: evita mismatch de hidratação (relógio do servidor ≠ cliente)
  const [fantasyRounds, setFantasyRounds] = useState<Any>(null);
  const [settings, setSettings] = useState<Any>(null);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Any>(null);
  const [state, setState] = useState<Any>(initialEditState);
  const [stage, setStage] = useState<"group" | "playoffs">("group");
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [stagePicked, setStagePicked] = useState(false);
  const [clientError, setClientError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [seedDraft, setSeedDraft] = useState<string[]>([]);
  const [seedMsg, setSeedMsg] = useState({ error: "", ok: "" });
  const [shareStatus, setShareStatus] = useState<Record<string, string>>({});
  const [publicEntries, setPublicEntries] = useState<Any[]>([]);
  const [communityOdds, setCommunityOdds] = useState<Map<string, Any>>(new Map());
  const [communityLoaded, setCommunityLoaded] = useState(false);
  const svc = useRef<Any>(null);
  const [svcReady, setSvcReady] = useState(false);
  const pending = useRef<Pending>(null);

  const store = STORE;
  const ctx = useMemo(() => ({ userId: user?.id || "", settings, fantasyRounds, now, store }), [user, settings, fantasyRounds, now, store]);

  const boot = useCallback(async () => {
    try {
      const [mod, fantasy, admin] = await Promise.all([
        load("/services/pickem.js"),
        load("/services/fantasy-public.js").then((m) => m.loadFantasyPublicStats()).catch(() => null),
        load("/modules/admin-access.js").catch(() => null),
      ]);
      svc.current = { ...mod, client: mod.createPickemClient(CONFIG) };
      svcModule = mod; setSvcReady(true);
      const fr = Array.isArray(fantasy?.rounds) ? fantasy.rounds : null;
      setFantasyRounds(fr);
      const s = await svc.current.client.loadSettings().catch((e: Error) => { setClientError(e.message); return null; });
      setSettings(s);
      const session = mod.readPickemSession();
      const u = session?.user || null;
      setUser(u);
      const c = { userId: u?.id || "", settings: s, fantasyRounds: fr, now: Date.now(), store };
      if (u?.id) {
        const entry = await svc.current.client.loadMine().catch((e: Error) => { setClientError(e.message || "Não foi possível carregar seu Pick’em."); return null; });
        const r = restoreWithPending(u.id, entry?.picks || { group: {}, groupTieOrder: [], playoffs: {} }, c);
        setState({ ...initialEditState(), savedEntry: entry || null, ...r });
        if (admin?.isAdminSession?.(session)) admin.verifyAdminSession(session).then((ok: boolean) => setIsAdmin(Boolean(ok))).catch(() => {});
      } else {
        setState(initialEditState());
        setIsAdmin(false);
      }
      if (!stagePicked) setStage(playoffsReleased(c) ? "playoffs" : "group");

      // Carrega votos públicos para cálculo em tempo real das porcentagens de vitória de cada time
      try {
        const rawEntries = await svc.current.client.loadPublicGroupVotes();
        if (Array.isArray(rawEntries)) {
          setPublicEntries(rawEntries);
          const computed = calculateCommunityOdds(rawEntries, CJ7_GROUP_MATCHES);
          setCommunityOdds(new Map(computed.map((r: Any) => [r.matchId, r])));
          setCommunityLoaded(true);
        }
      } catch {
        setCommunityLoaded(true);
      }
    } catch (e) {
      setClientError((e as Error)?.message || "Pick’em indisponível.");
    } finally {
      setReady(true);
    }
  }, [store, stagePicked]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial assíncrona
    setNow(Date.now());
    void boot();
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    const onAuth = () => void boot();
    window.addEventListener("cj7:account-updated", onAuth);
    window.addEventListener("cj7:session-ended", onAuth);
    return () => { clearInterval(t); window.removeEventListener("cj7:account-updated", onAuth); window.removeEventListener("cj7:session-ended", onAuth); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pick tocado sem login: aplica depois do login (paridade com pendingAnonPick do legado).
  useEffect(() => {
    if (!user?.id || !pending.current || !ready) return;
    const p = pending.current; pending.current = null;
    setState((s: Any) => applyPick(s, p, ctx));
  }, [user, ready, ctx]);

  const pick = (p: NonNullable<Pending>) => {
    if (!user?.id) { pending.current = p; void requestLogin(() => void boot()); return; }
    setState((s: Any) => {
      const next = applyPick(s, p, ctx);
      if (next === s || p.pickType !== "group") return next;
      return { ...next, picks: withProvisionalTies(next.picks) };
    });
  };
  const tie = (teamId: string, points: number, direction: "up" | "down") => setState((s: Any) => moveTie(s, { teamId, points, direction }, ctx, stage));

  const save = async () => {
    if (!user?.id) { void requestLogin(() => void boot()); return; }
    if (!svc.current) return;
    setState((s: Any) => ({ ...s, saving: true, formError: "" }));
    const picksToSave = stage === "group" ? withProvisionalTies(state.picks) : state.picks;
    const next = await savePickemStage({ ...state, picks: picksToSave, saving: false }, stage, ctx, svc.current.client, uname(user));
    setState(next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cj7:pickem-saved"));
    }
  };

  const picks = stage === "group" ? withProvisionalTies(state.picks) : state.picks;
  const seeds = seedsOf(settings);
  const tieLocked = isGroupTieOrderLocked(fantasyRounds, now);
  const tieOptions = { autoResolveTies: tieLocked };
  const groupLocked = allGroupLocked(fantasyRounds, now);
  const released = playoffsReleased(ctx);
  const poLocked = playoffsLocked(ctx);
  const locked = stageLocked(stage, ctx);
  const busy = state.saving || (Boolean(user?.id) && !ready);
  const groupErr = validateGroupPicks(picks, { fantasyRounds, filterOpenRounds: true, now });
  const tieErr = validateGroupTieOrders(picks, tieOptions);
  const errors = stageErrors(stage, picks, ctx);
  const complete = errors.length === 0;
  const openRound = [1, 2, 3, 4, 5].find((r) => !isRoundLocked(r, fantasyRounds, now)) || null;
  const visibleRound = selectedRound ?? openRound ?? 5;
  const roundCount = (round: number) => CJ7_GROUP_MATCHES.filter((m: Any) => m.round === round && Boolean(picks.group[m.id])).length;
  const standings = projectStandings(picks, tieOptions);
  const tieSummary = groupTieResolutionSummary(picks, tieOptions);
  const playoffTeams: BracketTeam[] = (seeds && seeds.length >= 4)
    ? seeds.slice(0, 4).map((id: string, idx: number) => ({
        id,
        name: teamName(id),
        logo: teamLogo(id),
        seed: idx + 1,
      }))
    : (standings && standings.length >= 4)
      ? standings.slice(0, 4).map((item: Any, idx: number) => ({
          id: item.id,
          name: teamName(item.id),
          logo: teamLogo(item.id),
          seed: idx + 1,
        }))
      : [];
  const officialPlayoffs = useMemo(() => {
    const winnerOf = (id: string): string | null => {
      const result = (registry?.matches || []).find((m: Any) => m.id === id);
      const score = result ? registry.seriesScore(result) : null;
      if (!score || Math.max(score.teamA, score.teamB) !== 2 || score.teamA === score.teamB) return null;
      return score.teamA > score.teamB ? result.teamA : result.teamB;
    };
    return { semi1Winner: winnerOf("semifinal1"), semi2Winner: winnerOf("semifinal2"), champion: winnerOf("final") };
  }, []);
  const playoffOdds = useMemo(() => {
    return calculatePlayoffOdds(publicEntries, { top4: playoffTeams as Any, groupMatches: CJ7_GROUP_MATCHES as Any });
  }, [publicEntries, playoffTeams]);
  const pickedCount = stage === "group" ? Object.values(picks.group).filter(Boolean).length : (picks.playoffs.semifinal1 ? 1 : 0) + (picks.playoffs.semifinal2 ? 1 : 0) + (picks.playoffs.champion ? 1 : 0);
  const total = stage === "group" ? 15 : 3;
  const blocker = locked
    ? "Esta etapa está fechada para novas alterações."
    : complete
      ? ""
      : stage === "group"
        ? (groupErr.length ? `Faltam ${groupErr.length} resultados de jogos abertos.` : `Ordene ${tieErr.length} empate(s) para liberar o botão de salvar.`)
        : "Escolha os vencedores das semifinais e o campeão.";
  const saveMessage = state.formError || clientError || pendingTieOrderMessage(state, ctx) || blocker || (state.savedEntry ? `Último salvamento: ${when(state.savedEntry.updated_at)}.` : "Etapa completa e pronta para salvar.");
  const isErr = Boolean(state.formError || clientError || (state.pending && !groupLocked));
  const saveDisabled = !complete || busy || locked || !svcReady;
  const savedPicks = state.savedEntry?.picks || null;
  const canShareGroup = savedPicks && !validateGroupPicks(savedPicks, { fantasyRounds, filterOpenRounds: true, now }).length && !validateGroupTieOrders(savedPicks, tieOptions).length;
  const canSharePlayoffs = savedPicks && released && !stageErrors("playoffs", savedPicks, ctx).length;

  async function share(kind: "png" | "share" | "pdf", st: "group" | "playoffs") {
    const set = (m: string) => setShareStatus((s) => ({ ...s, [st]: m }));
    try {
      const pdf = await load("/modules/pickem-pdf.js");
      const handle = uname(user);
      const base = `pickem-cj7-${st === "group" ? "grupos" : "playoffs"}-${handle}`;
      let blob: Blob; let name: string;
      if (kind === "pdf") {
        set("Gerando PDF…");
        blob = await pdf.generatePickemPdfBlob(st, savedPicks, seeds, handle, (c: number, t: number, m: string) => set(`${m} (${c}/${t})`));
        name = `${base}-dossie.pdf`;
      } else {
        set("Preparando imagem…");
        await pdf.preloadPdfAssets();
        const canvas = document.createElement("canvas");
        if (st === "group") pdf.renderGroupSummaryPage(canvas, savedPicks, handle, 1); else pdf.renderPlayoffsPdfPage(canvas, savedPicks, seeds, handle, 1);
        blob = await new Promise<Blob>((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error("Não foi possível gerar a imagem."))), "image/png"));
        name = `${base}.png`;
        const file = new File([blob], name, { type: "image/png" });
        if (kind === "share" && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          try { await navigator.share({ files: [file], title: `Pick’em CJ7 de @${handle}`, text: "Confira meus palpites na Copa Junge 7!" }); set("Compartilhado com sucesso."); return; }
          catch (e) { if ((e as Error).name === "AbortError") { set(""); return; } }
        }
      }
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      set(kind === "pdf" ? "PDF do Dossiê baixado com sucesso." : kind === "share" ? "Imagem baixada para compartilhar." : "PNG baixado com sucesso.");
    } catch (e) { set(`Erro: ${(e as Error).message || "tente novamente."}`); }
  }

  async function publish() {
    const supported = settings?.group_standings_supported === true;
    const list = (supported ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3]).map((i) => seedDraft[i] || "");
    const err = validateSeedPublish(list, settings, Date.now());
    if (err) { setSeedMsg({ error: err, ok: "" }); return; }
    const admin = await load("/modules/admin-access.js");
    if (!(await admin.verifyAdminSession(svc.current.readPickemSession()))) { setSeedMsg({ error: "Sessão administrativa inválida. Entre novamente com a conta autorizada.", ok: "" }); return; }
    setState((s: Any) => ({ ...s, saving: true }));
    try {
      const r = await publishSeeds(list, settings, svc.current.client);
      setSettings(r.settings); setSeedMsg({ error: "", ok: r.message }); setStage("playoffs"); setStagePicked(true);
    } catch (e) { setSeedMsg({ error: (e as Error).message || "Não foi possível publicar os classificados.", ok: "" }); }
    finally { setState((s: Any) => ({ ...s, saving: false })); }
  }

  const isPlayoffs = stage === "playoffs";
  const playoffDeadlineIso = settings?.playoff_pick_deadline || CJ7_PLAYOFF_PICKEM_DEADLINE;
  const playoffOpen = !poLocked;
  const deadlineIso = isPlayoffs
    ? (playoffOpen ? playoffDeadlineIso : null)
    : (openRound ? getRoundDeadline(openRound, fantasyRounds) : (released && !poLocked ? playoffDeadlineIso : null));
  const msLeft = deadlineIso ? Date.parse(deadlineIso) - now : -1;
  const lastHour = msLeft > 0 && msLeft <= 3_600_000;

  if (!now) return <div className="h-40 animate-pulse rounded-xl bg-[#1F1F2E] motion-reduce:animate-none" role="status" aria-label="Carregando Pick’em" />;

  return (
    <div className="flex flex-col gap-6" data-pickem-editor>
      {/* Anúncio de fechamento: paridade com modules/pickem.js */}
      <aside
        aria-label="Prazo do Pick’em"
        data-pickem-deadline
        data-last-hour={lastHour || undefined}
        className={`pickem-deadline-card flex flex-col items-start justify-between gap-3 rounded-xl border border-l-4 bg-[#13131A] p-4 sm:flex-row sm:items-center sm:p-5 ${
          lastHour
            ? "border-[#F59E0B] border-l-[#F59E0B]"
            : "border-[#3D3D4D] border-l-[#FF5500]"
        }`}
      >
        <div className="grid gap-[3px]">
          <span className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#9CA3AF]">
            Fechamento das escolhas
            {lastHour && <b className="ml-2 text-[#F59E0B]">Última hora!</b>}
          </span>
          <strong className="text-[16px] text-white">
            {isPlayoffs
              ? (playoffOpen ? "Palpites dos Playoffs Abertos" : "Pick’ems bloqueados")
              : (openRound ? `Rodada ${openRound} fecha em breve` : (released && !poLocked ? "Fase de grupos encerrada · Playoffs abertos!" : "Pick’ems bloqueados"))}
          </strong>
          {deadlineIso && (
            <time dateTime={deadlineIso} className="text-[13px] text-[#9CA3AF]">
              {when(deadlineIso)}
            </time>
          )}
          <small className="hidden text-[13px] text-[#9CA3AF] min-[680px]:block">
            {isPlayoffs || (!openRound && released)
              ? "30 minutos antes do primeiro confronto dos playoffs"
              : "30 minutos antes do primeiro jogo da rodada"}
          </small>
        </div>
        <div
          className="grid min-w-0 justify-items-start gap-[3px] sm:min-w-[190px] sm:justify-items-end"
          data-pickem-countdown
          aria-label="Tempo restante até o bloqueio"
        >
          <span className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#9CA3AF]">
            {isPlayoffs
              ? (playoffOpen ? "Bloqueio dos Playoffs em" : "Prazo encerrado")
              : (openRound ? `Bloqueio da R${openRound} em` : (released && !poLocked ? "Playoffs em" : "Prazo encerrado"))}
          </span>
          <strong
            className="whitespace-nowrap font-display text-[24px] leading-none tabular-nums text-[#FF5500] min-[680px]:text-[28px]"
            aria-live="off"
          >
            {deadlineIso ? countdown(Date.parse(deadlineIso), now) : "00d 00h 00m 00s"}
          </strong>
        </div>
      </aside>

      {!user?.id && ready && (
        <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(14,165,233,.45)] bg-[rgba(14,165,233,.08)] px-4 py-3 text-[15px] text-white">
          <span>Entre para salvar {stage === "playoffs" ? "seus picks dos playoffs" : "seus picks da fase de grupos"}.</span>
          <span className="flex gap-2">
            <button type="button" className="min-h-11 rounded-[10px] bg-[#D44400] px-4 font-semibold text-white hover:bg-[#BF3F00]" onClick={() => void requestLogin(() => void boot())}>Entrar</button>
            <button type="button" className="min-h-11 rounded-[10px] border border-[#3D3D4D] px-4 font-semibold text-white" onClick={() => void requestLogin(() => void boot(), "signup")}>Criar conta</button>
          </span>
        </div>
      )}

      {/* Navegação Canônica em Pílulas (Rodadas 1 a 5 + Playoffs) */}
          <nav aria-label="Navegação das Rodadas do Pick’em" className="pickem-nav-container" id="pickem-round-nav">
            {[1, 2, 3, 4, 5].map((round) => {
              const closed = isRoundLocked(round, fantasyRounds, now);
              const active = stage === "group" && visibleRound === round;
              return (
                <button
                  key={round}
                  type="button"
                  className={`pickem-nav-pill ${active ? "active" : ""}`}
                  onClick={() => {
                    setStage("group");
                    setSelectedRound(round);
                    setStagePicked(true);
                  }}
                >
                  <span>Rodada {round}</span>
                  <span className="pill-badge-count" id={`pill-count-${round}`}>
                    {roundCount(round)}/3
                  </span>
                  {closed && <small className="text-[10px] opacity-75">Fim</small>}
                </button>
              );
            })}
            <button
              type="button"
              disabled={!released}
              className={`pickem-nav-pill ${stage === "playoffs" ? "active" : ""}`}
              onClick={() => {
                if (released) {
                  setStage("playoffs");
                  setSelectedRound(null);
                  setStagePicked(true);
                }
              }}
            >
              <span style={{ color: "#F59E0B" }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="inline-block shrink-0">
                  <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                  <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                  <path d="M4 22h16" />
                  <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                  <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                  <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                </svg>
              </span>
              <span>Playoffs</span>
            </button>
          </nav>

          {/* HUD de Progresso e Deadline */}
          <div className="pickem-hud">
            <div>
              <div className="pickem-hud-title" id="pickem-hud-title">
                {stage === "group" ? (
                  `RODADA ${visibleRound} · FASE DE GRUPOS`
                ) : (
                  <>
                    <span style={{ color: "#F59E0B" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2" className="inline-block">
                        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                        <path d="M4 22h16" />
                        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                      </svg>
                    </span>
                    PLAYOFFS CJ7 · PADRÃO VALVE CS2 MAJOR
                  </>
                )}
              </div>
              <div className="pickem-hud-meta" id="pickem-hud-meta">
                {stage === "group"
                  ? (deadlineIso ? `${lastHour ? "⚠️ Última hora! " : ""}Prazo de envio: ${when(deadlineIso)} (30 min antes do primeiro jogo)` : "Fase de grupos da Copa Junge 7")
                  : "Chaveamento tático com telemetria da moeda e árvore eliminatória interativa."}
              </div>
              <div className="pickem-progress-track">
                <div
                  className="pickem-progress-fill"
                  style={{ width: `${Math.min(100, Math.round((pickedCount / total) * 100))}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[13px] font-bold" style={{ color: "var(--color-hud-cyan, #0EA5E9)" }}>
                {pickedCount} / {total} PALPITES
              </span>
              <button
                type="button"
                data-pickem-save
                onClick={() => void save()}
                disabled={saveDisabled}
                className="min-h-11 rounded-[10px] bg-[#D44400] px-5 text-[14px] font-semibold text-white transition-all hover:bg-[#BF3F00] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#3D3D4D] disabled:text-[#9CA3AF]"
              >
                {state.saving ? "Salvando…" : "Salvar Palpites"}
              </button>
            </div>
          </div>

          <div className={stage === "playoffs" ? "flex flex-col gap-6 w-full" : "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]"}>
            <div className="flex min-w-0 flex-col gap-6">
              {stage === "group" ? (
                <>
                  {/* Cards de Confrontos da Rodada Atual */}
                  <div className="flex flex-col gap-4" id="round-matches-container">
                    {CJ7_GROUP_MATCHES.filter((m: Any) => m.round === visibleRound).map((m: Any, idx: number) => {
                      const chosen = picks.group[m.id];
                      const isComplete = Boolean(chosen);
                      const fb = pickemResultFeedback({ type: "group", fixture: m, chosen, registry });
                      const dis = busy || isRoundLocked(m.round, fantasyRounds, now);
                      const matchOdds = communityOdds.get(m.id);
                      const totalVotes = matchOdds?.totalVotes || 0;
                      const homeVotes = matchOdds?.outcomes?.home?.votes || 0;
                      const drawVotes = matchOdds?.outcomes?.draw?.votes || 0;
                      const awayVotes = matchOdds?.outcomes?.away?.votes || 0;
                      const decisiveVotes = homeVotes + awayVotes;

                      // Porcentagem de vitória relativa entre os dois times disputando aquele confronto em específico:
                      const homeWinPct = matchOdds?.winPct?.home ?? (decisiveVotes > 0 ? Math.round((homeVotes / decisiveVotes) * 100) : null);
                      const awayWinPct = matchOdds?.winPct?.away ?? (decisiveVotes > 0 && homeWinPct !== null ? 100 - homeWinPct : null);

                      // Porcentagens globais da torcida para cada opção:
                      const homeShare = matchOdds?.sharePct?.home ?? (totalVotes > 0 ? Math.round((homeVotes / totalVotes) * 100) : null);
                      const drawShare = matchOdds?.sharePct?.draw ?? (totalVotes > 0 ? Math.round((drawVotes / totalVotes) * 100) : null);
                      const awayShare = matchOdds?.sharePct?.away ?? (totalVotes > 0 ? Math.round((awayVotes / totalVotes) * 100) : null);

                      const homeName = teamName(m.home);
                      const awayName = teamName(m.away);
                      const homeCap = teamCaptain(m.home) || TEAM_META[m.home]?.captain || "—";
                      const awayCap = teamCaptain(m.away) || TEAM_META[m.away]?.captain || "—";
                      const homeColor = TEAM_COLORS[m.home] || "#3D3D4D";
                      const awayColor = TEAM_COLORS[m.away] || "#3D3D4D";

                      return (
                        <article
                          key={m.id}
                          className={`pickem-match-card ${isComplete ? "is-complete" : ""}`}
                          id={`match-card-${m.id}`}
                          data-match={m.id}
                        >
                          <div className="match-header-row">
                            <span id={`pe-lb-${m.id}`}>
                              <span className="sr-only">Confronto {m.id.split("-")[1]}: {homeName} x {awayName}</span>
                              CONFRONTO {idx + 1} · {when(m.scheduledAt)}
                            </span>
                            <span className={`match-status-tag ${isComplete ? "is-picked" : ""}`}>
                              {isComplete ? "Palpite Registrado" : "Aguardando Palpite"}
                            </span>
                          </div>

                          <div className="match-teams-duel">
                            <div className="duel-team">
                              <div className="team-badge-circle" style={{ borderColor: homeColor }}>
                                <Logo id={m.home} size={22} />
                              </div>
                              <div className="team-info-block">
                                <div className="team-title">{homeName}</div>
                                <div className="team-sub">Cap: {homeCap}</div>
                              </div>
                            </div>

                            <div className="duel-vs-separator" aria-hidden="true">VS</div>

                            <div className="duel-team away">
                              <div className="team-info-block">
                                <div className="team-title">{awayName}</div>
                                <div className="team-sub">Cap: {awayCap}</div>
                              </div>
                              <div className="team-badge-circle" style={{ borderColor: awayColor }}>
                                <Logo id={m.away} size={22} />
                              </div>
                            </div>
                          </div>

                          {/* Barra de porcentagem de vitória no confronto em específico */}
                          {homeWinPct !== null && awayWinPct !== null ? (
                            <div className="match-win-probability mb-3 mt-1 flex flex-col gap-1.5 rounded-lg border border-[#2D2D3D] bg-[#12121C] p-2.5">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-[#9CA3AF]">
                                <span className="flex items-center gap-1.5 text-white">
                                  <span className="font-bold text-[13px] text-[#10B981]">{homeWinPct}%</span> {homeName}
                                </span>
                                <span className="text-[10px] uppercase tracking-wider text-[#6B7280]">
                                  Probabilidade de Vitória no Confronto · {decisiveVotes} {decisiveVotes === 1 ? "palpite" : "palpites"}
                                </span>
                                <span className="flex items-center gap-1.5 text-white">
                                  {awayName} <span className="font-bold text-[13px] text-[#10B981]">{awayWinPct}%</span>
                                </span>
                              </div>
                              <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-[#1F1F2E]">
                                <div
                                  className="h-full transition-all duration-300"
                                  style={{ width: `${homeWinPct}%`, backgroundColor: homeColor }}
                                  title={`${homeName}: ${homeWinPct}% de vitória`}
                                />
                                <div
                                  className="h-full transition-all duration-300"
                                  style={{ width: `${awayWinPct}%`, backgroundColor: awayColor }}
                                  title={`${awayName}: ${awayWinPct}% de vitória`}
                                />
                              </div>
                            </div>
                          ) : (
                            communityLoaded && totalVotes === 0 ? (
                              <div className="mb-3 mt-1 text-center text-[11px] text-[#6B7280]">
                                Ainda não há palpites computados para este confronto.
                              </div>
                            ) : null
                          )}

                          <div className="pickem-match-options grid min-w-0 grid-cols-1 tactical-pick-group" role="radiogroup" aria-labelledby={`pe-lb-${m.id}`}>
                            <OptionButton
                              selected={chosen === m.home}
                              label={homeName}
                              scoreText="2–0"
                              oddsText={communityLoaded ? (homeShare != null ? `${homeShare}% da torcida` : "Sem votos") : "Carregando…"}
                              disabled={dis}
                              feedbackState={fb.state}
                              onClick={() => pick({ pickType: "group", pickId: m.id, teamId: m.home })}
                            />
                            <OptionButton
                              selected={chosen === "draw"}
                              label="Empate"
                              scoreText="1–1"
                              oddsText={communityLoaded ? (drawShare != null ? `${drawShare}% da torcida` : "Sem votos") : "Carregando…"}
                              disabled={dis}
                              feedbackState={fb.state}
                              onClick={() => pick({ pickType: "group", pickId: m.id, teamId: "draw" })}
                            />
                            <OptionButton
                              selected={chosen === m.away}
                              label={awayName}
                              scoreText="2–0"
                              oddsText={communityLoaded ? (awayShare != null ? `${awayShare}% da torcida` : "Sem votos") : "Carregando…"}
                              disabled={dis}
                              feedbackState={fb.state}
                              onClick={() => pick({ pickType: "group", pickId: m.id, teamId: m.away })}
                            />
                          </div>

                          {fb.label && (
                            <p id={`pe-fb-${m.id}`} className={`mt-2 text-[12px] leading-4 ${fb.state === "incorrect" ? "text-[#EF4444]" : fb.state === "correct" ? "text-[#10B981]" : "text-[#9CA3AF]"}`}>
                              <span aria-hidden="true">{STATE_ICON[fb.state] || ""} </span>{dis && !chosen ? "Sem palpite nesta rodada · " : ""}{fb.label}{fb.detail ? ` · ${fb.detail}` : ""}
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>

                  {/* Tabela de Classificação Projetada ao Vivo */}
                  <div className="standings-preview-panel">
                    <div className="standings-preview-header">
                      <div>
                        <h4>TABELA PROJETADA COM SEUS PALPITES</h4>
                        <p className="mt-1 text-[12px] text-[#9CA3AF]">
                          Vitória = 2 pts · Empate = 1 pt · Top 4 avança às Semifinais
                        </p>
                      </div>
                      <div className="standings-live-tag">Cálculo ao Vivo</div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="projected-table">
                        <thead>
                          <tr>
                            <th style={{ width: 36 }}>#</th>
                            <th className="th-team">Equipe</th>
                            <th style={{ width: 44 }}>J</th>
                            <th style={{ width: 44 }}>V</th>
                            <th style={{ width: 44 }}>E</th>
                            <th style={{ width: 44 }}>D</th>
                            <th style={{ width: 64, color: "#FFF" }}>PTS</th>
                            <th style={{ width: 140 }}>Status</th>
                          </tr>
                        </thead>
                        <tbody id="projected-standings-tbody">
                          {standings.map((it: Any, idx: number) => {
                            const isPlayoff = idx < 4;
                            const j = (it.wins || 0) + (it.draws || 0) + (it.losses || 0);
                            return (
                              <tr
                                key={it.id}
                                className={`projected-row ${isPlayoff ? "is-playoffs" : ""}`}
                              >
                                <td className="td-pos font-bold">{idx + 1}º</td>
                                <td className="td-team">
                                  <div className="td-team-content">
                                    <Logo id={it.id} size={22} />
                                    <span>{it.name}</span>
                                  </div>
                                </td>
                                <td>{j}</td>
                                <td>{it.wins || 0}</td>
                                <td>{it.draws || 0}</td>
                                <td>{it.losses || 0}</td>
                                <td className="font-bold text-white text-[15px]">{it.points || 0}</td>
                                <td>
                                  {isPlayoff ? (
                                    <span className="status-badge-g4">G-4 · Semifinal</span>
                                  ) : (
                                    <span className="status-badge-elim">Fora dos Playoffs</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {tieSummary.blocks.length > 0 && (
                      <div className="tie-breaker-callout" id="tie-breaker-box">
                        <div>
                          <strong className="text-[#FCD34D]">⚠️ Empate detectado na projeção:</strong>
                          <span className="ml-1 text-[#9CA3AF]">
                            {tieSummary.blocks.map((b: Any) => `${b.teamIds.length} times empatados com ${b.points} pts`).join(", ")}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {tieSummary.blocks.map((b: Any) => (
                            <button
                              key={b.points}
                              type="button"
                              onClick={() => {
                                if (b.order.length >= 2) {
                                  tie(b.order[0], b.points, "down");
                                }
                              }}
                              className="tie-breaker-btn"
                            >
                              <span>⇅ Alternar Seed ({b.points} pts)</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <section aria-labelledby="pe-po-conf" className="flex flex-col gap-4 w-full">
                  <h2 id="pe-po-conf" className="sr-only">Bracket dos playoffs</h2>
                  <PlayoffBracket
                    top4={playoffTeams}
                    picks={{
                      semi1: picks.playoffs.semifinal1 || picks.playoffs["semi-1"] || null,
                      semi2: picks.playoffs.semifinal2 || picks.playoffs["semi-2"] || null,
                      champion: picks.playoffs.champion || null,
                    }}
                    odds={playoffOdds}
                    onPickSemi1={(teamId) => pick({ pickType: "playoff", pickId: "semifinal1", teamId })}
                    onPickSemi2={(teamId) => pick({ pickType: "playoff", pickId: "semifinal2", teamId })}
                    onPickChampion={(teamId) => pick({ pickType: "champion", teamId })}
                    onSave={() => void save()}
                    saving={state.saving}
                    disabled={busy || poLocked}
                    saveMessage={saveMessage}
                    timerBadge={poLocked ? "Palpites encerrados" : deadlineIso ? countdown(Date.parse(deadlineIso), now) : undefined}
                    official={officialPlayoffs}
                  />
                  {canSharePlayoffs && (
                    <section aria-label="Compartilhar Pick’em salvo" className="flex flex-col gap-3 rounded-xl bg-[#1F1F2E] p-4">
                      <strong className="text-[14px] text-white">Playoffs · salvo</strong>
                      <div className="flex flex-wrap gap-2">
                        {([["share", "Compartilhar"], ["png", "Baixar PNG"], ["pdf", "Baixar PDF"]] as const).map(([k, l]) => (
                          <button key={k} type="button" onClick={() => void share(k, "playoffs")} className="min-h-11 rounded-[10px] border border-[#3D3D4D] px-3 text-[13px] font-semibold text-white hover:bg-[#262636]">{l}</button>
                        ))}
                      </div>
                      <p role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">{shareStatus.playoffs}</p>
                    </section>
                  )}
                </section>
              )}

              {isAdmin && (
                <section aria-labelledby="pe-admin-conf" className="rounded-xl border border-dashed border-[#3D3D4D] p-4">
                  <h3 id="pe-admin-conf" className="text-[16px] font-semibold text-white">Admin · classificação oficial dos grupos</h3>
                  {now < PLAYOFF_RELEASE_NOT_BEFORE && <p className="text-[13px] text-[#9CA3AF]">Disponível após o último jogo previsto da fase de grupos: {when(PLAYOFF_RELEASE_NOT_BEFORE)}.</p>}
                  {settings?.group_standings_supported !== true && <p className="text-[13px] text-[#9CA3AF]">A publicação de 5º e 6º ainda não está disponível neste servidor.</p>}
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {[1, 2, 3, 4, 5, 6].map((rank) => {
                      const dis = state.saving || (settings?.group_standings_supported !== true && rank > 4);
                      const cur = seedDraft[rank - 1] || (settings?.group_standings || settings?.playoff_seeds || [])[rank - 1] || "";
                      return (
                        <label key={rank} className="flex flex-col gap-1 text-[13px] text-[#9CA3AF]">{rank}º colocado
                          <Select data-pickem-seed={rank} disabled={dis} value={cur} onChange={(e) => setSeedDraft((d) => { const n = [...d]; n[rank - 1] = e.target.value; return n; })} className="w-auto">
                            <option value="">Selecionar time</option>
                            {CJ7_TEAMS.map((t: Any) => <option key={t.id} value={t.id} disabled={seedDraft.includes(t.id) && seedDraft[rank - 1] !== t.id}>{t.name}</option>)}
                          </Select>
                        </label>
                      );
                    })}
                  </div>
                  <button type="button" onClick={() => void publish()} disabled={state.saving || now < PLAYOFF_RELEASE_NOT_BEFORE} className="mt-3 min-h-11 rounded-[10px] border border-[#3D3D4D] px-4 font-semibold text-white disabled:opacity-50">{state.saving ? "Publicando…" : settings?.group_standings_supported === true ? "Publicar classificação completa" : "Publicar quatro classificados"}</button>
                  <p role="status" aria-live="polite" className={`mt-2 text-[13px] ${seedMsg.error ? "text-[#EF4444]" : "text-[#10B981]"}`}>{seedMsg.error || seedMsg.ok}</p>
                </section>
              )}
            </div>

            {stage !== "playoffs" && (
              <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
                {sidebar}
                <section aria-labelledby="pe-save-conf" className="hidden flex-col gap-3 rounded-xl border border-[#3D3D4D] bg-[#1F1F2E] p-5 lg:flex">
                  <h2 id="pe-save-conf" className="text-[18px] font-semibold text-white">{locked ? "Etapa encerrada" : "Seu progresso"}</h2>
                  <div className="flex items-baseline justify-between gap-2"><strong className="font-display text-[28px] tabular-nums text-white">{pickedCount}/{total}</strong><span className="text-[13px] text-[#B7BDCA]">palpites nesta etapa</span></div>
                  <div role="progressbar" aria-label="Palpites feitos nesta etapa" aria-valuenow={pickedCount} aria-valuemin={0} aria-valuemax={total} className="h-2 overflow-hidden rounded-full bg-[#3D3D4D]"><span className="block h-full rounded-full bg-[#FF5500]" style={{ width: `${pickedCount / total * 100}%` }} /></div>
                  {user?.id && <p className="text-[13px] text-[#9CA3AF]">Vinculado a <strong className="text-white">@{uname(user)}</strong>. Cada etapa é salva separadamente.</p>}
                  {stage === "group" && isGroupStageComplete(picks) && !tieErr.length && <ol className="flex flex-col gap-1 text-[13px] text-white">{standings.slice(0, 4).map((s: Any, i: number) => <li key={s.id} className="flex items-center gap-2"><b className="w-6">{i + 1}º</b><Logo id={s.id} size={16} />{s.name}</li>)}</ol>}
                  <SaveButton disabled={saveDisabled} saving={state.saving} label={state.savedEntry ? `Salvar ${stage === "group" ? "fase de grupos" : "playoffs"}` : "Salvar etapa"} onClick={() => void save()} />
                  <p role="status" aria-live="polite" className={`text-[13px] ${isErr ? "text-[#EF4444]" : "text-[#9CA3AF]"}`} data-pickem-status>{saveMessage}</p>
                </section>
                {(canShareGroup || canSharePlayoffs) && (
                  <section aria-label="Compartilhar Pick’em salvo" className="flex flex-col gap-3 rounded-xl bg-[#1F1F2E] p-4">
                    {(["group", "playoffs"] as const).filter((s) => (s === "group" ? canShareGroup : canSharePlayoffs)).map((s) => (
                      <div key={s} className="flex flex-col gap-2">
                        <strong className="text-[14px] text-white">{s === "group" ? "Fase de grupos" : "Playoffs"} · salvo</strong>
                        <div className="flex flex-wrap gap-2">
                          {([["share", "Compartilhar"], ["png", "Baixar PNG"], ["pdf", "Baixar PDF"]] as const).map(([k, l]) => (
                            <button key={k} type="button" onClick={() => void share(k, s)} className="min-h-11 rounded-[10px] border border-[#3D3D4D] px-3 text-[13px] font-semibold text-white hover:bg-[#262636]">{l}</button>
                          ))}
                        </div>
                        <p role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">{shareStatus[s]}</p>
                      </div>
                    ))}
                  </section>
                )}
              </aside>
            )}
          </div>

      {/* Mobile: barra sticky acima da BottomNav (spec parte1 §3: "4/6 picks" + Salvar laranja 48px). */}
      <div className="pickem-mobile-save sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 -mx-4 flex items-center gap-3 border-t border-[#2D2D3D] bg-[rgba(10,10,15,.96)] px-4 py-2 backdrop-blur lg:hidden">
        <div className="flex min-w-0 flex-1 flex-col"><strong className="text-[14px] tabular-nums text-white">{pickedCount}/{total} palpites</strong><span className={`line-clamp-2 text-[12px] ${isErr ? "text-[#EF4444]" : "text-[#B7BDCA]"}`}>{saveMessage}</span></div>
        <SaveButton disabled={saveDisabled} saving={state.saving} label="Salvar etapa" onClick={() => void save()} compact />
      </div>
    </div>
  );
}

/** Empate novo deixa de bloquear o Salvar: a ordem exibida (alfabética) vira a ordem salva até o usuário ajustar. */
function withProvisionalTies(picks: Any) {
  const next = JSON.parse(JSON.stringify(picks));
  for (const block of getGroupTieBlocks(next)) {
    if (!block.ordered) setGroupTieOrder(next, block.points, block.order);
  }
  return next;
}

function SaveButton({ disabled, saving, label, onClick, compact }: { disabled: boolean; saving: boolean; label: string; onClick: () => void; compact?: boolean }) {
  return (
    <button type="button" data-pickem-save onClick={onClick} disabled={disabled} aria-busy={saving || undefined}
      className={`relative min-h-12 rounded-[10px] bg-[#D44400] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#BF3F00] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#3D3D4D] disabled:text-[#9CA3AF] motion-reduce:active:scale-100 ${compact ? "px-5" : "w-full px-4"}`}>
      <span className={saving ? "opacity-0" : ""}>{label}</span>
      {saving && <span className="absolute inset-0 flex items-center justify-center">Salvando…</span>}
    </button>
  );
}
