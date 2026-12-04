import postgres from 'npm:postgres@3.4.7';
import {createPostgresStoreFactory} from '../../../server/apostuca-email/postgres.mjs';
import {createWebhookHttpHandler} from '../../../server/apostuca-email/runtime.mjs';
const getEnv=name=>Deno.env.get(name);
Deno.serve(createWebhookHttpHandler({getEnv,openStore:createPostgresStoreFactory({postgres,getEnv})}));
