import {applyOfficialRatings} from '../services/cj7-faceit-ratings.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {EDITION,normalizeMatch,upsertMatch} from '../services/cj7-stats.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));
const manifest=await json('data/cj7-stats-sources.json');
const identities=(await json('data/player-identities.json')).identities;
const history=(await json('data/copa-junge-history.json')).editions.cj7;
const photos=createRequire(import.meta.url)('../modules/cj7-player-photos.js').entries;
const roster=photos.map(p=>{
  const identity=identities.find(i=>i.steamId64===p.steamId64 && i.faceitIds.includes(p.faceitId));
  const membership=identity?.provenance?.steamId64?.sourceRecords?.find(s=>s.editionId==='cj7' && s.teamId && history.teams.find(t=>t.id===s.teamId)?.players[s.playerIndex]===p.nickname);
  if(!membership) throw new Error(`Unverified official identity ${p.playerKey}`);
  return {id:identity.id,steamId64:p.steamId64,faceitIds:identity.faceitIds,nickname:p.nickname,aliases:[...new Set([...identity.historicalNames,...p.nameAliases])],team:p.realTeam,teamId:membership.teamId,photo:p.thumbnailSrc};
});
if(roster.length!==30 || new Set(roster.map(p=>p.id)).size!==30) throw new Error('Expected official roster30');
const target=resolve(root,'data/cj7-stats.json');
let dataset;
try {dataset=JSON.parse(await readFile(target,'utf8'));} catch(e) {if(e.code!=='ENOENT')throw e;dataset={schemaVersion:1,edition:EDITION,coverage:'partial',roster,matches:[]};}
dataset.roster=roster;
for(const argument of process.argv.slice(2)) {
  const split=argument.indexOf('=');
  if(split<0) throw new Error('Usage: node scripts/import-cj7-stats.mjs matchId=/absolute/response.json');
  const id=argument.slice(0,split), path=argument.slice(split+1);
  const spec=manifest.matches.find(m=>m.matchId===id);
  if(!spec)throw new Error('Match must be reviewed in data/cj7-stats-sources.json');
  const raw=await readFile(path,'utf8');
  const responseHash=createHash('sha256').update(raw).digest('hex');
  const old=dataset.matches.find(m=>m.matchId===id);
  const match={...normalizeMatch(JSON.parse(raw),{...spec,edition:manifest.edition},roster),responseHash,collectedAt:old?.responseHash===responseHash ? old.collectedAt : new Date().toISOString()};
  dataset=upsertMatch(dataset,match);
}
if(!process.argv.slice(2).length)throw new Error('Supply reviewed response files');
let official;
try{official=await json('data/cj7-faceit-ratings.json');}catch(error){if(error.code!=='ENOENT')throw error;}
if(official)dataset=applyOfficialRatings(dataset,official);
dataset.updatedAt=dataset.matches.map(m=>m.collectedAt).sort().at(-1);
await writeFile(target,JSON.stringify(dataset,null,2)+'\n');
console.log(`${dataset.roster.length} official players; ${dataset.matches.length} rooms; ${dataset.matches.reduce((n,m)=>n+m.maps.length,0)} maps. No database writes.`);
