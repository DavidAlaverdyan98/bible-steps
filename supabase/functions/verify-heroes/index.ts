import { handleHeroes } from '../_shared/billing/heroes_handlers.ts';
import { heroesDepsFromEnv } from '../_shared/billing/heroes_live.ts';
import { errorResponse } from '../_shared/http.ts';

// D108, H5: wiring only (_shared/billing/heroes_handlers.ts).
const deps = heroesDepsFromEnv((name) => Deno.env.get(name));
Deno.serve((req) =>
  deps ? handleHeroes(req, deps, 'verify') : errorResponse(500, 'not_configured', 'Try again later.'),
);
