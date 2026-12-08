import { readerUrl } from './reader';

describe('readerUrl', () => {
  it('D25: English opens the NIV (111)', () => {
    expect(readerUrl({ book: 'LUK', chapter: 2, verses: '1-20' }, 'en')).toBe(
      'https://www.bible.com/bible/111/LUK.2.1-20',
    );
  });

  it('D25: Armenian opens the New Etchmiadzin (2860)', () => {
    expect(readerUrl({ book: 'MAT', chapter: 3, verses: '13-17' }, 'hy')).toBe(
      'https://www.bible.com/bible/2860/MAT.3.13-17',
    );
  });

  it.each([
    ['5', '5'],
    ['1-5,7', '1-7'],
    ['3,9', '3-9'],
    ['1,4-6,10-12', '1-12'],
  ])('D25: verses %s open the span %s', (verses, span) => {
    expect(readerUrl({ book: 'JHN', chapter: 1, verses }, 'en')).toBe(
      `https://www.bible.com/bible/111/JHN.1.${span}`,
    );
  });
});
