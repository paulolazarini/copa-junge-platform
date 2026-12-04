// Packages a fixed source allowlist for a FUTURE reviewed MCP deployment. Never calls an API.
// No env files, secrets, CLI login, credential values or activation flags are read.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
if(!process.argv[2])throw Error('usage: node scripts/build-apostuca-email-edge.mjs <local-output-directory>');
const output=resolve(process.argv[2]);
const shared=['adapter','delivery','postgres','resend','runtime','storage','webhook','worker'].map(name=>`server/apostuca-email/${name}.mjs`);
const config=['supabase/functions/deno.json','supabase/functions/deno.lock'];
await mkdir(output,{recursive:true});
for(const name of ['apostuca-email-worker','apostuca-email-webhook']){
 const entrypoint=`supabase/functions/${name}/index.mjs`;
 const files=await Promise.all([entrypoint,...config,...shared].map(async name=>({name,content:await readFile(resolve(root,name),'utf8')})));
 const candidate={project_id:'ofutztjbepyurgcvhegn',name,entrypoint_path:entrypoint,verify_jwt:false,files};
 await writeFile(resolve(output,`${name}.deploy-candidate.json`),JSON.stringify(candidate,null,2)+'\n');
 console.log(`${name}: ${files.length} source files packaged locally; NOT DEPLOYED`);
}
