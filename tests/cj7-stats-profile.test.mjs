import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {statsPlayerHref} from '../modules/cj7-stats-profile.mjs';
const roster=JSON.parse(readFileSync(new URL('../data/cj7-stats.json',import.meta.url))).roster;

test('all 30 names link to the existing directory by confirmed Steam identity and CJ7 context',()=>{
 const links=roster.map(player=>new URL(statsPlayerHref(player),'https://www.copajunge.games'));
 assert.equal(new Set(links.map(url=>url.searchParams.get('id'))).size,30);
 links.forEach((url,i)=>{assert.equal(url.pathname,'/player');assert.equal(url.searchParams.get('id'),roster[i].steamId64);assert.equal(url.searchParams.get('edition'),'cj7');assert.equal(url.searchParams.get('season'),'COPA_JUNGE_7');});
 const roger=roster.find(player=>player.id==='76561198119199965');
 assert.equal(statsPlayerHref({...roger,nickname:'rogeriN-xddd'}),statsPlayerHref(roger));
 assert.throws(()=>statsPlayerHref({id:'nickname-or-unverified-id'}));
});
