import { revealScroll, unionOf } from './reveal';

/** The scroll area from 100 to 700; the sheet's top at 450. */
const view = { top: 100, bottom: 700 };
const sheetTop = 450;

describe('S08: answers stay visible above the feedback sheet', () => {
  it('S08: answers already in the free space: no scroll', () => {
    expect(revealScroll({ top: 200, bottom: 400 }, view, sheetTop, 10)).toEqual({
      delta: 0,
      fits: true,
    });
  });

  it('S08: answers under the sheet scroll up just enough', () => {
    expect(revealScroll({ top: 380, bottom: 560 }, view, sheetTop, 10)).toEqual({
      delta: 120,
      fits: true,
    });
  });

  it('S08: answers above the scroll area scroll down to its top', () => {
    expect(revealScroll({ top: 40, bottom: 120 }, view, sheetTop, 10)).toEqual({
      delta: -70,
      fits: true,
    });
  });

  it('S08: answers taller than the free space show their start and do not fit', () => {
    expect(revealScroll({ top: 300, bottom: 700 }, view, sheetTop, 10)).toEqual({
      delta: 190,
      fits: false,
    });
  });

  it('S08: a sheet below the scroll area leaves all of it free', () => {
    expect(revealScroll({ top: 600, bottom: 690 }, view, 900, 10)).toEqual({
      delta: 0,
      fits: true,
    });
  });

  it('S08: the union of the chosen and the right answer', () => {
    expect(
      unionOf([
        { top: 300, bottom: 360 },
        { top: 120, bottom: 180 },
      ]),
    ).toEqual({ top: 120, bottom: 360 });
    expect(unionOf([])).toBeNull();
  });
});
