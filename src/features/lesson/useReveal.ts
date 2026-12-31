import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostInstance, ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { SheetCover } from '@/ui/Sheet';

import type { MarkAnswer } from '../exercises/markAnswer';
import { revealScroll, unionOf, type Span } from './reveal';

type Measurable = {
  measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};
const spanOf = (view: Measurable) =>
  new Promise<Span>((resolve) =>
    view.measureInWindow((_x, y, _w, h) => resolve({ top: y, bottom: y + h })),
  );

/**
 * S08: after Check the exercise stays scrollable under the sheet, with room at the bottom as tall as
 * the sheet, and scrolls by itself so the answer chosen and the right one sit above it. `fits` is
 * false when they can't both be seen there; the sheet then says them in words.
 */
export function useReveal(checked: boolean) {
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const parts = useRef(new Map<string, HostInstance>());
  const refs = useRef(new Map<string, (view: HostInstance | null) => void>());
  const [cover, setCover] = useState<SheetCover | null>(null);
  const [fits, setFits] = useState(true);
  const revealed = useRef(false);

  const markAnswer = useCallback<MarkAnswer>((id) => {
    let ref = refs.current.get(id);
    if (!ref) {
      ref = (view) => {
        if (view) parts.current.set(id, view);
        else parts.current.delete(id);
      };
      refs.current.set(id, ref);
    }
    return ref;
  }, []);

  useEffect(() => {
    if (!checked || cover === null || revealed.current) return;
    // One frame later the room at the bottom is laid out, so the scroll can reach the answers.
    const frame = requestAnimationFrame(() => {
      const scroll = scrollRef.current;
      const answers = [...parts.current.values()];
      if (!scroll || answers.length === 0 || revealed.current) return;
      revealed.current = true;
      void Promise.all([spanOf(scroll), ...answers.map(spanOf)]).then(([view, ...spans]) => {
        const union = unionOf(spans);
        if (!view || !union) return;
        const reveal = revealScroll(union, view, cover.top);
        setFits(reveal.fits);
        if (reveal.delta !== 0) {
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollY.current + reveal.delta),
            animated: !reduceMotion,
          });
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [checked, cover, reduceMotion]);

  return {
    scrollRef,
    onScroll: (y: number) => {
      scrollY.current = y;
    },
    markAnswer,
    onCover: setCover,
    room: checked && cover ? cover.height : 0,
    fits,
  };
}
