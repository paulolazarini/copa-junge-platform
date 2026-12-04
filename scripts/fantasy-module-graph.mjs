import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isBuiltin} from 'node:module';
import {spawnSync} from 'node:child_process';
const hash=value=>createHash('sha256').update(value).digest('hex');
const parsed=new Map();
function dependencies(source,path){
  const key=hash(source);if(parsed.has(key))return parsed.get(key);
  // Use Node's JS parser: HTML/template strings can contain the word "import".
  // Parsing only; none of the frontend module code is evaluated.
  const result=spawnSync(process.execPath,['--no-warnings','--experimental-vm-modules','--input-type=module','-e',"import vm from 'node:vm';let input='';for await(const part of process.stdin)input+=part;const d=JSON.parse(input);process.stdout.write(JSON.stringify(new vm.SourceTextModule(d.source,{identifier:d.path}).dependencySpecifiers));"],{input:JSON.stringify({source,path}),encoding:'utf8'});
  if(result.status!==0)throw Error('Cannot parse module '+path+': '+result.stderr);
  if(/\bimport\s*\(\s*(?![\s'"])/.test(source))throw Error('Non-literal module import: '+path);
  const dynamic=[...source.matchAll(/\bimport\s*\(\s*(['"])([^'"]+)\1\s*(?:,|\))/g)].map(m=>m[2]);
  const specs=[...new Set([...JSON.parse(result.stdout),...dynamic])];parsed.set(key,specs);return specs;
}
const snapshotPrefix=/^\/modules\/fantasy-assets\/[a-f0-9]{16}\//;
const normalize=path=>path.replace(snapshotPrefix,'/').replace(/^\/modules\/fantasy-entry-[a-f0-9]{16}\.js$/,'/modules/fantasy.js');
const scriptPattern=/<script\b(?=[^>]*\btype="module")[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g;
export function prepareFantasyModuleGraph({root,html,check=false}) {
  const roots=[...html.matchAll(scriptPattern)].map(m=>normalize(m[1]));
  if(roots.filter(p=>p==='/modules/fantasy.js').length!==1)throw Error('Fantasy must have exactly one controller entrypoint.');
  if(roots.some(p=>!/^\/(modules|services)\/[\w/.-]+\.(mjs|js)$/.test(p)))throw Error('Unsupported Fantasy module root.');
  const graph=new Map();
  function visit(path){
    if(graph.has(path))return;
    const url=new URL(path.slice(1),root),source=readFileSync(url,'utf8');graph.set(path,source);
    // All current imports are literal relative paths, including header's lazy API import.
    // Fail closed if future code adds a dependency this snapshotter cannot preserve.
    for(const spec of dependencies(source,path)){
      if(spec.startsWith('/'))throw Error('Absolute module import escapes the snapshot: '+spec);
      // Shared history has a Node-only fallback. Platform builtins are not web assets.
      if(isBuiltin(spec))continue;
      if(!spec.startsWith('.'))throw Error('Unsupported module dependency: '+spec);
      const dependency=new URL(spec,'https://snapshot.invalid'+path);
      if(dependency.search||dependency.hash||!/^\/(modules|services)\/[\w/.-]+\.(mjs|js)$/.test(dependency.pathname))throw Error('Unsupported module dependency: '+spec);
      if(new URL(spec,'https://snapshot.invalid/__snapshot__'+path).pathname!=='/__snapshot__'+dependency.pathname)throw Error('Module import escapes the mirrored tree: '+spec);
      visit(dependency.pathname);
    }
  }
  roots.forEach(visit);
  const entries=[...graph].sort(([a],[b])=>a<b?-1:a>b?1:0);
  const digest=hash(JSON.stringify(entries)).slice(0,16),prefix=`modules/fantasy-assets/${digest}/`;
  const controllerHash=hash(graph.get('/modules/fantasy.js')).slice(0,16);
  const destination=path=>prefix+(path==='/modules/fantasy.js'?`modules/fantasy-entry-${controllerHash}.js`:path.slice(1));
  // Relative paths stay byte-identical inside the mirrored tree. Shared dependencies
  // have exactly one URL, so header/modal/auth do not gain duplicate module instances.
  for(const [path,source] of entries){
    const target=new URL(prefix+path.slice(1),root),alias=path==='/modules/fantasy.js'?new URL(destination(path),root):null;
    for(const file of [target,...alias?[alias]:[]]){
      if(check){if(!existsSync(file)||readFileSync(file,'utf8')!==source)throw Error('Fantasy module snapshot out of date. Run node scripts/prepare-fantasy-entry.mjs.');}
      else{if(existsSync(file)&&readFileSync(file,'utf8')!==source)throw Error('Existing module snapshot changed.');mkdirSync(dirname(fileURLToPath(file)),{recursive:true});writeFileSync(file,source);}
    }
  }
  const next=html.replace(scriptPattern,(tag,src)=>tag.replace(src,'/'+destination(normalize(src))));
  if(check&&next!==html)throw Error('Fantasy module snapshot HTML out of date. Run node scripts/prepare-fantasy-entry.mjs.');
  return {html:next,path:destination('/modules/fantasy.js'),digest,roots,files:entries.map(([path])=>path)};
}
