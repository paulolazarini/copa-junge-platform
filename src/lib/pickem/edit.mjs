// Pick'em CJ7 · regras de EDIÇÃO (port React, CJ-010 fase 2 parte 2).
// Espelha 1:1 as funções de estado de modules/pickem.js (restorePickemWithPendingTieOrder,
// handleClick [picks/desempate], savePickem, publishPlayoffSeeds). Escrita: o MESMO cliente
// services/pickem.js (RPC cj7_pickem_save_stage / cj7_pickem_publish_standings / cj7_pickem_publish_seeds).
// Paridade: tests/pickem-react-edit-parity.test.mjs roda o legado num vm e compara.
import {
  CJ7_GROUP_MATCHES, CJ7_PLAYOFF_PICKEM_DEADLINE, emptyPickem, getGroupTieBlocks, isGroupTieOrderLocked,
  isRoundLocked, isValidPlayoffSeeds, normalizePickem, setGroupTieOrder, validateGroupPicks,
  validateGroupTieOrders, validatePlayoffPicks,
} from '../../../modules/pickem-core.mjs';
import {validateOfficialGroupStandings} from '../../../modules/pickem-official-standings.mjs';

export const PLAYOFF_RELEASE_NOT_BEFORE = Date.parse(CJ7_GROUP_MATCHES[CJ7_GROUP_MATCHES.length - 1].scheduledAt);
const clone = v => JSON.parse(JSON.stringify(v));

export const seedsOf = settings => (isValidPlayoffSeeds(settings?.playoff_seeds) ? settings.playoff_seeds : null);
export const allGroupLocked = (fr, now) => [1, 2, 3, 4, 5].every(r => isRoundLocked(r, fr, now));
export const playoffsReleased = (ctx) => allGroupLocked(ctx.fantasyRounds, ctx.now) && Boolean(seedsOf(ctx.settings));
export const playoffLockTime = settings => Date.parse(settings?.playoff_pick_deadline || CJ7_PLAYOFF_PICKEM_DEADLINE);
export const playoffsLocked = ctx => !playoffsReleased(ctx) || ctx.now >= playoffLockTime(ctx.settings);
export const stageLocked = (stage, ctx) => (stage === 'group' ? allGroupLocked(ctx.fantasyRounds, ctx.now) : playoffsLocked(ctx));

export function initialEditState() {
  return {picks: emptyPickem(), savedEntry: null, pending: false, draftStored: false, formError: '', saving: false};
}

/** restorePickemWithPendingTieOrder do legado. store = {read, persist, clear}(userId[, order]). */
export function restoreWithPending(userId, savedPicks, ctx) {
  const seeds = seedsOf(ctx.settings);
  const normalized = normalizePickem(savedPicks, seeds);
  if (isGroupTieOrderLocked(ctx.fantasyRounds, ctx.now)) {
    ctx.store.clear(userId);
    return {picks: normalized, pending: false, draftStored: false};
  }
  const pendingOrder = ctx.store.read(userId);
  const restored = normalizePickem({...normalized, groupTieOrder: [...normalized.groupTieOrder, ...pendingOrder]}, seeds);
  if (JSON.stringify(restored.groupTieOrder) !== JSON.stringify(normalized.groupTieOrder)) {
    return {picks: restored, pending: true, draftStored: ctx.store.persist(userId, restored.groupTieOrder)};
  }
  ctx.store.clear(userId);
  return {picks: normalized, pending: false, draftStored: false};
}

function syncPendingAfterEdit(state, ctx) {
  if (!state.pending) return state;
  if (state.picks.groupTieOrder.length) return {...state, draftStored: ctx.store.persist(ctx.userId, state.picks.groupTieOrder)};
  ctx.store.clear(ctx.userId);
  return {...state, pending: false, draftStored: false};
}

/** Clique em time/empate/campeão (handleClick, ramo pickType). Retorna o mesmo objeto se não mudou. */
export function applyPick(state, {pickType, pickId, teamId}, ctx) {
  const picks = clone(state.picks);
  if (pickType === 'group') {
    const match = CJ7_GROUP_MATCHES.find(m => m.id === pickId);
    if (match && isRoundLocked(match.round, ctx.fantasyRounds, ctx.now)) return state;
    picks.group[pickId] = teamId;
  } else if (pickType === 'playoff') {
    if (playoffsLocked(ctx)) return state;
    picks.playoffs[pickId] = teamId;
  } else if (pickType === 'champion') {
    if (playoffsLocked(ctx)) return state;
    picks.playoffs.champion = teamId;
  } else return state;
  let next = {...state, picks: normalizePickem(picks, seedsOf(ctx.settings)), formError: ''};
  if (pickType === 'group') next = syncPendingAfterEdit(next, ctx);
  return next;
}

/** Botões ↑/↓ do bloco de desempate (handleClick, ramo tieOrderMove). */
export function moveTie(state, {teamId, points, direction}, ctx, stage = 'group') {
  if (isGroupTieOrderLocked(ctx.fantasyRounds, ctx.now)) return state;
  const picks = clone(state.picks);
  const block = getGroupTieBlocks(picks).find(b => b.points === points);
  if (!block) return state;
  const order = block.order.slice();
  const cur = order.indexOf(teamId);
  const nxt = cur + (direction === 'up' ? -1 : 1);
  if (cur < 0 || nxt < 0 || nxt >= order.length) return state;
  [order[cur], order[nxt]] = [order[nxt], order[cur]];
  if (!setGroupTieOrder(picks, points, order)) return state;
  let next = {...state, picks: normalizePickem(picks, seedsOf(ctx.settings)), formError: ''};
  if (stage === 'group') next = syncPendingAfterEdit(next, ctx);
  return next;
}

export function stageErrors(stage, picks, ctx) {
  return stage === 'group'
    ? [...validateGroupPicks(picks, {fantasyRounds: ctx.fantasyRounds, filterOpenRounds: true, now: ctx.now}),
       ...validateGroupTieOrders(picks, {autoResolveTies: isGroupTieOrderLocked(ctx.fantasyRounds, ctx.now)})]
    : validatePlayoffPicks(picks, seedsOf(ctx.settings));
}

export const savePayload = (stage, picks) => (stage === 'group' ? {group: picks.group, groupTieOrder: picks.groupTieOrder} : {playoffs: picks.playoffs});

/** savePickem do legado. client = createPickemClient(...) de services/pickem.js. */
export async function savePickemStage(state, stage, ctx, client, username) {
  if (state.saving || stageLocked(stage, ctx) || stageErrors(stage, state.picks, ctx).length) return state;
  const stagePicks = savePayload(stage, state.picks);
  const seeds = seedsOf(ctx.settings);
  try {
    const result = await client.save(stage, stagePicks);
    let savedEntry = result?.entry;
    if (Array.isArray(savedEntry)) savedEntry = savedEntry[0];
    if (!savedEntry?.updated_at) savedEntry = {...savedEntry, username, picks: state.picks, updated_at: new Date(ctx.now).toISOString()};
    if (stage === 'group' && result?.groupTieOrderSaved === false && stagePicks.groupTieOrder.length) {
      return {...state, savedEntry, formError: '', saving: false, pending: true,
        draftStored: ctx.store.persist(ctx.userId, stagePicks.groupTieOrder),
        picks: normalizePickem({...(savedEntry.picks || stagePicks), groupTieOrder: stagePicks.groupTieOrder}, seeds)};
    }
    if (stage === 'group') ctx.store.clear(ctx.userId);
    const r = restoreWithPending(ctx.userId, savedEntry.picks || state.picks, ctx);
    return {...state, savedEntry, formError: '', saving: false, picks: r.picks, pending: r.pending, draftStored: r.draftStored};
  } catch (error) {
    if (stage === 'group' && error.groupTieOrderCompatibilityFallback && stagePicks.groupTieOrder.length) {
      const stored = ctx.store.persist(ctx.userId, stagePicks.groupTieOrder);
      return {...state, saving: false, pending: true, draftStored: stored,
        formError: `${error.message || 'Não foi possível salvar esta etapa.'} ${stored ? 'O desempate foi preservado neste navegador; os palpites do grupo não foram salvos.' : 'O desempate não pôde ser preservado neste navegador; os palpites do grupo não foram salvos.'}`};
    }
    return {...state, saving: false, formError: error.message || 'Não foi possível salvar esta etapa.'};
  }
}

export function pendingTieOrderMessage(state, ctx) {
  if (!state.pending || isGroupTieOrderLocked(ctx.fantasyRounds, ctx.now)) return '';
  if (state.draftStored) return 'A fase de grupos foi salva. A ordem manual está guardada somente neste navegador; depois da atualização do servidor, salve novamente antes do prazo.';
  return 'A fase de grupos foi salva, mas a ordem manual ficou somente nesta tela e não foi guardada neste navegador. Mantenha a aba aberta e tente novamente depois da atualização do servidor.';
}

/** Validação da publicação de seeds/classificação (publishPlayoffSeeds), antes da chamada. */
export function validateSeedPublish(seeds, settings, now) {
  if (now < PLAYOFF_RELEASE_NOT_BEFORE) return 'A publicação ficará disponível após o último jogo previsto da fase de grupos.';
  const supported = settings?.group_standings_supported === true;
  const list = supported ? seeds.slice(0, 6) : seeds.slice(0, 4);
  if (supported ? !validateOfficialGroupStandings(list) : !isValidPlayoffSeeds(list)) {
    return supported ? 'Escolha seis times diferentes e válidos na ordem oficial.' : 'Escolha quatro times diferentes e válidos.';
  }
  return '';
}

export async function publishSeeds(seeds, settings, client) {
  const supported = settings?.group_standings_supported === true;
  const list = supported ? seeds.slice(0, 6) : seeds.slice(0, 4);
  const next = await client[supported ? 'setGroupStandings' : 'setPlayoffSeeds'](list);
  return {settings: next, message: supported
    ? 'As seis posições oficiais foram publicadas. Os quatro primeiros estão classificados aos playoffs.'
    : 'Quatro classificados publicados. 5º e 6º não foram salvos neste servidor.'};
}
