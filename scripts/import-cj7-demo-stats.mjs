import {readFile,writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {emptyDemoStats,normalizeDemoStats,demoMapKey} from '../services/cj7-demo-stats.mjs';
import {emptyEngineFlashes,normalizeEngineFlashes,mergeEngineFlashes} from '../services/cj7-demo-engine-flashes.mjs';

// This consumes normalized JSON from the extraction/validation front, never raw demos.
const {values} = parseArgs({options:{input:{type:'string'}, output:{type:'string'}, existing:{type:'string'}, 'engine-input':{type:'string'}, 'engine-output':{type:'string'}, 'engine-existing':{type:'string'}}});
if (!values.input || !values.output) throw new Error('Usage: node scripts/import-cj7-demo-stats.mjs --input validated.json --output candidate.json [--existing previous.json]');
const primaryPath = new URL('../data/cj7-stats.json', import.meta.url);
if (resolve(values.output) === resolve(primaryPath.pathname)) throw new Error('FACEIT dataset is read-only');
if (!!values['engine-input'] !== !!values['engine-output']) throw new Error('Engine input and output must be supplied together');
if (values['engine-existing'] && !values['engine-input']) throw new Error('Existing engine data requires engine input/output');
if (values['engine-output'] && [resolve(primaryPath.pathname),resolve(values.output)].includes(resolve(values['engine-output']))) throw new Error('Engine output must be separate from FACEIT and event data');
const json = async path => JSON.parse(await readFile(path,'utf8'));
const faceit = await json(primaryPath);
const incoming = normalizeDemoStats(await json(values.input), faceit);
const previous = values.existing ? normalizeDemoStats(await json(values.existing), faceit) : emptyDemoStats();
const incomingKeys = new Set(incoming.maps.map(demoMapKey));
const timestamps = [previous.updatedAt,incoming.updatedAt].filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b));
const candidate = normalizeDemoStats({...previous, updatedAt:timestamps.pop() || null,
  maps:[...previous.maps.filter(m=>!incomingKeys.has(demoMapKey(m))),...incoming.maps]}, faceit);
let engine;
if(values['engine-input']){
  const incomingEngine=normalizeEngineFlashes(await json(values['engine-input']),faceit,candidate);
  const previousEngine=values['engine-existing'] ? await json(values['engine-existing']) : emptyEngineFlashes();
  engine=mergeEngineFlashes(previousEngine,incomingEngine,faceit,candidate);
}
await writeFile(values.output, `${JSON.stringify(candidate,null,2)}\n`);
if(engine)await writeFile(values['engine-output'], `${JSON.stringify(engine,null,2)}\n`);
const conflicts = candidate.maps.reduce((sum,m)=>sum+m.players.reduce((n,p)=>n+p.conflicts.length,0),0);
console.log(JSON.stringify({source:'demo',maps:candidate.maps.length,playerMaps:candidate.maps.reduce((n,m)=>n+m.players.length,0),conflicts,
  ...(engine?{engineValues:engine.maps.flatMap(m=>m.players).filter(p=>p.engineEnemiesFlashed!=null).length}:{} )}));
