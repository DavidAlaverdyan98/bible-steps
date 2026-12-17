import { connect } from 'node:net';
import type { NetworkInterfaceInfo } from 'node:os';

import { z } from 'zod';

/* Helpers for `npm run start:local` (D81): detects the PC's Wi-Fi/LAN IPv4 address, builds the
   EXPO_PUBLIC_* overrides to point a development build at the local Docker Supabase stack without
   editing .env.local, and checks that no other Metro already holds the port. */

const VIRTUAL_ADAPTER =
  /vethernet|wsl|docker|virtual|vmware|vbox|hyper-v|loopback|tailscale|zerotier/i;

export type Interfaces = Record<string, NetworkInterfaceInfo[] | undefined>;

function rankCandidate(name: string, address: string): number {
  let score = 0;
  if (/wi-?fi|wlan|en0/i.test(name)) score += 30;
  else if (/ethernet|eth/i.test(name)) score += 20;
  if (VIRTUAL_ADAPTER.test(name)) score -= 50;
  if (address.startsWith('192.168.')) score += 15;
  else if (address.startsWith('10.')) score += 10;
  else if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) score += 5;
  return score;
}

/** Picks the best non-internal, non-virtual IPv4 address on the local network, or null if none. */
export function pickLanIpv4(interfaces: Interfaces): string | null {
  const candidates: { address: string; score: number }[] = [];
  for (const [name, list] of Object.entries(interfaces)) {
    if (VIRTUAL_ADAPTER.test(name)) continue;
    for (const info of list ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.')) continue; // link-local, unusable over Wi-Fi
      candidates.push({ address: info.address, score: rankCandidate(name, info.address) });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? null;
}

/** Reads an optional `--host <ip>` or `--host=<ip>` override from CLI args. */
export function parseHostArg(argv: readonly string[]): string | null {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) return argv[i + 1] ?? null;
    if (arg?.startsWith('--host=')) return arg.slice('--host='.length) || null;
  }
  return null;
}

const LocalStatusSchema = z.object({
  API_URL: z.string().url(),
  ANON_KEY: z.string().min(1),
});

const HOST_PATTERN = /^[A-Za-z0-9.-]+$/;

/**
 * Builds the process env overrides that point Metro (and the dev build) at the local Supabase stack
 * reachable from a phone on the same Wi-Fi network.
 */
export function buildLocalEnv(
  statusRaw: unknown,
  host: string,
  baseEnv: Record<string, string | undefined>,
): Record<string, string | undefined> | null {
  const parsed = LocalStatusSchema.safeParse(statusRaw);
  const trimmedHost = host.trim();
  if (!parsed.success || trimmedHost === '' || !HOST_PATTERN.test(trimmedHost)) return null;
  const apiUrl = new URL(parsed.data.API_URL);
  apiUrl.protocol = 'http:';
  apiUrl.hostname = trimmedHost;
  if (apiUrl.hostname.toLowerCase() !== trimmedHost.toLowerCase()) return null;
  // Strip any trailing slash so Supabase URLs match `.env.local`.
  const url = apiUrl.toString().replace(/\/$/, '');
  return {
    ...baseEnv,
    // Keep Metro on the same Wi-Fi IP so Docker/WSL virtual adapters don't hijack the dev server.
    REACT_NATIVE_PACKAGER_HOSTNAME: baseEnv.REACT_NATIVE_PACKAGER_HOSTNAME || trimmedHost,
    EXPO_PUBLIC_CONTENT_CHANNEL: 'development',
    EXPO_PUBLIC_SUPABASE_URL: url,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: parsed.data.ANON_KEY,
    // R27: accounts stay off if privacy/terms URLs are missing (D44); provide local placeholders
    // when not already set in the shell.
    EXPO_PUBLIC_PRIVACY_URL:
      baseEnv.EXPO_PUBLIC_PRIVACY_URL || 'https://biblesteps.example/privacy',
    EXPO_PUBLIC_TERMS_URL: baseEnv.EXPO_PUBLIC_TERMS_URL || 'https://biblesteps.example/terms',
  };
}

/** True if something on this PC already accepts connections on `port` (IPv4 or IPv6 loopback). */
export async function portInUse(port: number, timeoutMs = 1000): Promise<boolean> {
  const answers = (host: string) =>
    new Promise<boolean>((resolve) => {
      const socket = connect({ host, port });
      const done = (open: boolean) => {
        socket.destroy();
        resolve(open);
      };
      socket.setTimeout(timeoutMs, () => done(false));
      socket.once('connect', () => done(true));
      socket.once('error', () => done(false));
    });
  return (await answers('127.0.0.1')) || (await answers('::1'));
}
