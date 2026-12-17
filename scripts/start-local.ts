import { execSync, spawnSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';

import { ROOT } from './content-files';
import { buildLocalEnv, parseHostArg, pickLanIpv4 } from './local-dev';

// npm run start:local [-- --host <LAN-IP>]
// D81: starts Metro for the development build pointed at the local Docker Supabase stack over
// Wi-Fi, without modifying .env.local. Needs `npx supabase start` and `npx supabase functions serve`.

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function readLocalStatus(): unknown {
  try {
    const out = execSync('npx supabase status -o json', {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return JSON.parse(out);
  } catch {
    fail('Local Supabase is not running. Start Docker Desktop, then run: npx supabase start');
  }
}

const host = parseHostArg(process.argv.slice(2)) ?? pickLanIpv4(networkInterfaces());
if (!host) {
  fail(
    'Could not find a Wi-Fi/LAN IPv4 address. Pass it explicitly: npm run start:local -- --host <PC-IP>',
  );
}

const env = buildLocalEnv(readLocalStatus(), host, process.env);
if (!env) fail('Could not read API_URL and ANON_KEY from `npx supabase status -o json`.');

process.stdout.write(
  [
    '',
    `Pointing dev build at local Supabase: ${env.EXPO_PUBLIC_SUPABASE_URL}`,
    'Make sure in another terminal:',
    '  1. npx supabase functions serve',
    '  2. npm run catalog:publish -- --target local   (once after db:reset)',
    '  3. Windows Firewall allows inbound TCP 54321 on your Private Wi-Fi network',
    '',
  ].join('\n'),
);

const run = spawnSync('npx', ['expo', 'start', '--dev-client', '--clear'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, ...env },
});
process.exit(run.status ?? 1);
