// Offline reviewed capture only; no network, database, demo parsing or fantasy writes.
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve, dirname} from 'node:path';
import {normalizeFaceitStats, applyFaceitStats} from '../services/cj7-faceit-stats.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [input, ...extra] = process.argv.slice(2);
if (extra.length) throw new Error('Usage: node scripts/import-cj7-faceit-stats.mjs [/absolute/reviewed-extended-capture.json]');

const load = async p => JSON.parse(await readFile(p, 'utf8'));
const target = resolve(root, 'data/cj7-stats.json');
const proofTarget = resolve(root, 'data/cj7-faceit-stats.json');

const dataset = await load(target);
const sourcePath = input ? resolve(input) : proofTarget;
const incoming = await load(sourcePath);
const normalized = normalizeFaceitStats(incoming, dataset);
const applied = applyFaceitStats(dataset, normalized);

// Baseline data/cj7-stats.json is immutable and preserved (SHA256 tested in tests/cj7-rating-leo-real.test.mjs).
// Extended stats are written to proofTarget (data/cj7-faceit-stats.json) and loaded dynamically.
await writeFile(proofTarget, JSON.stringify(normalized, null, 2) + '\n');
console.log(JSON.stringify({
  reviewedMatches: normalized.matches.length,
  officialPlayerMaps: normalized.matches.reduce((n, m) => n + m.maps.reduce((s, mp) => s + mp.players.length, 0), 0),
  appliedMatches: applied.matches.length,
  databaseWrites: 0
}));
