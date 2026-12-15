// GENERATED – do not edit. Copied from src/domain/avatars.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Preset avatar IDs (R26, Task 4.1). Shared between the app and Edge Functions (D23). */

export const AVATAR_IDS = [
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
] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];

/** D74: pre-selected on first-time S18 setup. */
export const DEFAULT_AVATAR_ID: AvatarId = AVATAR_IDS[0];

const AVATAR_SET: ReadonlySet<string> = new Set(AVATAR_IDS);

export function isAvatarId(value: string): value is AvatarId {
  return AVATAR_SET.has(value);
}
