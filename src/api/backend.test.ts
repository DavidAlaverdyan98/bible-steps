import { fakeResult } from '@/state/testing';

import { SyncReplySchema, toPayload } from './backend';
import { fakeSyncServer } from './testing';
import { summary } from './testingChallenges';

/* The sync reply check (R29, D78): the challenge summaries ride along, but a summary this app
   can't read must never make it throw away the verdicts, the snapshot or the review. */

async function validReply() {
  const fake = fakeSyncServer();
  const reply = await fake.backend.sync({
    timeZone: 'Asia/Yerevan',
    appVersion: '1.0.0',
    results: [],
  });
  if (!reply.ok) throw new Error('the fake server failed');
  // Back to plain JSON, as it comes from the network.
  return JSON.parse(JSON.stringify(reply.value)) as { state: Record<string, unknown> };
}

describe('SyncReplySchema', () => {
  it('D78: keeps the readable summaries and drops one it cannot read', async () => {
    const reply = await validReply();
    const unknownStatus = { ...summary({ id: 'ch-2' }), status: 'ended' };
    reply.state.challenges = [summary(), unknownStatus, 'not a summary'];

    const parsed = SyncReplySchema.safeParse(reply);

    expect(parsed.success).toBe(true);
    expect(parsed.data?.state.challenges?.map((c) => c.id)).toEqual(['ch-1']);
  });

  it('R29, D78: challenges of the wrong shape never fail the reply', async () => {
    const reply = await validReply();
    reply.state.challenges = { not: 'a list' };

    const parsed = SyncReplySchema.safeParse(reply);

    expect(parsed.success).toBe(true);
    expect(parsed.data?.state.challenges).toBeUndefined();
  });

  it('D78: a reply without challenges (a server that left them out) still parses', async () => {
    const reply = await validReply();
    delete reply.state.challenges;

    const parsed = SyncReplySchema.safeParse(reply);

    expect(parsed.success).toBe(true);
    expect(parsed.data?.state.challenges).toBeUndefined();
  });
});

describe('toPayload', () => {
  it("D101: the phone's own notes (sync state, flags, owner, held) never reach the server", () => {
    const payload = toPayload(
      fakeResult({
        sync: 'pending',
        flags: ['late'],
        owner: 'user-1',
        held: { appVersion: '1.0.0', lastTry: '2027-01-11T10:00:00.000Z', tries: 1 },
      }),
    );
    for (const key of ['sync', 'flags', 'owner', 'held']) expect(payload).not.toHaveProperty(key);
  });

  it('D101: a reply from an older server, without unreadable or deferred, still reads', async () => {
    const {
      unreadable: _u,
      deferred: _d,
      ...older
    } = (await validReply()) as Record<string, unknown>;
    const parsed = SyncReplySchema.safeParse(older);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.unreadable).toBeUndefined();
  });
});
