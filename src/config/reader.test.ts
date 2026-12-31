import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readerUrl, synodalVerse } from './reader';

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

  it('D99: Russian opens the Synodal translation (400); most books keep their numbers', () => {
    expect(readerUrl({ book: 'LUK', chapter: 2, verses: '1-20' }, 'ru')).toBe(
      'https://www.bible.com/bible/400/LUK.2.1-20',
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

describe('Synodal numbering (D99)', () => {
  it.each([
    // The shepherd psalm is 22, its verses unchanged.
    ['PSA', 23, 1, 22, 1],
    // A long heading takes two verses.
    ['PSA', 51, 1, 50, 3],
    // English 9 and 10 are one psalm.
    ['PSA', 10, 1, 9, 22],
    // English 114 and 115 are one psalm; 116 is two.
    ['PSA', 115, 1, 113, 9],
    ['PSA', 116, 10, 115, 1],
    ['PSA', 147, 12, 147, 1],
    ['PSA', 150, 6, 150, 6],
    ['JON', 1, 17, 2, 1],
    ['JON', 2, 10, 2, 11],
    ['JOS', 6, 1, 5, 16],
    ['DAN', 3, 24, 3, 91],
    ['DAN', 4, 1, 3, 98],
    ['DAN', 4, 37, 4, 34],
    ['ROM', 16, 25, 14, 24],
    ['JOL', 2, 28, 2, 28],
    ['MAT', 5, 3, 5, 3],
  ])('D99: %s %i:%i is Synodal %i:%i', (book, chapter, verse, toChapter, toVerse) => {
    expect(synodalVerse(book, chapter, verse)).toEqual({ chapter: toChapter, verse: toVerse });
  });

  it('D99: a passage split across two Synodal chapters opens the one holding most of it', () => {
    expect(readerUrl({ book: 'JON', chapter: 1, verses: '1-17' }, 'ru')).toBe(
      'https://www.bible.com/bible/400/JON.1.1-16',
    );
    expect(readerUrl({ book: 'PSA', chapter: 116, verses: '1-19' }, 'ru')).toBe(
      'https://www.bible.com/bible/400/PSA.115.1-10',
    );
  });

  it('D99: Armenian and English links never change numbering', () => {
    const ref = { book: 'PSA', chapter: 23, verses: '1-6' } as const;
    expect(readerUrl(ref, 'en')).toBe('https://www.bible.com/bible/111/PSA.23.1-6');
    expect(readerUrl(ref, 'hy')).toBe('https://www.bible.com/bible/2860/PSA.23.1-6');
  });
});

/**
 * D99: every psalm lesson, and every other lesson whose Russian link differs, checked on
 * bible.com on Dec 30, 2026 (docs/progress/ru-reader-links.md). The passageRef is read from the
 * real English lesson file, so a changed reference shows up here.
 */
const CHECKED: [lessonId: string, english: string, russian: string][] = [
  ['db-1-02', 'PSA 119:97-112', 'PSA.118.97-112'],
  ['db-13-03', 'PSA 40:6-10', 'PSA.39.7-11'],
  ['db-14-03', 'PSA 110:1-7', 'PSA.109.1-7'],
  ['db-15-03', 'PSA 95:1-11', 'PSA.94.1-11'],
  ['db-16-03', 'PSA 1:1-6', 'PSA.1.1-6'],
  ['db-18-03', 'PSA 2:1-12', 'PSA.2.1-12'],
  ['db-19-02', 'PSA 32:1-11', 'PSA.31.1-11'],
  ['db-19-03', 'PSA 51:1-17', 'PSA.50.3-19'],
  ['db-2-02', 'PSA 19:1-6', 'PSA.18.2-7'],
  ['db-23-01', 'PSA 13:1-6', 'PSA.12.2-6'],
  ['db-23-02', 'PSA 22:1-24', 'PSA.21.2-25'],
  ['db-23-03', 'PSA 100:1-5', 'PSA.99.1-5'],
  ['db-3-03', 'PSA 8:1-9', 'PSA.8.2-10'],
  ['db-36-01', 'PSA 37:1-11', 'PSA.36.1-11'],
  ['db-39-01', 'PSA 116:12-19', 'PSA.115.3-10'],
  ['db-43-01', 'PSA 133:1-3', 'PSA.132.1-3'],
  ['db-48-01', 'PSA 46:1-11', 'PSA.45.2-12'],
  ['db-48-02', 'DAN 3:13-28', 'DAN.3.13-95'],
  ['db-8-03', 'PSA 103:1-14', 'PSA.102.1-14'],
  ['sb-17-01', 'NUM 13:17-33', 'NUM.13.18-34'],
  ['sb-19-02', 'JOS 6:1-20', 'JOS.6.1-19'],
  ['sb-26-02', '1SA 20:18-42', '1SA.20.18-43'],
  ['sb-26-03', '1SA 24:1-17', '1SA.24.2-18'],
  ['sb-27-03', 'PSA 23:1-6', 'PSA.22.1-6'],
  ['sb-28-03', 'PSA 51:1-17', 'PSA.50.3-19'],
  ['sb-30-03', 'PSA 84:1-12', 'PSA.83.2-13'],
  ['sb-34-01', 'JON 1:1-17', 'JON.1.1-16'],
  ['sb-34-02', 'JON 2:1-10', 'JON.2.2-11'],
  ['sb-37-02', 'PSA 137:1-6', 'PSA.136.1-6'],
  ['sb-38-03', 'DAN 3:19-30', 'DAN.3.19-97'],
  ['sb-42-05', 'PSA 118:19-29', 'PSA.117.19-29'],
  ['sb-45-01', 'PSA 16:5-11', 'PSA.15.5-11'],
  ['sb-46-01', 'PSA 96:1-13', 'PSA.95.1-13'],
  ['sb-49-03', 'PSA 107:23-32', 'PSA.106.23-32'],
];

describe('D99: the Russian links of the real lessons', () => {
  const lessonFile = (id: string) => {
    const [code, level] = id.split('-');
    const course = code === 'sb' ? 'simple-bible' : 'deeper-bible';
    return join(__dirname, '../../content/courses', course, 'en', `level-${level}`, `${id}.json`);
  };

  it.each(CHECKED)('D99: %s (%s) opens %s', (id, english, russian) => {
    const lesson = JSON.parse(readFileSync(lessonFile(id), 'utf8')) as {
      passageRef: { book: 'PSA'; chapter: number; verses: string };
    };
    const { book, chapter, verses } = lesson.passageRef;
    expect(`${book} ${chapter}:${verses}`).toBe(english);
    expect(readerUrl(lesson.passageRef, 'ru')).toBe(`https://www.bible.com/bible/400/${russian}`);
  });
});
