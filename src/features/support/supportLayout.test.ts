import { amountColumns, priceEm } from './AmountChoice';
import { fakeOffers } from './fakeSupportSource';
import { PICTURE_WIDTH, perksStacked } from './SupportNotes';

/* D92: the support screen's layout at 320 and 360 dp wide and at 200% text. The screen has 16 dp
   padding each side and a card 16 dp more, so the amount grid is 288 or 328 wide and the thank-you
   card's inside is 256 or 296 wide. */

const GRID = { 320: 288, 360: 328 } as const;
const CARD = { 320: 256, 360: 296 } as const;
const labels = (prices: 'usd' | 'long', kind: 'monthly' | 'once') =>
  fakeOffers(prices)[kind].map((o) => o.label);

describe('support layout (D92)', () => {
  it('D92: monthly is two rows of four and once two rows of three where the prices fit', () => {
    expect(amountColumns(4, GRID[320], labels('usd', 'monthly'), 1)).toBe(4);
    expect(amountColumns(4, GRID[360], labels('usd', 'monthly'), 1)).toBe(4);
    expect(amountColumns(3, GRID[360], labels('usd', 'once'), 1)).toBe(3);
  });

  it('D92: a price that would not fit gets fewer columns, never a cut price', () => {
    // "$999.99" is too wide for three tiles at 320 dp.
    expect(amountColumns(3, GRID[320], labels('usd', 'once'), 1)).toBe(2);
    // 200% text.
    expect(amountColumns(4, GRID[320], labels('usd', 'monthly'), 2)).toBe(2);
    expect(amountColumns(4, GRID[360], labels('usd', 'monthly'), 2)).toBe(2);
    expect(amountColumns(3, GRID[360], labels('usd', 'once'), 2)).toBe(1);
    // Long prices ("AMD 195,000").
    expect(amountColumns(4, GRID[360], labels('long', 'monthly'), 1)).toBe(2);
    expect(amountColumns(4, GRID[320], labels('long', 'monthly'), 1)).toBe(1);
    expect(amountColumns(4, GRID[320], labels('long', 'monthly'), 2)).toBe(1);
  });

  it('D92: every chosen column count leaves room for the widest price', () => {
    for (const prices of ['usd', 'long'] as const) {
      for (const kind of ['monthly', 'once'] as const) {
        for (const width of [GRID[320], GRID[360]]) {
          for (const scale of [1, 1.5, 2]) {
            const cols = amountColumns(
              kind === 'monthly' ? 4 : 3,
              width,
              labels(prices, kind),
              scale,
            );
            const tile = (width - (cols - 1) * 8) / cols;
            const widest = Math.max(...labels(prices, kind).map(priceEm)) * 21 * scale;
            if (cols > 1) expect(tile - 12).toBeGreaterThanOrEqual(widest);
          }
        }
      }
    }
  });

  it('D92: the three lamps are exactly as wide as the picture column', () => {
    // Three 48 dp lamps, each tucked 12 dp behind the one before.
    expect(PICTURE_WIDTH).toBe(3 * 48 - 2 * 12);
  });

  it('D92: the thank-you card puts pictures beside the text when it fits, above it when not', () => {
    expect(perksStacked(CARD[360], 1)).toBe(false);
    expect(perksStacked(CARD[320], 1)).toBe(true);
    expect(perksStacked(CARD[360], 2)).toBe(true);
    expect(perksStacked(CARD[320], 2)).toBe(true);
  });
});
