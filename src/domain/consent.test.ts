import { TERMS_VERSION } from './config.ts';
import { consentNeeded, type ConsentRecord } from './consent.ts';

const AT = '2026-12-09T10:00:00.000Z';
const full: ConsentRecord = {
  consentLearningDataAt: AT,
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: AT,
  ageConfirmedAt: AT,
};

describe('consent', () => {
  it('R27: a profile with every consent for the current terms needs nothing', () => {
    expect(consentNeeded(full, TERMS_VERSION)).toBe('none');
  });

  it('D58: a profile that never consented is a new account (Cancel deletes it)', () => {
    expect(consentNeeded({ ...full, consentLearningDataAt: null }, TERMS_VERSION)).toBe('first');
    expect(consentNeeded({ ...full, ageConfirmedAt: null }, TERMS_VERSION)).toBe('first');
    const empty = {
      consentLearningDataAt: null,
      termsVersion: null,
      termsAcceptedAt: null,
      ageConfirmedAt: null,
    };
    expect(consentNeeded(empty, TERMS_VERSION)).toBe('first');
  });

  it('D57: an older terms version asks again (Cancel only signs out)', () => {
    expect(consentNeeded({ ...full, termsVersion: '2026-01-01' }, TERMS_VERSION)).toBe('new_terms');
    expect(consentNeeded({ ...full, termsAcceptedAt: null }, TERMS_VERSION)).toBe('new_terms');
  });

  it('D57: the terms version is a date', () => {
    expect(TERMS_VERSION).toBe('2026-12-09');
  });
});
