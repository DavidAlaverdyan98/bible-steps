import { execSync, spawnSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';

import { ROOT } from './content-files';
import { buildLocalEnv, parseHostArg, pickLanIpv4, portInUse } from './local-dev';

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

async function main(): Promise<never> {
  const host = parseHostArg(process.argv.slice(2)) ?? pickLanIpv4(networkInterfaces());
  if (!host) {
    fail(
      'Could not find a Wi-Fi/LAN IPv4 address. Pass it explicitly: npm run start:local -- --host <PC-IP>',
    );
  }

  const env = buildLocalEnv(readLocalStatus(), host, process.env);
  if (!env) fail('Could not read API_URL and ANON_KEY from `npx supabase status -o json`.');

  // A Metro started another way (`npx expo start` reads .env.local: the cloud project) keeps serving
  // the phone its own bundle, so the app would talk to the cloud while this one waits on another port.
  const metroPort = Number(process.env.RCT_METRO_PORT) || 8081;
  if (await portInUse(metroPort)) {
    fail(
      [
        `Port ${metroPort} is already in use, probably by another \`npx expo start\`.`,
        'That one points the app at the Supabase project in .env.local, not the local stack.',
        'Stop it (Ctrl+C in its terminal), then run npm run start:local again.',
      ].join('\n'),
    );
  }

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
}

void main();
