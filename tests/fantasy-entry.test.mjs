import test from 'node:test';import assert from 'node:assert/strict';
import{readFileSync,readdirSync,mkdtempSync,mkdirSync,writeFileSync,rmSync}from'node:fs';
import{tmpdir}from'node:os';import{join}from'node:path';import{pathToFileURL}from'node:url';
import{prepareFantasyEntry}from'../scripts/prepare-fantasy-entry.mjs';
const root=new URL('../',import.meta.url);
test('canonical HTML loads one content-addressed controller with the exact source and unchanged relative imports',()=>{
 const path=prepareFantasyEntry({check:true}),source=readFileSync(new URL('modules/fantasy.js',root),'utf8'),html=readFileSync(new URL('fantasy/index.html',root),'utf8');
 assert.equal(readFileSync(new URL(path,root),'utf8'),source);
 assert.equal((html.match(/src="\/modules\/(?:fantasy-assets\/[a-f0-9]{16}\/modules\/)?fantasy(?:\.js|-entry-[a-f0-9]{16}\.js)"/g)||[]).length,1);
 const roots=[...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(roots.length,4);assert.equal(new Set(roots.map(p=>p.split('/').slice(0,4).join('/'))).size,1);
 assert.ok(!html.includes('src="/modules/fantasy.js"'));assert.ok(!source.includes('location.reload'));
 for(const dir of ['modules','services'])for(const file of readdirSync(new URL(dir+'/',root))){
  if(!/\.(?:mjs|js)$/.test(file)||file==='fantasy.js'||file.startsWith('fantasy-entry-'))continue;
  const body=readFileSync(new URL(dir+'/'+file,root),'utf8');
  for(const match of body.matchAll(/(?:from\s*|import\s*(?:\(\s*)?)['"]([^'"]+)['"]/g)){
   const resolved=new URL(match[1],new URL(dir+'/'+file,root));
   assert.ok(!/\/modules\/fantasy(?:\.js|-entry-)/.test(resolved.pathname),dir+'/'+file+' must not load a second controller');
  }
 }
});
test('all Fantasy aliases serve the same canonical HTML; no global cache or build rewrite is introduced',()=>{
 const config=JSON.parse(readFileSync(new URL('vercel.json',root)));
 const routes=config.rewrites.filter(r=>r.source.startsWith('/fantasy'));
 assert.deepEqual(routes.map(r=>r.destination),['/fantasy/index','/fantasy/index']);
 assert.ok(!config.headers?.some(r=>r.source.includes('fantasy')));
});
test('source changes require a new URL; prior asset remains usable and repeated generation is idempotent',()=>{
 const dir=mkdtempSync(join(tmpdir(),'pastola-entry-'));const fixture=pathToFileURL(dir+'/');
 try{
  mkdirSync(join(dir,'modules'));mkdirSync(join(dir,'fantasy'));
  writeFileSync(join(dir,'modules/fantasy.js'),'export const version=1;');
  writeFileSync(join(dir,'fantasy/index.html'),'<script type="module" src="/modules/fantasy.js"></script>');
  const first=prepareFantasyEntry({root:fixture});assert.equal(prepareFantasyEntry({root:fixture}),first);
  writeFileSync(join(dir,'modules/fantasy.js'),'export const version=2;');
  assert.throws(()=>prepareFantasyEntry({root:fixture,check:true}),/out of date/);
  const second=prepareFantasyEntry({root:fixture});assert.notEqual(first,second);
  assert.equal(readFileSync(join(dir,first),'utf8'),'export const version=1;');assert.equal(prepareFantasyEntry({root:fixture,check:true}),second);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
