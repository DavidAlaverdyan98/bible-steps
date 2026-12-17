import { newestWordsMigration, nextTimestamp, wordsMigrationSql } from './username-words';

describe('D80: the username words migration', () => {
  it('D80: replaces the table with every word, quotes escaped', () => {
    const sql = wordsMigrationSql({ offensive: ["o'k", 'bad'], reserved: ['admin'] });
    expect(sql).toContain('delete from admin.username_words;\n');
    expect(sql).toContain(
      "insert into admin.username_words (kind, word) values\n  ('offensive', 'o''k'),\n  ('offensive', 'bad'),\n  ('reserved', 'admin');\n",
    );
  });

  it('D80: with no words it only empties the table', () => {
    const sql = wordsMigrationSql({ offensive: [], reserved: [] });
    expect(sql).toContain('delete from admin.username_words;\n');
    expect(sql).not.toContain('insert');
  });

  it('D80: the newest words migration wins; other migrations are ignored', () => {
    expect(
      newestWordsMigration([
        '20261219120100_username_words.sql',
        '20270101000000_other.sql',
        '20261230000000_username_words.sql',
      ]),
    ).toBe('20261230000000_username_words.sql');
    expect(newestWordsMigration(['20261219120000_step4_moderation.sql'])).toBeNull();
  });

  it('D80: a new migration sorts after every existing one', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    expect(nextTimestamp(['20261219120100_username_words.sql'], now)).toBe('20261219120101');
    expect(nextTimestamp(['20261201000000_a.sql'], now)).toBe('20261216100000');
    expect(nextTimestamp([], now)).toBe('20261216100000');
  });
});
