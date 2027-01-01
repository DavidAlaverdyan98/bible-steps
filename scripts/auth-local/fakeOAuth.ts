import { createServer, type Server } from 'node:http';

/* D105: a fake Google and Facebook login server for the local auth tests (never in the app).
   The local Supabase (supabase/config.jsonc) sends its token and profile requests here, so real
   Supabase sign-ins run without real accounts. `next` sets who signs in next. */

export type FakePerson = { id: string; email: string | null; name: string };

export const FAKE_OAUTH_PORT = 54390;

export type FakeOAuth = { next: (person: FakePerson) => void; close: () => Promise<void> };

export function startFakeOAuth(): Promise<FakeOAuth> {
  let person: FakePerson | null = null;
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${FAKE_OAUTH_PORT}`);
    if (process.env.FAKE_OAUTH_LOG) process.stdout.write(`fake: ${req.method} ${url.pathname}\n`);
    const send = (body: unknown) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (!person) {
      res.writeHead(500).end();
      return;
    }
    const p = person;
    if (req.method === 'POST' && url.pathname.includes('token')) {
      send({ access_token: `fake-${p.id}`, token_type: 'bearer', expires_in: 3600 });
      return;
    }
    if (url.pathname.startsWith('/google')) {
      // Google's userinfo shape (no ID token in the reply, so Supabase reads this).
      send({
        id: p.id,
        sub: p.id,
        name: p.name,
        given_name: p.name.split(' ')[0],
        family_name: p.name.split(' ')[1] ?? '',
        picture: `https://example.invalid/${p.id}.png`,
        ...(p.email !== null && { email: p.email, verified_email: true, email_verified: true }),
      });
      return;
    }
    // Facebook's /me shape.
    send({
      id: p.id,
      name: p.name,
      first_name: p.name.split(' ')[0],
      last_name: p.name.split(' ')[1] ?? '',
      picture: { data: { url: `https://example.invalid/${p.id}.png` } },
      ...(p.email !== null && { email: p.email }),
    });
  });
  return new Promise((resolve) => {
    server.listen(FAKE_OAUTH_PORT, '0.0.0.0', () =>
      resolve({
        next: (p) => {
          person = p;
        },
        close: () => new Promise((done) => server.close(() => done())),
      }),
    );
  });
}
