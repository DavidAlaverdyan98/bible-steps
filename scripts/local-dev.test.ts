import { createServer, type AddressInfo, type Server } from 'node:net';
import type { NetworkInterfaceInfo } from 'node:os';

import { buildLocalEnv, parseHostArg, pickLanIpv4, portInUse } from './local-dev';

const ipv4 = (address: string, internal = false): NetworkInterfaceInfo => ({
  address,
  netmask: '255.255.255.0',
  family: 'IPv4',
  mac: '00:00:00:00:00:00',
  internal,
  cidr: `${address}/24`,
});

describe('D81: scripts/local-dev helpers', () => {
  it('picks Wi-Fi 192.168.x.x over virtual adapters and skips loopback/link-local', () => {
    const ip = pickLanIpv4({
      Loopback: [ipv4('127.0.0.1', true)],
      'vEthernet (WSL)': [ipv4('172.25.16.1')],
      'Wi-Fi': [ipv4('192.168.1.42')],
      LinkLocal: [ipv4('169.254.10.2')],
    });
    expect(ip).toBe('192.168.1.42');
  });

  it('returns null when only internal, virtual, or link-local addresses exist', () => {
    expect(
      pickLanIpv4({
        Loopback: [ipv4('127.0.0.1', true)],
        'vEthernet (WSL)': [ipv4('172.25.16.1')],
        LinkLocal: [ipv4('169.254.10.2')],
      }),
    ).toBeNull();
  });

  it('parses --host overrides', () => {
    expect(parseHostArg(['--host', '192.168.0.5'])).toBe('192.168.0.5');
    expect(parseHostArg(['--host=10.0.0.9'])).toBe('10.0.0.9');
    expect(parseHostArg([])).toBeNull();
  });

  it('builds local Supabase env overrides using the LAN IP and local port', () => {
    const env = buildLocalEnv(
      { API_URL: 'http://127.0.0.1:54321', ANON_KEY: 'local-demo-key' },
      '192.168.1.42',
      { EXPO_PUBLIC_SUPABASE_URL: 'https://cloud.supabase.co' },
    );
    expect(env).toMatchObject({
      REACT_NATIVE_PACKAGER_HOSTNAME: '192.168.1.42',
      EXPO_PUBLIC_CONTENT_CHANNEL: 'development',
      EXPO_PUBLIC_SUPABASE_URL: 'http://192.168.1.42:54321',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'local-demo-key',
      EXPO_PUBLIC_PRIVACY_URL: 'https://biblesteps.example/privacy',
      EXPO_PUBLIC_TERMS_URL: 'https://biblesteps.example/terms',
    });
    expect(buildLocalEnv({}, '192.168.1.42', {})).toBeNull();
    // Invalid host overrides (schemes, ports, whitespace) are rejected instead of falling back to 127.0.0.1.
    const okStatus = { API_URL: 'http://127.0.0.1:54321', ANON_KEY: 'local-demo-key' };
    expect(buildLocalEnv(okStatus, 'http://192.168.1.42', {})).toBeNull();
    expect(buildLocalEnv(okStatus, '192.168.1.42:54321', {})).toBeNull();
    expect(buildLocalEnv(okStatus, '   ', {})).toBeNull();
  });
});

describe('D81: start:local refuses to start next to another Metro', () => {
  const listen = () =>
    new Promise<Server>((resolve) => {
      const server = createServer();
      server.listen(0, () => resolve(server));
    });
  const portOf = (server: Server) => (server.address() as AddressInfo).port;
  const close = (server: Server) => new Promise<void>((resolve) => server.close(() => resolve()));

  it('sees a port another server listens on', async () => {
    const server = await listen();
    try {
      expect(await portInUse(portOf(server))).toBe(true);
    } finally {
      await close(server);
    }
  });

  it('sees a free port as free', async () => {
    const server = await listen();
    const port = portOf(server);
    await close(server);
    expect(await portInUse(port)).toBe(false);
  });
});
