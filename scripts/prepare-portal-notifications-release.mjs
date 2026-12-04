// Pure local renderer. Prints reviewable SQL; never connects to a database.
import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const sources=['migrate-apostuca-notifications.sql','migrate-portal-notifications.sql'];
export function preparePortalNotificationsSQL(){
 const bodies=sources.map(name=>`-- Source: supabase/${name}\n`+readFileSync(new URL('../supabase/'+name,import.meta.url),'utf8').replace(/^begin;\s*$/m,'').replace(/^commit;\s*$/m,''));
 return '-- Review-only atomic release AFTER V4. No backfill, production flags or provider configuration.\n-- Requires both notification migrations to be absent; inspect before retrying an uncertain outcome.\nbegin;\n'+bodies.join('\n')+'\ncommit;\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.stdout.write(preparePortalNotificationsSQL());
