import { handleHeroes } from '../_shared/billing/heroes_handlers.ts';
import { heroesDepsFromEnv } from '../_shared/billing/heroes_live.ts';
import { packLinker, supabasePrivateStorage } from '../_shared/billing/heroes_pack.ts';
import { errorResponse } from '../_shared/http.ts';

// D108, H6: wiring only (_shared/billing/heroes_handlers.ts, heroes_pack.ts).
const env = (name: string) => Deno.env.get(name);
const base = heroesDepsFromEnv(env);
const url = env('SUPABASE_URL');
const key = env('SUPABASE_SERVICE_ROLE_KEY');
const deps =
  base && url && key
    ? { ...base, packLink: packLinker(supabasePrivateStorage(url, key), base.now) }
    : null;
Deno.serve((req) =>
  deps ? handleHeroes(req, deps, 'pack') : errorResponse(500, 'not_configured', 'Try again later.'),
);
