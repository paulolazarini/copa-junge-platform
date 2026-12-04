import {createSupportTicketHandler} from './handler.mjs';

if (globalThis.Deno) Deno.serve(createSupportTicketHandler());
