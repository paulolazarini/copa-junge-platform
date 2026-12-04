// Local deterministic asset generation only. No network, build toolchain or deployment.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {prepareFantasyModuleGraph} from './fantasy-module-graph.mjs';
export function prepareFantasyEntry({root=new URL('../',import.meta.url),check=false}={}) {
  const source=readFileSync(new URL('modules/fantasy.js',root));
  const digest=createHash('sha256').update(source).digest('hex').slice(0,16);
  const path=`modules/fantasy-entry-${digest}.js`,target=new URL(path,root);
  const htmlPath=new URL('fantasy/index.html',root),html=readFileSync(htmlPath,'utf8');
  const graph=prepareFantasyModuleGraph({root,html,check}),next=graph.html;
  if(check){
    if(html!==next||!existsSync(target)||!readFileSync(target).equals(source))throw new Error('Fantasy entrypoint out of date. Run node scripts/prepare-fantasy-entry.mjs.');
  }else{
    // Retain older generated assets: a previously cached HTML must keep its matching URL.
    if(existsSync(target)&&!readFileSync(target).equals(source))throw new Error('Existing hashed asset does not match source.');
    writeFileSync(target,source);if(next!==html)writeFileSync(htmlPath,next);
  }
  return graph.path;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(prepareFantasyEntry({check:process.argv.includes('--check')}));
