// Offline reviewed capture only; no network, database, demo parsing or fantasy writes.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {normalizeOfficialRatings,mergeOfficialRatings,applyOfficialRatings} from '../services/cj7-faceit-ratings.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const [input,...extra]=process.argv.slice(2);
if(!input||extra.length)throw new Error('Usage: node scripts/import-cj7-faceit-ratings.mjs /absolute/reviewed-official-capture.json');
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const target=resolve(root,'data/cj7-stats.json'),proofTarget=resolve(root,'data/cj7-faceit-ratings.json');
const dataset=await load(target),incoming=normalizeOfficialRatings(await load(resolve(input)),dataset);
let previous;
try{previous=await load(proofTarget);}catch(error){if(error.code!=='ENOENT')throw error;}
const official=previous?mergeOfficialRatings(previous,incoming,dataset):incoming;
const corrected=applyOfficialRatings(dataset,official);
await writeFile(proofTarget,JSON.stringify(official,null,2)+'\n');
await writeFile(target,JSON.stringify(corrected,null,2)+'\n');
console.log(JSON.stringify({reviewedMatches:official.matches.length,officialPlayerMaps:official.matches.reduce((n,m)=>n+m.maps.reduce((s,m)=>s+m.players.length,0),0),databaseWrites:0}));
