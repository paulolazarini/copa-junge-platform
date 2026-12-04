// Pastola · regras de tela portadas de modules/fantasy-entry-*.js (renderMarket/isOpen/rosterHtml).
export const AREAS = ['time', 'mercado', 'rodadas', 'ranking', 'jogadores', 'populares', 'regras'];
export const PUBLIC_AREAS = new Set(['ranking', 'jogadores', 'populares']);
export const STATUS_LABEL = {ABERTA: 'Mercado aberto', FECHADA: 'Mercado fechado', EM_APURACAO: 'Em apuração', FINALIZADA: 'Finalizada'};

/** isOpen() do legado: rodada ABERTA e antes do deadline pelo relógio do servidor. */
export const marketOpen = (state, serverNowMs) => Boolean(state?.current_round?.status === 'ABERTA' && serverNowMs < Date.parse(state.current_round.deadline));

/** Escalação válida: 5 atletas e exatamente 1 capitão. */
export const rosterValid = roster => (roster || []).length === 5 && (roster || []).filter(p => p.is_captain).length === 1;

export const ELIMINATED_TEAMS = new Set(['LUMINOIA', 'REFLUXO']);

export const isTeamEliminated = team => {
  if (!team) return false;
  return ELIMINATED_TEAMS.has(String(team).trim().toUpperCase());
};

/** Filtro/ordenação do mercado (renderMarket). */
export function filterMarket(players, {search = '', team = '', pot = '', price = '', sort = 'price'} = {}) {
  const q = search.toLocaleLowerCase('pt-BR');
  const rows = (players || []).filter(p => !isTeamEliminated(p.real_team)
    && p.nickname.toLocaleLowerCase('pt-BR').includes(q)
    && (!team || p.real_team === team) && (!pot || String(p.pot) === pot) && (!price || Number(p.price) <= Number(price)));
  const key = sort.replace('-', ''), dir = sort.startsWith('-') ? -1 : 1;
  return rows.sort((a, b) => dir * (key === 'nickname' ? a.nickname.localeCompare(b.nickname, 'pt-BR') : Number(a[key]) - Number(b[key])));
}

export const marketTeams = players => [...new Set((players || [])
  .map(p => p.real_team)
  .filter(t => !isTeamEliminated(t))
)].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/** Menor rating com duas casas que produz ao menos +0,1 pastuca na regra de preço. */
export function ratingMinForGain(price, maintenance) {
  if (price == null || maintenance == null || price === '' || maintenance === '') return null;
  const p = Number(price), m = Number(maintenance);
  if (!Number.isFinite(p) || !Number.isFinite(m) || p >= 50) return null;
  return Math.ceil((m + 0.01 - 1e-10) * 100) / 100;
}

/** Slots do campo 1-2-2 (renderPitchNode): índice do roster → posição. */
export const PITCH = [[3, 'Atacante'], [4, 'Pivô / AWP'], [1, 'Ala Esquerda'], [2, 'Ala Direita'], [0, 'Defesa / Fixo']];

const SLOT_SHORT = {'Defesa / Fixo': 'DF', 'Ala Esquerda': 'LE', 'Ala Direita': 'LD', 'Atacante': 'ATA', 'Pivô / AWP': 'AWP'};
/** Barra do mercado, da defesa ao ataque. Mesmos índices do campinho. */
export const LINEUP = [0, 1, 2, 3, 4].map(idx => {
  const pos = PITCH.find(([slot]) => slot === idx)[1];
  return {idx, pos, short: SLOT_SHORT[pos]};
});

/**
 * Saldo ÷ vagas abertas. O roster da API é compacto (um item por atleta, ordenado pelo slot).
 * Sem vaga, não há média.
 */
export function slotBudget(balance, filledCount) {
  const count = Number(filledCount);
  const filled = Math.min(5, Math.max(0, Number.isFinite(count) ? Math.trunc(count) : 0));
  const openSlots = 5 - filled;
  const cash = Number(balance);
  if (openSlots === 0 || !Number.isFinite(cash)) return {filled, openSlots, perSlot: null};
  return {filled, openSlots, perSlot: Math.round(Math.round(cash * 100) / openSlots) / 100};
}

/** Args das RPCs de escrita, idênticos ao legado. */
export const rpcArgs = {
  create: username => ['fantasy_create_team', {p_username: username}],
  trade: (player, action) => ['fantasy_trade', {p_player: player, p_action: action}],
  captain: player => ['fantasy_captain', {p_player: player}],
  admin: ({action, round, payload, key, reason}) => action === 'lock'
    ? ['fantasy_lock', {p_round: Number(round)}]
    : ['fantasy_admin', {p_action: action, p_round: Number(round), p_payload: payload, p_key: key, p_reason: reason}],
};
