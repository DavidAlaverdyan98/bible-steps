import { earlierReview, reviewMarkdown, reviewRows } from './ruReview';

describe('Russian review report (D99)', () => {
  const en = {
    'home.title': 'Learn',
    'home.lessons_one': '{{count, number}} lesson',
    'home.lessons_other': '{{count, number}} lessons',
  };
  const hy = {
    'home.title': 'Սովորել',
    'home.lessons_one': '{{count, number}} դաս',
    'home.lessons_other': '{{count, number}} դաս',
  };
  const ru = {
    'home.title': 'Учёба',
    'home.lessons_one': '{{count, number}} урок',
    'home.lessons_few': '{{count, number}} урока',
    'home.lessons_many': '{{count, number}} уроков',
    'home.lessons_other': '{{count, number}} урока',
  };

  it('D99: one row per Russian text, with the English and Armenian next to it', () => {
    const rows = reviewRows(en, hy, ru);
    expect(rows.map((r) => r.key)).toEqual(Object.keys(ru).sort());
    // A Russian-only plural form shows the English and Armenian "other" form beside it.
    expect(rows.find((r) => r.key === 'home.lessons_many')).toEqual({
      key: 'home.lessons_many',
      en: '{{count, number}} lessons',
      hy: '{{count, number}} դաս',
      ru: '{{count, number}} уроков',
    });
  });

  it('D99: groups by screen, adds extra sections and counts every text', () => {
    const md = reviewMarkdown(
      reviewRows(en, hy, ru),
      [
        {
          title: 'Courses and levels',
          rows: [
            { key: 'simple-bible.title', en: 'Simple Bible', hy: 'Պարզ', ru: 'Библия просто' },
          ],
        },
      ],
      new Map(),
    );
    expect(md).toContain('Every Russian text in the app (6 texts)');
    expect(md).toContain('| `home.title` | Learn | Սովորել | Учёба | to check |');
    expect(md).toContain('## Courses and levels');
  });

  it('D99: a status survives a new report while the Russian is unchanged', () => {
    const first = reviewMarkdown(reviewRows(en, hy, ru), [], new Map())
      .replace('| Учёба | to check |', '| Учёба | checked |')
      .replace(
        '| {{count, number}} урок | to check |',
        '| {{count, number}} урок | Better: one \\| two |',
      );
    const earlier = earlierReview(first);
    expect(earlier.get('home.title')).toEqual({ ru: 'Учёба', status: 'checked' });
    expect(earlier.get('home.lessons_one')?.status).toBe('Better: one | two');
    const again = reviewMarkdown(
      reviewRows(en, hy, { ...ru, 'home.title': 'Учиться' }),
      [],
      earlier,
    );
    // Changed Russian: to check again. Unchanged: the status stays, escaped pipes included.
    expect(again).toContain('| Учиться | to check |');
    expect(again).toContain('| {{count, number}} урок | Better: one \\| two |');
  });
});
