const CLOSED = new Set(['FECHADA','EM_APURACAO','FINALIZADA']);
const timestamp = value => typeof value==='string' ? Date.parse(value) : NaN;
const numeric = value => typeof value==='number' && Number.isFinite(value) ? value : null;
export const normalizeSearch = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');

export function latestClosedRound(data) {
  const now=timestamp(data?.server_now), ceiling=data?.current_round?.number;
  if (!Number.isFinite(now) || !Number.isInteger(ceiling) || !Array.isArray(data?.rounds)) return null;
  return data.rounds.filter(r => Number.isInteger(r.number) && r.number<=ceiling && CLOSED.has(r.status)
    && Number.isInteger(r.lock_version) && r.lock_version>0 && Number.isFinite(timestamp(r.locked_at))
    && timestamp(r.locked_at)<=now && Number.isFinite(timestamp(r.deadline))
    && timestamp(r.deadline)<=timestamp(r.locked_at))
    .sort((a,b)=>timestamp(b.locked_at)-timestamp(a.locked_at)||b.number-a.number)[0] ?? null;
}

export function buildPlayerRows(data, partial = null, selectedRound = data?.current_round?.number, athleteProjection = null) {
  if (data?.schema_version!==1 || data.season!=='CJ7' || !Number.isInteger(data.current_round?.number)
    || !Array.isArray(data.players) || !Array.isArray(data.rounds) || !Array.isArray(data.history)) throw new Error('Dados públicos inválidos.');
  const current=data.current_round.number;
  const rounds=data.rounds.filter(r=>r.number<=current).sort((a,b)=>a.number-b.number);
  if (!rounds.some(r=>r.number===selectedRound)) throw new Error('Rodada indisponível.');
  const keys=new Set();
  return data.players.map(player=>{
    if (!player.player_key || keys.has(player.player_key)) throw new Error('Identidade duplicada.');
    keys.add(player.player_key);
    const history=rounds.map(round=>{
      const matches=data.history.filter(h=>h.player_key===player.player_key && h.round_number===round.number);
      if (matches.length>1) throw new Error('Histórico duplicado.');
      const h=matches[0];
      const official=round.status==='FINALIZADA' && h?.status==='FINALIZADA' && h.version===round.version;
      const projected=athleteProjection?.season==='CJ7' && athleteProjection.round_number===round.number && athleteProjection.partial && round.status!=='FINALIZADA'
        ? athleteProjection.rows?.find(p=>p.player_key===player.player_key) : null;
      const preview=partial?.edition==='COPA_JUNGE_7' && partial.round===round.number && round.status!=='FINALIZADA'
        ? partial.rows.find(r=>r.playerKey===player.player_key) : null;
      return {round:round.number,price:official ? numeric(h.price_after) : numeric(h?.price_before),
        variation:official ? numeric(h.variation) : null,
        rating:official ? numeric(h.rating) : projected ? numeric(projected.round_rating) : numeric(preview?.rating),
        basePrice:numeric(projected?.base_price),projectedPrice:numeric(projected?.projected_price),estimatedVariation:numeric(projected?.estimated_variation),
        maintenanceRating:numeric(projected?.maintenance_rating),projectionCollectedAt:projected?athleteProjection.partial.collected_at:null,
        state:official ? 'official' : round.status==='FINALIZADA' ? 'official-missing' : (projected||preview) ? (projected?.status??preview?.status)==='confirmed-absent' ? 'confirmed-absent' : (projected?.status??preview?.status)==='awaiting-game' ? 'awaiting-game' : (projected?.status??preview?.status)==='awaiting-rating' ? 'awaiting-rating' : 'partial' : 'pending',
        reason:preview?.reason ?? '',maps:projected && numeric(projected.round_rating)!==numeric(preview?.rating)?[]:preview?.maps ?? []};
    });
    const entry=history.find(h=>h.round===selectedRound);
    return {playerKey:player.player_key,nickname:player.nickname,team:player.real_team,pot:player.pot,
      ...entry,price:selectedRound===current ? numeric(player.current_price) : entry.price,history};
  });
}
export function filterPlayerRows(rows,{search='',team='',sort='-price'}={}) {
  const query=normalizeSearch(search), direction=sort.startsWith('-')?-1:1,key=sort.replace(/^-/,'');
  const allowed=new Set(['price','rating','variation','estimatedVariation','nickname']);
  const field=allowed.has(key)?key:'nickname';
  return rows.filter(r=>(!team||r.team===team)&&normalizeSearch(r.nickname).includes(query)).sort((a,b)=>{
    if (field==='nickname') return direction*a.nickname.localeCompare(b.nickname,'pt-BR');
    if (a[field]===null || b[field]===null) return a[field]===b[field] ? a.nickname.localeCompare(b.nickname,'pt-BR') : a[field]===null ? 1 : -1;
    return direction*(a[field]-b[field])||a.nickname.localeCompare(b.nickname,'pt-BR');
  });
}
