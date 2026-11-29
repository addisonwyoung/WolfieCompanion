import { createReminderHandler } from './worker.ts';

Deno.serve(createReminderHandler(Deno.env.toObject()));
