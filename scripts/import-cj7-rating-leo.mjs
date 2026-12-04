import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {basename} from 'node:path';
import {buildLeoSnapshot} from '../services/cj7-rating-leo-import.mjs';
import {mergeLeo} from '../services/cj7-rating-leo.mjs';
const args=process.argv.slice(2),flags={};
for(let i=0;i<args.length;i+=2){if(!['--kast','--logical','--kast-rounds','--input-rounds','--output','--existing','--reference'].includes(args[i])||!args[i+1]||Object.hasOwn(flags,args[i]))throw new Error('Invalid or duplicate import argument');flags[args[i]]=args[i+1];}
for(const k of ['--kast','--logical','--kast-rounds','--input-rounds','--output'])if(!flags[k])throw new Error('Missing import argument: '+k);
if(!/^cj7-rating-leo(?:[\w.-]*)\.json$/.test(basename(flags['--output'])))throw new Error('Output must be a dedicated cj7-rating-leo JSON snapshot');
const root=new URL('../',import.meta.url),load=async p=>{const bytes=await readFile(p);return {data:JSON.parse(bytes),sha256:createHash('sha256').update(bytes).digest('hex')};};
const [kast,logical,kastRounds,inputRounds,faceit,demos]=await Promise.all([load(flags['--kast']),load(flags['--logical']),load(flags['--kast-rounds']),load(flags['--input-rounds']),load(new URL('data/cj7-stats.json',root)),load(new URL('data/cj7-demo-stats.json',root))]);
const reference=flags['--reference']?await load(flags['--reference']):faceit;
// A rating-only correction must not invalidate an earlier audited physical K/D/A reference.
// Require the original file/hash explicitly and prove all identities, participation and K/D/A equal.
const physical=data=>({edition:data.edition,roster:data.roster.map(p=>({id:p.id,steamId64:p.steamId64,faceitIds:p.faceitIds,team:p.team})),matches:data.matches.map(m=>({matchId:m.matchId,round:m.round,teams:m.teams,maps:m.maps.map(map=>({index:map.index,name:map.name,score:map.score,rounds:map.rounds,players:map.players.map(p=>({playerId:p.playerId,kills:p.kills,deaths:p.deaths,assists:p.assists}))}))}))});
if(JSON.stringify(physical(reference.data))!==JSON.stringify(physical(faceit.data)))throw new Error('Physical input reference changed');
if(logical.data.provenance?.faceitSnapshotSha256!==reference.sha256||logical.data.provenance?.priorStatsCandidateSha256!==demos.sha256||kast.data.provenance?.validatedDemoCandidateSha256!==demos.sha256)throw new Error('Protected input snapshot mismatch');
let output=buildLeoSnapshot({kast:kast.data,logical:logical.data,kastRounds:kastRounds.data,inputRounds:inputRounds.data,sourceHashes:{kast:kast.sha256,logical:logical.sha256,kastRounds:kastRounds.sha256,inputRounds:inputRounds.sha256}},faceit.data,demos.data);
if(flags['--existing'])output=mergeLeo((await load(flags['--existing'])).data,output,faceit.data,demos.data);
await writeFile(flags['--output'],JSON.stringify(output,null,2)+'\n',{flag:'w'});
console.log(JSON.stringify({maps:output.maps.length,playerMaps:output.maps.reduce((n,m)=>n+m.players.length,0)}));
