import { applyTimeZoneReport } from './timeZone.ts';

const now = '2027-01-20T12:00:00.000Z';
const hoursBefore = (h: number) => new Date(Date.parse(now) - h * 3_600_000).toISOString();

describe('applyTimeZoneReport', () => {
  it('D3: the first report saves the zone, with no protected date (D50)', () => {
    expect(applyTimeZoneReport(null, null, 'Asia/Yerevan', now)).toEqual({
      kind: 'change',
      timeZone: 'Asia/Yerevan',
      from: null,
      protectedDate: null,
    });
  });

  it('D3: the same zone is kept', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', hoursBefore(1), 'Asia/Yerevan', now)).toEqual({
      kind: 'keep',
      timeZone: 'Asia/Yerevan',
      reason: 'same',
    });
  });

  it('R32, D3: a new zone more than 24 hours after the last change is saved, and today in it is protected', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', hoursBefore(25), 'Europe/Paris', now)).toEqual({
      kind: 'change',
      timeZone: 'Europe/Paris',
      from: 'Asia/Yerevan',
      protectedDate: '2027-01-20',
    });
  });

  it('R32: a new zone within 24 hours of the last change is not saved', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', hoursBefore(23), 'Europe/Paris', now)).toEqual({
      kind: 'keep',
      timeZone: 'Asia/Yerevan',
      reason: 'too_soon',
    });
  });

  it('R32: exactly 24 hours is still too soon ("more than 24 hours")', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', hoursBefore(24), 'Europe/Paris', now)).toMatchObject(
      {
        kind: 'keep',
        reason: 'too_soon',
      },
    );
  });

  it('D50: the protected date is today in the new zone, across the date line', () => {
    // 12:00 UTC is already Jan 21 in Auckland (UTC+13).
    expect(
      applyTimeZoneReport('Asia/Yerevan', hoursBefore(48), 'Pacific/Auckland', now),
    ).toMatchObject({ kind: 'change', protectedDate: '2027-01-21' });
  });

  it('D3: a saved zone with no recorded change time can change', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', null, 'Europe/Paris', now)).toMatchObject({
      kind: 'change',
      from: 'Asia/Yerevan',
    });
  });

  it('R32: an unreadable last change time does not block changes forever', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', 'garbled', 'Europe/Paris', now)).toMatchObject({
      kind: 'change',
      timeZone: 'Europe/Paris',
    });
  });

  it('D2: a zone that is not a real IANA zone is never saved', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', hoursBefore(48), 'Mars/Olympus', now)).toEqual({
      kind: 'keep',
      timeZone: 'Asia/Yerevan',
      reason: 'invalid',
    });
    expect(applyTimeZoneReport(null, null, 'not a zone', now)).toEqual({
      kind: 'keep',
      timeZone: null,
      reason: 'invalid',
    });
  });

  it('D2: a bad server time keeps the saved zone', () => {
    expect(applyTimeZoneReport('Asia/Yerevan', null, 'Europe/Paris', 'yesterday')).toMatchObject({
      kind: 'keep',
      reason: 'invalid',
    });
  });
});
