// Offline reviewed import preparation only. Prints SQL; never connects to a database.
import {readFileSync} from 'node:fs';
import {buildRoundPreview} from '../modules/fantasy-round-preview.mjs';
export function prepareRankingPreview(snapshot,catalog,registry,revision=1) {
  buildRoundPreview(snapshot,catalog,registry);
  if(!Number.isInteger(revision)||revision<1)throw new Error('Invalid preview revision');
  const literal=JSON.stringify(snapshot).replaceAll("'","''");
  return `select fantasy_private.stage_partial_snapshot(1,${revision},'${literal}'::jsonb);\n`;
}
if(process.argv[1] && new URL(import.meta.url).pathname===process.argv[1]) {
 const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
 process.stdout.write(prepareRankingPreview(read('data/fantasy-round-preview-cj7-r1.json'),read('data/fantasy-cj7-v3.json').players,read('data/player-identities.json'),Number(process.argv[2]||1)));
}
