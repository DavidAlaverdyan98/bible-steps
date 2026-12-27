/**
 * D94: how wide each tab is, and how big all tab labels are, so every label stays on one line.
 *
 * Each tab needs room for its pill (and a touch target) or its label, whichever is wider, plus its
 * side padding. When the needs fit the bar, every label keeps its size and the free space is
 * shared equally. When they don't, every label shrinks by the same factor until they fit.
 */
export type TabFitInput = {
  /** The bar's width for tabs, in dp. */
  available: number;
  /** Each label's measured one-line width at full size, in dp (text scaling already applied). */
  labelWidths: readonly number[];
  /** The narrowest a tab's content may be: the pill, and at least a touch target. */
  minContent: number;
  /** Padding on each side of a tab. */
  padding: number;
  /** Room added to each label for rounding and kerning. */
  slack: number;
};

export type TabFit = {
  /** One factor for every label's font size: 1, or less when the labels don't fit. */
  scale: number;
  /** Each tab's width, in order. They add up to `available` when the content fits. */
  widths: number[];
  /** Each tab's room for its label (its width without padding). */
  inner: number[];
};

function contents(input: TabFitInput, scale: number) {
  return input.labelWidths.map((w) => Math.max(input.minContent, w * scale + input.slack));
}

function need(input: TabFitInput, scale: number) {
  return contents(input, scale).reduce((sum, c) => sum + c + 2 * input.padding, 0);
}

export function fitTabs(input: TabFitInput): TabFit {
  let scale = 1;
  if (need(input, 1) > input.available) {
    // need() grows with the scale, so a binary search finds the largest scale that fits.
    let low = 0;
    let high = 1;
    for (let i = 0; i < 30; i += 1) {
      const mid = (low + high) / 2;
      if (need(input, mid) <= input.available) low = mid;
      else high = mid;
    }
    // Rounded down, so the label drawn at this size is never wider than what fitted.
    scale = Math.floor(low * 1000) / 1000;
  }
  const inner = contents(input, scale);
  const count = Math.max(1, input.labelWidths.length);
  const share = Math.max(0, input.available - need(input, scale)) / count;
  return {
    scale,
    inner: inner.map((c) => c + share),
    widths: inner.map((c) => c + 2 * input.padding + share),
  };
}
