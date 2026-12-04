import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CJ7_TEAMS} from '../modules/pickem-core.mjs';
const css=readFileSync(new URL('../styles/cj7-team-theme.css',import.meta.url),'utf8');
const rgb=hex=>hex.match(/\w\w/g).map(v=>parseInt(v,16));
const luminance=hex=>rgb(hex).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
test('one theme per stable official CJ7 team, with AA heading colors on canvas and surface',()=>{
 const colors=[...css.matchAll(/\[data-cj7-team="([^"]+)"\] \{ --cj7-team-color:#([\da-f]{6}); --cj7-team-heading-color:#([\da-f]{6});/g)];
 assert.deepEqual(colors.map(m=>m[1]).sort(),CJ7_TEAMS.map(t=>t.id).sort());
 for(const [,id,,heading]of colors)for(const bg of ['0a0a0f','13131a'])assert.ok((luminance(heading)+.05)/(luminance(bg)+.05)>=4.5,`${id} heading against ${bg}`);
});
