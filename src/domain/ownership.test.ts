import { fromOtherAccounts, keptAfterAccountEnds, visibleTo } from './ownership.ts';
import type { SessionResult, SyncState } from './types.ts';

type R = Pick<SessionResult, 'clientResultId' | 'sync' | 'owner'>;

const r = (id: string, sync: SyncState, owner?: string): R =>
  owner === undefined ? { clientResultId: id, sync } : { clientResultId: id, sync, owner };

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
