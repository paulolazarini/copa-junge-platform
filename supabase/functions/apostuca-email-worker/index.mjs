import postgres from 'npm:postgres@3.4.7';
import {createPostgresStoreFactory} from '../../../server/apostuca-email/postgres.mjs';
import {createWorkerHttpHandler} from '../../../server/apostuca-email/runtime.mjs';
const getEnv=name=>Deno.env.get(name);
Deno.serve(createWorkerHttpHandler({getEnv,openStore:createPostgresStoreFactory({postgres,getEnv})}));
