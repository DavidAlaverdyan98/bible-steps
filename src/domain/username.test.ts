import * as fc from 'fast-check';

import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from './config.ts';
import offensiveData from './data/offensive.json';
import reservedData from './data/reserved.json';
import { checkUsername, usernameWords, type UsernameLists } from './username.ts';

const EMPTY_LISTS: UsernameLists = { offensive: [], reserved: [] };
const SAMPLE_LISTS: UsernameLists = {
  offensive: ['fuck', 'shit', 'bozi', 'blyat', 'ass'],
  reserved: ['admin', 'support', 'official', 'biblesteps', 'church'],
};
const SHIPPED_LISTS: UsernameLists = {
  offensive: offensiveData,
  reserved: reservedData,
};

describe('D19: username format rules', () => {
  it('D19: accepts valid usernames of 3–20 characters and preserves typed letter case', () => {
    expect(checkUsername('abc', EMPTY_LISTS)).toEqual({ ok: true, value: 'abc' });
    expect(checkUsername('David_2026', EMPTY_LISTS)).toEqual({ ok: true, value: 'David_2026' });
    expect(checkUsername('armen.step', EMPTY_LISTS)).toEqual({ ok: true, value: 'armen.step' });
    expect(checkUsername('_name_', EMPTY_LISTS)).toEqual({ ok: true, value: '_name_' });
    expect(checkUsername('1234', EMPTY_LISTS)).toEqual({ ok: true, value: '1234' });
    expect(checkUsername('___', EMPTY_LISTS)).toEqual({ ok: true, value: '___' });
    expect(checkUsername('a'.repeat(USERNAME_MAX_LENGTH), EMPTY_LISTS)).toEqual({
      ok: true,
      value: 'a'.repeat(USERNAME_MAX_LENGTH),
    });
  });

  it('D19: rejects names shorter than 3 or longer than 20 characters', () => {
    for (const bad of ['', 'a', 'ab', 'a'.repeat(USERNAME_MAX_LENGTH + 1)]) {
      expect(checkUsername(bad, EMPTY_LISTS)).toEqual({ ok: false, error: 'length' });
    }
    expect(USERNAME_MIN_LENGTH).toBe(3);
    expect(USERNAME_MAX_LENGTH).toBe(20);
  });

  it('D19: rejects disallowed characters including spaces, punctuation, and non-Latin scripts', () => {
    for (const bad of [
      'da vid',
      'david!',
      'david@am',
      'david-1',
      'Դավիթ',
      'Давид',
      'david😊',
      ' david',
    ]) {
      expect(checkUsername(bad, EMPTY_LISTS)).toEqual({ ok: false, error: 'characters' });
    }
  });

  it('D19, D74: rejects leading, trailing, or consecutive dots', () => {
    for (const bad of ['.david', 'david.', '.david.', 'da..vid', '...']) {
      expect(checkUsername(bad, EMPTY_LISTS)).toEqual({ ok: false, error: 'dots' });
    }
  });

  it('D19: property — every generated valid ASCII username without list hits is accepted', () => {
    const coreChar = fc.constantFrom(
      ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'.split(''),
    );
    const validName = fc
      .array(coreChar, { minLength: 3, maxLength: 20 })
      .map((chars) => chars.join(''));
    fc.assert(
      fc.property(validName, (name) => {
        expect(checkUsername(name, EMPTY_LISTS)).toEqual({ ok: true, value: name });
      }),
    );
  });
});

describe('R37, D19: offensive and reserved word checks', () => {
  it('R37: rejects offensive words regardless of case, separators, digits, or leetspeak', () => {
    for (const bad of [
      'fuck',
      'FUCK',
      'f.u.c.k',
      'f_u_c_k',
      'my_fuck_name',
      'fuuuuck',
      'sh1t',
      'sh1t_user',
      'bozi_123',
      'Blyat99',
      'b1yat',
      'ass',
      'my_ass',
      'ass123',
    ]) {
      expect(checkUsername(bad, SAMPLE_LISTS)).toEqual({ ok: false, error: 'offensive' });
    }
  });

  it('D19: rejects reserved words regardless of case, separators, or trailing digits', () => {
    for (const bad of [
      'admin',
      'Admin',
      'ad.min',
      'admin_team',
      'admin123',
      'support',
      'official_app',
      'bible.steps',
      'Bible_Steps',
      'biblesteps2026',
      'church',
      'my_church',
      '4dm1n',
    ]) {
      expect(checkUsername(bad, SAMPLE_LISTS)).toEqual({ ok: false, error: 'reserved' });
    }
  });

  it('R37: avoids false positives on ordinary words containing short blocked words', () => {
    for (const good of ['class', 'cassie', 'classic_2026', 'badminton', 'hello_world']) {
      expect(checkUsername(good, SAMPLE_LISTS)).toEqual({ ok: true, value: good });
    }
  });

  it('R37, D19: shipped lists refuse offensive names in English, Armenian, and Russian', () => {
    // English
    expect(checkUsername('fuck_you', SHIPPED_LISTS)).toEqual({ ok: false, error: 'offensive' });
    expect(checkUsername('bitch99', SHIPPED_LISTS)).toEqual({ ok: false, error: 'offensive' });
    // Eastern Armenian (Latin spellings)
    expect(checkUsername('bozi_txa', SHIPPED_LISTS)).toEqual({ ok: false, error: 'offensive' });
    expect(checkUsername('qunem', SHIPPED_LISTS)).toEqual({ ok: false, error: 'offensive' });
    // Russian (Latin spellings)
    expect(checkUsername('blyat_1', SHIPPED_LISTS)).toEqual({ ok: false, error: 'offensive' });
    expect(checkUsername('pizdec', SHIPPED_LISTS)).toEqual({ ok: false, error: 'offensive' });
  });

  it('D19: shipped lists refuse reserved names in English, Armenian, and Russian', () => {
    // System & app
    expect(checkUsername('admin', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('support', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('official', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('bible.steps', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    // Church names (English, Armenian Latin, Russian Latin)
    expect(checkUsername('apostolic', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('etchmiadzin', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('ekexeci', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('tserkov', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
    expect(checkUsername('pravoslavie', SHIPPED_LISTS)).toEqual({ ok: false, error: 'reserved' });
  });

  it('R37: shipped lists accept common Armenian, Russian, and English names without false positives', () => {
    const everydayNames = [
      'David',
      'Armen',
      'Ani_2026',
      'Sara.am',
      'Lilit',
      'Narek',
      'Tigran',
      'Mariam',
      'Artur',
      'Hayk',
      'Anna',
      'Sergey',
      'Dmitry',
      'Natasha',
      'Shushan',
      'Hrach',
      'Vardan',
      'Gevorg',
      'Lusine',
      'Grigor',
      'Mikayel',
      'Hovhannes',
      'Ararat',
      'Yerevan',
      'class_2026',
      'grace.note',
      'hello_world',
      'psalm_reader',
      'morning.lamp',
    ];
    for (const name of everydayNames) {
      expect(checkUsername(name, SHIPPED_LISTS)).toEqual({ ok: true, value: name });
    }
  });

  it('R37: handles empty and whitespace-only entries in word lists safely', () => {
    const messy: UsernameLists = {
      offensive: { en: ['', '   ', 'badword'], hy: ['   '] },
      reserved: { system: ['', 'admin'] },
    };
    expect(checkUsername('david', messy)).toEqual({ ok: true, value: 'david' });
    expect(checkUsername('badword', messy)).toEqual({ ok: false, error: 'offensive' });
    expect(checkUsername('admin', messy)).toEqual({ ok: false, error: 'reserved' });
  });
});

describe('R37: the word lists the database uses for renames (D80)', () => {
  it('R37, D80: gives each list normalised as checkUsername reads it, unique and sorted', () => {
    const words = usernameWords({
      offensive: { en: ['Bad.Word', 'bad_word', ' ', 'ZZZZ'], ru: ['a-b c'] },
      reserved: ['Admin', 'admin', 'sup.port'],
    });
    expect(words).toEqual({ offensive: ['abc', 'badword', 'zzzz'], reserved: ['admin', 'support'] });
  });

  it('R37, D80: a name a normalised list refuses is refused by the raw list too, and the same way', () => {
    const normalised = usernameWords(SHIPPED_LISTS);
    for (const name of ['admin', 'Supp0rt_1', 'biblesteps', 'mary.ann', 'armen_2026']) {
      expect(checkUsername(name, normalised)).toEqual(checkUsername(name, SHIPPED_LISTS));
    }
  });
});
