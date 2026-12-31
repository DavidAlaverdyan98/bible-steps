import { roadSizes } from '@/ui/tokens';
import { roadFade, roadStops, roadWidth, treeOf } from './roadGeometry';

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

describe('S05 one road width', () => {
  it('is the track plus a rim on each side, the same for every piece', () => {
    expect(roadWidth.fill).toBe(roadSizes.track);
    expect(roadWidth.edge).toBe(roadSizes.track + 2 * roadSizes.rim);
    // The lit road fades in below the hero, inside the lamp row.
    expect(88 / 2 + roadFade).toBeLessThan(88);
  });
});

describe('D85 trees by day', () => {
  it('vary a little per lamp, stay the same on every render, and keep away from the road', () => {
    for (const width of [320, 360, 412]) {
      const stops = roadStops(8, width, 88);
      const trees = stops.map((stop, i) => treeOf(3, i + 1, stop.x, width, 88));
      expect(stops.map((stop, i) => treeOf(3, i + 1, stop.x, width, 88))).toEqual(trees);
      // Not a straight column: places and sizes differ between lamps.
      expect(new Set(trees.map((t) => Math.round(t.y))).size).toBeGreaterThan(2);
      expect(new Set(trees.map((t) => t.scale.toFixed(2))).size).toBeGreaterThan(2);
      trees.forEach((tree, i) => {
        const stop = stops[i]!;
        expect(tree.scale).toBeGreaterThanOrEqual(0.8);
        expect(tree.scale).toBeLessThanOrEqual(1.15);
        // The canopy (11 wide at scale 1) stays on screen and clear of the road on this row.
        const canopy = 11 * tree.scale;
        expect(tree.x - canopy).toBeGreaterThan(0);
        expect(tree.x + canopy).toBeLessThan(width);
        const road = [stop.x, stop.top, stop.bottom];
        const near = Math.min(...road.map((x) => Math.abs(x - tree.x)));
        expect(near).toBeGreaterThan(roadWidth.edge / 2 + canopy);
        // Trunk and canopy stay inside the row.
        expect(tree.y - (2 + 7) * tree.scale).toBeGreaterThan(0);
        expect(tree.y + 12 * tree.scale).toBeLessThan(88);
      });
    }
    // Another level puts its trees elsewhere.
    expect(treeOf(4, 1, 160, 320, 88)).not.toEqual(treeOf(3, 1, 160, 320, 88));
  });
});
