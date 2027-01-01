import { claimedBy, fromOtherAccounts, keptAfterAccountEnds, visibleTo } from './ownership.ts';
import type { SessionResult, SyncState } from './types.ts';

type R = Pick<SessionResult, 'clientResultId' | 'sync' | 'owner'>;

const r = (id: string, sync: SyncState, owner?: string): R =>
  owner === undefined ? { clientResultId: id, sync } : { clientResultId: id, sync, owner };

describe('lessons made without an account go to one account only (D104)', () => {
  it('D104: the first account that signs in claims the lessons made without an account', () => {
    const results = [r('mine', 'local'), r('a', 'local', 'user-a'), r('sent', 'accepted')];
    expect(claimedBy(results, 'user-b')).toEqual([
      r('mine', 'local', 'user-b'),
      r('a', 'local', 'user-a'),
      r('sent', 'accepted', 'user-b'),
    ]);
  });

  it("D104, D63: sign out of A, learn without an account, sign in to B: B gets only the new ones", () => {
    // A's account ended here with an unsent lesson; then a lesson was made without an account.
    const afterA = [...keptAfterAccountEnds([r('a1', 'pending')], 'user-a'), r('free', 'local')];
    const forB = claimedBy(afterA, 'user-b');
    expect(visibleTo(forB, 'user-b').map((x) => x.clientResultId)).toEqual(['free']);
    expect(fromOtherAccounts(forB, 'user-b').map((x) => x.clientResultId)).toEqual(['a1']);
    // Once claimed, they never go to a third account, and A's never go to B.
    expect(visibleTo(claimedBy(forB, 'user-c'), 'user-c')).toEqual([]);
    expect(visibleTo(forB, 'user-a').map((x) => x.clientResultId)).toEqual(['a1']);
  });
});

describe('ownership of unsent lessons on a shared phone (D63)', () => {
  it('D63: when an account ends, its unsent lessons stay, marked with its user ID; judged ones go', () => {
    const results = [
      r('local', 'local'),
      r('pending', 'pending'),
      r('accepted', 'accepted'),
      r('flagged', 'progress_only'),
    ];
    expect(keptAfterAccountEnds(results, 'user-a')).toEqual([
      r('local', 'local', 'user-a'),
      // Waiting to be sent again: it goes back to `local` until its owner signs in.
      r('pending', 'local', 'user-a'),
    ]);
  });

  it('D63: a lesson already marked keeps its first owner when another account ends', () => {
    expect(keptAfterAccountEnds([r('x', 'local', 'user-a')], 'user-b')).toEqual([
      r('x', 'local', 'user-a'),
    ]);
  });

  it('D63: the same user signing in again sees and sends their kept lessons', () => {
    const kept = r('x', 'local', 'user-a');
    expect(visibleTo([kept], 'user-a')).toEqual([kept]);
    expect(fromOtherAccounts([kept], 'user-a')).toEqual([]);
  });

  it("D63: another user doesn't see or send them; they are listed to ask about", () => {
    const kept = r('x', 'local', 'user-a');
    expect(visibleTo([kept], 'user-b')).toEqual([]);
    expect(fromOtherAccounts([kept], 'user-b')).toEqual([kept]);
  });

  it('D18, D63: a lesson made before any sign-up has no owner and goes to the first account', () => {
    const before = r('x', 'local');
    expect(visibleTo([before], 'user-b')).toEqual([before]);
    expect(visibleTo([before], null)).toEqual([before]);
    expect(fromOtherAccounts([before], 'user-b')).toEqual([]);
  });

  it('D63: signed out, kept lessons of an ended account are not shown', () => {
    expect(visibleTo([r('x', 'local', 'user-a')], null)).toEqual([]);
  });
});
