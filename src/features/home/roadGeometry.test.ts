import { roadStops } from './roadGeometry';

describe('S05 road geometry', () => {
  it('supports empty, single and long levels and meets the sunrise in the centre', () => {
    expect(roadStops(0, 320, 88)).toEqual([]);
    for (const count of [1, 2, 5, 8, 101]) {
      const stops = roadStops(count, 320, 88);
      expect(stops).toHaveLength(count);
      expect(stops[0]?.bottom).toBe(160);
      expect(stops[count - 1]?.top).toBe(160);
      stops.forEach((stop, i) => {
        if (i > 0) expect(stop.bottom).toBe(stops[i - 1]?.top);
        expect(stop.x).toBeGreaterThanOrEqual(48);
        expect(stop.x).toBeLessThanOrEqual(272);
        expect(stop.ahead).toContain(`M ${stop.x} 44`);
        expect(stop.behind).toContain(`M ${stop.x} 44`);
      });
    }
  });

  it('winds to both sides and scales with the available width', () => {
    const narrow = roadStops(9, 280, 100);
    const wide = roadStops(9, 540, 100);
    expect(narrow[1]?.x).toBeLessThan(140);
    expect(narrow[3]?.x).toBeGreaterThan(140);
    expect(wide[3]!.x - 270).toBeGreaterThan(narrow[3]!.x - 140);
    expect(roadStops(9, 280, 100)).toEqual(narrow);
  });
});
