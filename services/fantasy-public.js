import {validateConfig} from './fantasy.js';

// Public key only. This client cannot access a session, a roster, or a market RPC.
export function createFantasyPublicClient(config, request = globalThis.fetch.bind(globalThis)) {
  return async () => {
    const response = await request(`${config.url}/rest/v1/rpc/fantasy_public_stats`, {
      method:'GET',cache:'no-store',credentials:'omit',
      headers:{apikey:config.publishableKey,Authorization:`Bearer ${config.publishableKey}`},
    });
    if (!response.ok) throw new Error('Histórico e agregados ainda indisponíveis.');
    const data = await response.json();
    if (data?.schema_version!==1 || data.season!=='CJ7') throw new Error('Fonte pública incompatível.');
    return data;
  };
}
export async function loadFantasyPublicStats(request = globalThis.fetch.bind(globalThis), context = globalThis.location) {
  const local=['localhost','127.0.0.1','[::1]'].includes(context.hostname);
  const response=await request(local?'/fantasy/config.local.json':'/fantasy/config.json',{method:'GET',cache:'no-store',credentials:'omit'});
  if (!response.ok) throw new Error('Fonte pública indisponível.');
  const config=validateConfig(await response.json(),context.origin);
  return createFantasyPublicClient(config,request)();
}

export function createFantasyRankingClient(config, request = globalThis.fetch.bind(globalThis)) {
  return async () => {
    const response=await request(`${config.url}/rest/v1/rpc/fantasy_public_ranking`,{
      method:'GET',cache:'no-store',credentials:'omit',headers:{apikey:config.publishableKey,Authorization:`Bearer ${config.publishableKey}`},
    });
    if(!response.ok)throw new Error('Ranking público indisponível.');
    const data=await response.json();
    if(data?.schema_version!==1 || data.season!=='CJ7')throw new Error('Ranking público incompatível.');
    return data;
  };
}
export async function loadFantasyPublicRanking(request = globalThis.fetch.bind(globalThis), context = globalThis.location) {
  const local=['localhost','127.0.0.1','[::1]'].includes(context.hostname);
  const response=await request(local?'/fantasy/config.local.json':'/fantasy/config.json',{method:'GET',cache:'no-store',credentials:'omit'});
  if(!response.ok)throw new Error('Fonte pública indisponível.');
  const config=validateConfig(await response.json(),context.origin);
  return createFantasyRankingClient(config,request)();
}

export function createFantasyAthleteProjectionClient(config, request = globalThis.fetch.bind(globalThis)) {
  return async () => {
    const response=await request(`${config.url}/rest/v1/rpc/fantasy_public_athlete_projection`,{
      method:'GET',cache:'no-store',credentials:'omit',headers:{apikey:config.publishableKey,Authorization:`Bearer ${config.publishableKey}`},
    });
    if(!response.ok)throw new Error('Projeção dos atletas indisponível.');
    const data=await response.json();
    if(data?.schema_version!==1 || data.season!=='CJ7')throw new Error('Projeção incompatível.');
    return data;
  };
}
export async function loadFantasyAthleteProjection(request = globalThis.fetch.bind(globalThis), context = globalThis.location) {
  const local=['localhost','127.0.0.1','[::1]'].includes(context.hostname);
  const response=await request(local?'/fantasy/config.local.json':'/fantasy/config.json',{method:'GET',cache:'no-store',credentials:'omit'});
  if(!response.ok)throw new Error('Fonte pública indisponível.');
  return createFantasyAthleteProjectionClient(validateConfig(await response.json(),context.origin),request)();
}

export function createFantasyLineupClient(config,request=globalThis.fetch.bind(globalThis)) {
  return async ({roundNumber,username})=>{
    if(!Number.isInteger(roundNumber)||roundNumber<1||roundNumber>7||typeof username!=='string'||!username||username.length>24)throw new Error('Participante inválido.');
    const params=new URLSearchParams({p_round:String(roundNumber),p_username:username});
    const response=await request(`${config.url}/rest/v1/rpc/fantasy_public_lineup?${params}`,{
      method:'GET',cache:'no-store',credentials:'omit',headers:{apikey:config.publishableKey,Authorization:`Bearer ${config.publishableKey}`},
    });
    if(!response.ok)throw new Error('Escalação pública indisponível.');
    return response.json();
  };
}
export async function loadFantasyPublicLineup(input,request=globalThis.fetch.bind(globalThis),context=globalThis.location) {
  const local=['localhost','127.0.0.1','[::1]'].includes(context.hostname);
  const response=await request(local?'/fantasy/config.local.json':'/fantasy/config.json',{method:'GET',cache:'no-store',credentials:'omit'});
  if(!response.ok)throw new Error('Fonte pública indisponível.');
  return createFantasyLineupClient(validateConfig(await response.json(),context.origin),request)(input);
}
