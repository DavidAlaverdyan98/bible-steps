import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { create } from 'zustand';

import { moments } from '@/lib/moments';
import { useHeroActive } from '@/ui/hero/useHeroActive';
import { motion } from '@/ui/tokens';
import type { RoadRow } from './roadRows';

type Sunrise = { courseId: string; level: number };
// Only a first local finish requests this. Hydration and sync never replay celebrations.
export const useRoadReveal = create<{ pending: Sunrise | null }>(() => ({ pending: null }));

export function useRevealRows(courseId: string | undefined, rows: RoadRow[]) {
  const pending = useRoadReveal((s) => s.pending);
  const active = useHeroActive();
  const reduced = useReducedMotion();
  const [revealing, setRevealing] = useState<Sunrise | null>(null);
  const boundary =
    pending && pending.courseId === courseId
      ? rows.findIndex((r) => r.kind === 'level' && r.level === pending.level && r.complete)
      : -1;
  const rising = boundary > 0 && !reduced;
  useEffect(() => {
    if (!pending || !active || pending.courseId !== courseId || boundary < 0) return;
    const reveal = () => {
      if (useRoadReveal.getState().pending !== pending) return;
      if (boundary > 0) moments.unlock();
      setRevealing(pending);
      useRoadReveal.setState({ pending: null });
    };
    if (!rising) return reveal();
    const timer = setTimeout(reveal, motion.progress);
    return () => clearTimeout(timer);
  }, [active, pending, courseId, boundary, rising]);
  useEffect(() => {
    if (!revealing) return;
    const timer = setTimeout(() => setRevealing(null), motion.banner);
    return () => clearTimeout(timer);
  }, [revealing]);
  return {
    rows: rising ? rows.slice(boundary) : rows,
    rising: rising && active,
    revealing: !!revealing,
    animate: !!revealing && !reduced,
  };
}
