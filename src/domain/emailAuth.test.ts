import * as fc from 'fast-check';

import {
  EMAIL_CODE_RESEND_SECONDS,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_CHARS,
} from './config.ts';
import {
  cleanCode,
  codeComplete,
  emailLooksValid,
  normalizeEmail,
  passwordProblem,
  resendWaitSeconds,
  utf8Bytes,
} from './emailAuth.ts';

describe('email', () => {
  it.each([
    ['ani@example.com', true],
    ['  Ani.P+steps@Example.AM ', true],
    ['ani@example', false],
    ['ani example.com', false],
    ['@example.com', false],
    ['ani@', false],
    ['', false],
    [`${'a'.repeat(250)}@x.am`, false],
  ])('D105: %j looks valid: %s', (email, valid) => {
    expect(emailLooksValid(email)).toBe(valid);
  });

  it('D105: trims and lower-cases the address', () => {
    expect(normalizeEmail('  Ani@Example.COM ')).toBe('ani@example.com');
  });
});

describe('password', () => {
  it('D105: at least 8 characters', () => {
    expect(passwordProblem('a'.repeat(PASSWORD_MIN_CHARS - 1))).toBe('too_short');
    expect(passwordProblem('a'.repeat(PASSWORD_MIN_CHARS))).toBeNull();
  });

  it('D105: counts characters, not bytes, for the minimum (8 Armenian letters are enough)', () => {
    expect(passwordProblem('աբգդեզէը')).toBeNull();
    expect(passwordProblem('абвгдеж')).toBe('too_short');
  });

  it('D105: the maximum is 72 bytes, and an Armenian or Russian letter takes 2', () => {
    expect(passwordProblem('a'.repeat(PASSWORD_MAX_BYTES))).toBeNull();
    expect(passwordProblem('a'.repeat(PASSWORD_MAX_BYTES + 1))).toBe('too_long');
    expect(passwordProblem('ա'.repeat(36))).toBeNull();
    expect(passwordProblem('ա'.repeat(37))).toBe('too_long');
    expect(passwordProblem('ж'.repeat(37))).toBe('too_long');
    // 40 characters, under 72 characters but over 72 bytes.
    expect(passwordProblem('Բարև'.repeat(10))).toBe('too_long');
  });

  it('D105: counts UTF-8 bytes like the server does', () => {
    expect(utf8Bytes('a')).toBe(1);
    expect(utf8Bytes('ա')).toBe(2);
    expect(utf8Bytes('ж')).toBe(2);
    expect(utf8Bytes('€')).toBe(3);
    expect(utf8Bytes('🙂')).toBe(4);
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (s) => {
        expect(utf8Bytes(s)).toBe(Buffer.byteLength(s, 'utf8'));
      }),
    );
  });
});

describe('code', () => {
  it('D105: keeps only digits, so a pasted "123 456" or "123-456" works', () => {
    expect(cleanCode('123 456')).toBe('123456');
    expect(cleanCode(' 123-456\n')).toBe('123456');
    expect(cleanCode('Your code: 987654')).toBe('987654');
  });

  it('D105: never more than 6 digits', () => {
    expect(cleanCode('12345678')).toBe('123456');
  });

  it('D105: only the digits 0–9 count, and the code needs all 6', () => {
    expect(codeComplete(cleanCode('١٢٣٤٥٦'))).toBe(false);
    expect(codeComplete('123456')).toBe(true);
    expect(codeComplete('12345')).toBe(false);
  });
});

describe('resend', () => {
  it('D105: a new code can be sent 60 seconds after the last one', () => {
    const sent = 1_000_000;
    expect(resendWaitSeconds(sent, sent)).toBe(EMAIL_CODE_RESEND_SECONDS);
    expect(resendWaitSeconds(sent, sent + 59_001)).toBe(1);
    expect(resendWaitSeconds(sent, sent + 60_000)).toBe(0);
    expect(resendWaitSeconds(sent, sent + 600_000)).toBe(0);
  });

  it('D105: a clock that went back never makes the wait longer than 60 seconds', () => {
    expect(resendWaitSeconds(1_000_000, 0)).toBe(EMAIL_CODE_RESEND_SECONDS);
  });
});
