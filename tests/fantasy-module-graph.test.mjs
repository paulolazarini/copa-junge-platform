import test from 'node:test';import assert from 'node:assert/strict';
import{mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';import{pathToFileURL}from'node:url';
import{prepareFantasyEntry}from'../scripts/prepare-fantasy-entry.mjs';
test('a complete module snapshot isolates new named exports from a preloaded legacy service and retains old HTML',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'pastola-graph-')),root=pathToFileURL(dir+'/'),put=(p,s)=>writeFileSync(join(dir,p),s);
 try{
  for(const p of ['modules','services','fantasy'])mkdirSync(join(dir,p));
  const oldService='export const token={}; export const loadStats=()=>1;';
  put('services/public.mjs',oldService);put('modules/fantasy.js',"import {loadStats,token} from '../services/public.mjs';export {token};export const result=loadStats();");
  put('modules/players.mjs',"export {token} from '../services/public.mjs';");
  put('fantasy/index.html','<script type="module" src="/modules/players.mjs"></script><script type="module" src="/modules/fantasy.js"></script>');
  const first=prepareFantasyEntry({root}),oldHtml=readFileSync(join(dir,'fantasy/index.html'),'utf8'),oldBytes=readFileSync(join(dir,first),'utf8');
  await import(pathToFileURL(join(dir,'services/public.mjs')).href); // Already in this session's module map.
  put('modules/fantasy.js',"import {loadFantasyPublicRanking,token} from '../services/public.mjs';export {token};export const result=loadFantasyPublicRanking();");
  put('modules/players.mjs',"import {loadFantasyAthleteProjection,token} from '../services/public.mjs';export {token};export const result=loadFantasyAthleteProjection();");
  await assert.rejects(import(pathToFileURL(join(dir,'modules/fantasy.js')).href),/does not provide an export named 'loadFantasyPublicRanking'/);
  await assert.rejects(import(pathToFileURL(join(dir,'modules/players.mjs')).href),/does not provide an export named 'loadFantasyAthleteProjection'/);
  // A new immutable graph gets the matching provider; no reload or draft mutation is needed.
  put('services/public.mjs',oldService+' export const loadFantasyPublicRanking=()=>2;export const loadFantasyAthleteProjection=()=>3;');
  assert.throws(()=>prepareFantasyEntry({root,check:true}),/out of date/);
  const second=prepareFantasyEntry({root}),html=readFileSync(join(dir,'fantasy/index.html'),'utf8');assert.notEqual(first,second);
  const controller=await import(new URL(second,root)),playerPath=[...html.matchAll(/src="\/([^"]+)"/g)].map(m=>m[1]).find(p=>p.endsWith('/players.mjs')),players=await import(new URL(playerPath,root));
  assert.equal(controller.result,2);assert.equal(players.result,3);assert.equal(controller.token,players.token);
  assert.equal((await import(new URL(first,root))).result,1);assert.equal(readFileSync(join(dir,first),'utf8'),oldBytes);
  assert.ok(oldHtml.includes(first));assert.equal(prepareFantasyEntry({root,check:true}),second);
  put('modules/fantasy.js',"import '/services/public.mjs';");assert.throws(()=>prepareFantasyEntry({root}),/Absolute module import escapes/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
