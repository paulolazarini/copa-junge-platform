// Fonte única da "Classificação geral de jogadores" (Home) e da tabela de /stats?season=COPA_JUNGE_7.
// Ambas as telas DEVEM usar estas funções para que os números sejam idênticos.
import {statsRows} from '../../../services/cj7-stats.mjs';
import {DEFAULT_SORT} from './present.mjs';

export const CJ7_STATS_URLS = {stats:'/data/cj7-stats.json'};
export const DEFAULT_RANKING_FILTERS = Object.freeze({query:'', team:'', round:'', map:'', sort:DEFAULT_SORT, played:false, direction:'desc'});

/** Mesma computação usada por /stats: statsRows com o Rating FACEIT oficial da CJ7. */
export function cj7RankingRows(dataset, filters = DEFAULT_RANKING_FILTERS) {
  const f = {...DEFAULT_RANKING_FILTERS, ...filters};
  return statsRows(dataset, f);
}

/** Carrega o mesmo JSON que /stats carrega. getJson(url) -> Promise<json>. */
export async function loadCj7Ranking(getJson) {
  return {dataset: await getJson(CJ7_STATS_URLS.stats)};
}
