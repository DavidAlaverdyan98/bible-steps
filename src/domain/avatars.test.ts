import * as fc from 'fast-check';

import { AVATAR_IDS, DEFAULT_AVATAR_ID, isAvatarId } from './avatars.ts';

describe('R26: preset avatars', () => {
  it('defines exactly 16 distinct preset avatar IDs', () => {
    expect(AVATAR_IDS).toHaveLength(16);
    expect(AVATAR_IDS).toEqual([
      'sunrise',
      'hills',
      'waves',
      'star',
      'leaf',
      'compass',
      'arch',
      'diamond',
      'rings',
      'stripes',
      'mosaic',
      'petals',
      'horizon',
      'prism',
      'moon',
      'clouds',
    ]);
    expect(new Set(AVATAR_IDS).size).toBe(16);
    expect(AVATAR_IDS[0]).toBe(DEFAULT_AVATAR_ID);
  });

  it('isAvatarId accepts every preset ID and rejects everything else', () => {
    for (const id of AVATAR_IDS) {
      expect(isAvatarId(id)).toBe(true);
    }
    expect(isAvatarId('')).toBe(false);
    expect(isAvatarId('photo.jpg')).toBe(false);
    expect(isAvatarId('SUNRISE')).toBe(false);
    fc.assert(
      fc.property(
        fc.string().filter((s) => !(AVATAR_IDS as readonly string[]).includes(s)),
        (s) => {
          expect(isAvatarId(s)).toBe(false);
        },
      ),
    );
  });
});
