// GENERATED – do not edit. Copied from src/domain/result.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/** The outcome of something that can fail in an expected way (AGENTS.md, "Code standards"). */
export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
