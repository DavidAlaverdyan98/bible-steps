// GENERATED – do not edit. Copied from src/domain/emailAuth.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import {
  EMAIL_CODE_LENGTH,
  EMAIL_CODE_RESEND_SECONDS,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_CHARS,
} from './config.ts';

/* Email sign-in (D105): what the phone checks before it asks the server. The server checks again
   (Supabase Auth: minimum length 8, maximum 72 bytes, 6-digit codes, 60 s between emails). */

/** The address as the server keeps it. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** A plain shape check (one @, a dot in the domain, no spaces); the code email proves the rest. */
export function emailLooksValid(email: string): boolean {
  const e = normalizeEmail(email);
  return e.length <= EMAIL_MAX_LENGTH && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(e);
}

/** UTF-8 length, as Supabase Auth (bcrypt) counts a password. */
export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export type PasswordProblem = 'too_short' | 'too_long';

/** At least 8 characters and at most 72 bytes (an Armenian or Russian letter is 2 bytes). */
export function passwordProblem(password: string): PasswordProblem | null {
  if ([...password].length < PASSWORD_MIN_CHARS) return 'too_short';
  if (utf8Bytes(password) > PASSWORD_MAX_BYTES) return 'too_long';
  return null;
}

/** Only the digits 0–9, at most 6: a pasted "123 456" becomes "123456". */
export function cleanCode(input: string): string {
  return input.replace(/[^0-9]/g, '').slice(0, EMAIL_CODE_LENGTH);
}

export function codeComplete(code: string): boolean {
  return new RegExp(`^[0-9]{${EMAIL_CODE_LENGTH}}$`).test(code);
}

/** Seconds left before another code may be sent; 0 means now. */
export function resendWaitSeconds(sentAtMs: number, nowMs: number): number {
  const left = EMAIL_CODE_RESEND_SECONDS * 1000 - Math.max(0, nowMs - sentAtMs);
  return Math.max(0, Math.ceil(left / 1000));
}
