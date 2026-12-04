import {validateOfficialGroupStandings} from '../modules/pickem-official-standings.mjs';
import {readSession as readPickemSession, sessionFetch} from './auth-session.js';
export {readPickemSession};

const PENDING_GROUP_TIE_ORDER_PREFIX = 'cj7_pickem_pending_group_tie_order:';
const LEGACY_GROUP_SAVE_ERROR = 'Save only the group stage';

function pendingGroupTieOrderKey(userId) {
  return `${PENDING_GROUP_TIE_ORDER_PREFIX}${encodeURIComponent(String(userId || ''))}`;
}

function safePendingTieOrder(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0,6).flatMap(item => {
    if (!Number.isInteger(item?.points) || !Array.isArray(item.teams) || item.teams.length < 2 || item.teams.length > 6) return [];
    const teams = item.teams.filter(id => typeof id === 'string').slice(0,6);
    return teams.length === item.teams.length ? [{points:item.points,teams}] : [];
  });
}

function browserStorage(storage) {
  try { return storage ?? globalThis.localStorage ?? null; } catch { return null; }
}

export function readPendingGroupTieOrder(userId, storage) {
  if (!userId) return [];
  try {
    const raw = browserStorage(storage)?.getItem(pendingGroupTieOrderKey(userId));
    if (!raw) return [];
    return safePendingTieOrder(JSON.parse(raw)?.groupTieOrder);
  } catch { return []; }
}

export function persistPendingGroupTieOrder(userId, groupTieOrder, storage) {
  if (!userId) return false;
  const store = browserStorage(storage);
  if (!store) return false;
  try {
    const safeOrder = safePendingTieOrder(groupTieOrder);
    const key = pendingGroupTieOrderKey(userId);
    if (!safeOrder.length) store.removeItem(key);
    else store.setItem(key,JSON.stringify({groupTieOrder:safeOrder}));
    return true;
  } catch { return false; }
}

export function clearPendingGroupTieOrder(userId, storage) {
  if (!userId) return false;
  const store = browserStorage(storage);
  if (!store) return false;
  try { store.removeItem(pendingGroupTieOrderKey(userId)); return true; } catch { return false; }
}

export function validatePickemConfig(config, origin) {
  if (!config?.url || !config?.publishableKey) throw new Error('Pick’em indisponível: ambiente não configurado.');
  const url = new URL(config.url);
  const local = host => ['localhost','127.0.0.1','[::1]'].includes(host);
  if (local(new URL(origin).hostname) && !local(url.hostname) && config.allowRemote !== true) {
    throw new Error('A validação local não pode acessar o Supabase remoto.');
  }
  if (url.protocol !== 'https:' && !(local(url.hostname) && url.protocol === 'http:')) throw new Error('Configuração Supabase inválida.');
  let role;
  try { role = JSON.parse(atob(config.publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role; } catch {}
  if (config.publishableKey.startsWith('sb_secret_') || role === 'service_role') throw new Error('Use somente chave pública.');
  return {url:url.origin,publishableKey:config.publishableKey};
}

export function createPickemClient(config, options = {}) {
  const origin = options.origin || globalThis.location.origin;
  const safe = validatePickemConfig(config, origin);
  const request = options.fetch || globalThis.fetch.bind(globalThis);
  const session = options.session || readPickemSession;

  async function send(path, {method = 'GET', body, headers = {}, withResponse = false} = {}) {
    const token = session()?.access_token || safe.publishableKey;
    let response;
    try {
      response = await sessionFetch(`${safe.url}${path}`, {
        method, cache:'no-store',
        headers:{apikey:safe.publishableKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json',...headers},
        ...(body === undefined ? {} : {body:JSON.stringify(body)}),
      }, request);
    } catch (cause) {
      throw new Error('Pick’em indisponível no momento. Tente novamente.', {cause:{name:['AbortError','TimeoutError','TypeError'].includes(cause?.name) ? cause.name : 'NetworkError'}});
    }
    const data = response.status === 204 ? null : await response.json();
    if (!response.ok) {
      const error = new Error(data?.message || data?.error_description || 'Não foi possível carregar os palpites.');
      error.code = data?.code;
      error.status = response.status;
      throw error;
    }
    return withResponse ? {data,headers:response.headers} : data;
  }

  return {
    async loadSettings() {
      try {
        const rows = await send('/rest/v1/cj7_pickem_settings?select=id,playoff_seeds,playoff_pick_deadline,group_standings&id=eq.true');
        return rows?.[0] ? {...rows[0],group_standings_supported:true} : null;
      } catch (error) {
        if (error.code !== '42703') throw error;
        const rows = await send('/rest/v1/cj7_pickem_settings?select=id,playoff_seeds,playoff_pick_deadline&id=eq.true');
        return rows?.[0] ? {...rows[0],group_standings:null,group_standings_supported:false} : null;
      }
    },
    loadMine() {
      const id = session()?.user?.id;
      if (!id) return Promise.resolve(null);
      return send('/rest/v1/cj7_pickem_entries?select=username,picks,updated_at').then(rows => rows?.[0] || null);
    },
    loadPublic() {
      return send('/rest/v1/cj7_pickem_public_entries?select=username,picks,updated_at');
    },
    async loadPublicGroupVotes({pageSize = 500} = {}) {
      if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000) throw new Error('Tamanho de página de votos inválido.');
      const allRows = [];
      let total = null;
      let offset = 0;
      while (total === null || offset < total) {
        const query = new URLSearchParams({select:'picks'});
        const result = await send(`/rest/v1/cj7_pickem_public_entries?${query}`,{
          headers:{Prefer:'count=exact','Range-Unit':'items',Range:`${offset}-${offset+pageSize-1}`},
          withResponse:true,
        });
        if (!Array.isArray(result.data)) throw new Error('A lista pública de Pick’ems está incompleta.');
        const contentRange = result.headers?.get?.('Content-Range') || '';
        const emptyMatch = contentRange.match(/^\*\/(0)$/);
        const rangeMatch = contentRange.match(/^(\d+)-(\d+)\/(\d+|\*)$/);
        if (offset === 0 && emptyMatch) {
          if (result.data.length) throw new Error('A lista pública de Pick’ems está incompleta.');
          return [];
        }
        if (!rangeMatch || rangeMatch[3] === '*') throw new Error('Não foi possível confirmar a quantidade total de Pick’ems.');
        const pageStart = Number(rangeMatch[1]);
        const pageEnd = Number(rangeMatch[2]);
        const pageTotal = Number(rangeMatch[3]);
        if (!Number.isSafeInteger(pageTotal) || pageStart !== offset || pageEnd < pageStart || pageEnd >= pageTotal
          || pageEnd - pageStart + 1 !== result.data.length || result.data.length === 0 || result.data.length > pageSize
          || (total !== null && pageTotal !== total)) {
          throw new Error('A lista pública de Pick’ems está incompleta.');
        }
        total = pageTotal;
        allRows.push(...result.data);
        offset = pageEnd + 1;
      }
      if (total === null || allRows.length !== total) throw new Error('A lista pública de Pick’ems está incompleta.');
      return allRows;
    },
    async save(stage, picks) {
      if (!session()?.access_token) throw new Error('Entre na sua conta para salvar o Pick’em.');
      const hasGroupTieOrder = stage === 'group' && Array.isArray(picks?.groupTieOrder) && picks.groupTieOrder.length > 0;
      const payload = stage === 'group'
        ? {group:picks.group,...(hasGroupTieOrder ? {groupTieOrder:picks.groupTieOrder} : {})}
        : picks;
      try {
        const entry = await send('/rest/v1/rpc/cj7_pickem_save_stage',{method:'POST',body:{p_stage:stage,p_picks:payload}});
        return {entry,groupTieOrderSaved:true};
      } catch (error) {
        if (!hasGroupTieOrder || error.code !== 'P0001' || error.message !== LEGACY_GROUP_SAVE_ERROR) throw error;
        let entry;
        try {
          entry = await send('/rest/v1/rpc/cj7_pickem_save_stage',{
            method:'POST',body:{p_stage:'group',p_picks:{group:picks.group}},
          });
        } catch (fallbackError) {
          fallbackError.groupTieOrderCompatibilityFallback = true;
          throw fallbackError;
        }
        return {entry,groupTieOrderSaved:false};
      }
    },
    setGroupStandings(standings) {
      if (!session()?.access_token) return Promise.reject(new Error('Entre na sua conta para publicar a classificação.'));
      if (!validateOfficialGroupStandings(standings)) return Promise.reject(new Error('Informe os seis times CJ7, sem repetição, do primeiro ao sexto lugar.'));
      return send('/rest/v1/rpc/cj7_pickem_publish_standings',{method:'POST',body:{p_standings:standings}})
        .then(settings => ({...settings,group_standings_supported:true}));
    },
    setPlayoffSeeds(seeds) {
      if (!session()?.access_token) return Promise.reject(new Error('Entre na sua conta para publicar os classificados.'));
      return send('/rest/v1/rpc/cj7_pickem_publish_seeds',{method:'POST',body:{p_seeds:seeds}});
    },
  };
}
