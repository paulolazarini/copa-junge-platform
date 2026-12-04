/**
 * src/lib/account/history.ts
 * Utilitário canônico para resolver histórico real de participações do usuário
 * nas edições da Copa Junge (CJ1 a CJ7), garantindo ZERO dados mockados.
 */

export interface UserCopaParticipation {
  editionId: string;
  editionName: string;
  editionOrder: number;
  teamName: string;
  isCaptain: boolean;
  rating: number | null;
  kd: number | null;
  adr: number | null;
  matchesPlayed: number;
  wins: number;
  losses: number;
  isChampion: boolean;
  isRunnerUp: boolean;
}

export interface UserCopaHistory {
  memberSince: string;
  earliestEdition: string | null;
  participations: UserCopaParticipation[];
  pastEditions: UserCopaParticipation[];
  currentEdition: UserCopaParticipation | null;
  totalEditions: number;
  titlesCount: number;
  runnerUpCount: number;
}

let historyCache: any = null;
let identitiesCache: any = null;

async function loadData() {
  if (historyCache && identitiesCache) {
    return { history: historyCache, identities: identitiesCache };
  }

  try {
    const [hRes, idRes] = await Promise.all([
      fetch("/data/copa-junge-history.json", { cache: "force-cache" }),
      fetch("/data/player-identities.json", { cache: "force-cache" }),
    ]);

    if (hRes.ok) historyCache = await hRes.json();
    if (idRes.ok) identitiesCache = await idRes.json();
  } catch (err) {
    console.warn("[getUserCopaHistory] falha ao carregar datasets históricos:", err);
  }

  return { history: historyCache, identities: identitiesCache };
}

export async function getUserCopaHistory({
  faceitId,
  steam64,
  nickname,
  username,
  fullName,
}: {
  faceitId?: string | null;
  steam64?: string | null;
  nickname?: string | null;
  username?: string | null;
  fullName?: string | null;
}): Promise<UserCopaHistory> {
  const { history, identities } = await loadData();

  const emptyResult: UserCopaHistory = {
    memberSince: "Membro da Comunidade",
    earliestEdition: null,
    participations: [],
    pastEditions: [],
    currentEdition: null,
    totalEditions: 0,
    titlesCount: 0,
    runnerUpCount: 0,
  };

  if (!history || !history.editions) return emptyResult;

  const knownAliases = new Set<string>();
  const addAlias = (s?: string | null) => {
    if (s && typeof s === "string") {
      const c = s.trim().toLowerCase();
      if (
        c &&
        c !== "jogador cj" &&
        c !== "jogadorcj" &&
        c !== "desafiante"
      ) {
        knownAliases.add(c);
      }
    }
  };

  addAlias(nickname);
  addAlias(username);
  if (fullName && fullName.trim().toLowerCase() !== "paulo lazarini") {
    addAlias(fullName);
  }

  // Escaneia identidades para consolidar apelidos históricos e links por Steam64 / FACEIT ID
  for (const ident of identities?.identities || []) {
    const matchFaceit = Boolean(faceitId && ident.faceitIds && ident.faceitIds.includes(faceitId));
    const matchSteam = Boolean(steam64 && ident.steamId64 === steam64);
    const matchName = [...knownAliases].some(
      (a) =>
        ident.displayName?.toLowerCase() === a ||
        (ident.historicalNames || []).some((h: string) => h.toLowerCase() === a)
    );

    if (matchFaceit || matchSteam || matchName) {
      addAlias(ident.displayName);
      (ident.historicalNames || []).forEach(addAlias);
    }
  }

  if (knownAliases.size === 0 && !faceitId && !steam64) {
    return emptyResult;
  }

  const participations: UserCopaParticipation[] = [];
  const editions = Object.values(history.editions || {}).sort(
    (a: any, b: any) => (a.order || 0) - (b.order || 0)
  ) as any[];

  for (const ed of editions) {
    let teamFound: any = null;
    for (const t of ed.teams || []) {
      for (const p of t.players || []) {
        const pName = typeof p === "string" ? p : p.nickname || p.name;
        if (pName && knownAliases.has(pName.toLowerCase())) {
          teamFound = t;
          break;
        }
      }
      if (teamFound) break;
    }

    const pStats = (ed.players || []).find(
      (p: any) =>
        (faceitId && p.playerId === faceitId) ||
        (p.nickname && knownAliases.has(p.nickname.toLowerCase()))
    );

    if (teamFound || (pStats && (pStats.matchesPlayed > 0 || pStats.rating > 0))) {
      const champ = ed.metadata?.champion;
      const runnerUp = ed.metadata?.runnerUp;
      const isChamp = Boolean(champ && champ.teamName === teamFound?.name);
      const isRunnerUp = Boolean(runnerUp && runnerUp.teamName === teamFound?.name);

      participations.push({
        editionId: ed.id,
        editionName: ed.name || `Copa Junge ${ed.order || ""}`,
        editionOrder: ed.order || 0,
        teamName: teamFound?.name || (pStats?.matchesPlayed ? "Jogador Inscrito" : "Sem equipe"),
        isCaptain: Boolean(
          teamFound?.captain && knownAliases.has(teamFound.captain.toLowerCase())
        ),
        rating: pStats?.rating && pStats.matchesPlayed > 0 ? Number(pStats.rating) : null,
        kd: pStats?.kd && pStats.matchesPlayed > 0 ? Number(pStats.kd) : null,
        adr: pStats?.adr && pStats.matchesPlayed > 0 ? Number(pStats.adr) : null,
        matchesPlayed: Number(pStats?.matchesPlayed || 0),
        wins: Number(pStats?.wins || 0),
        losses: Number(pStats?.losses || 0),
        isChampion: isChamp,
        isRunnerUp: isRunnerUp,
      });
    }
  }

  const earliestPlayed = participations.find((p) => p.matchesPlayed > 0);
  const earliest = earliestPlayed || participations[0];
  const memberSince = earliest
    ? `Membro desde ${earliest.editionId.toUpperCase()}`
    : "Membro da Comunidade";

  const pastEditions = participations.filter((p) => p.editionOrder < 7);
  const currentEdition = participations.find((p) => p.editionOrder === 7) || null;

  return {
    memberSince,
    earliestEdition: earliest ? earliest.editionId : null,
    participations,
    pastEditions,
    currentEdition,
    totalEditions: participations.length,
    titlesCount: participations.filter((p) => p.isChampion).length,
    runnerUpCount: participations.filter((p) => p.isRunnerUp).length,
  };
}
