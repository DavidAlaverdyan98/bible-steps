import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { Text, type TextProps } from './Text';
import { motion } from './tokens';

export type CountUpProps = Omit<TextProps, 'children'> & {
  to: number;
  /** The text for a number, e.g. "+4 minutes". */
  format: (n: number) => string;
};

/** A number counting up from 0 ("+4" on Lesson complete). Shows the end at once with reduce motion. */
export function CountUp({ to, format, ...textProps }: CountUpProps) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion || to <= 0 ? to : 0);
  useEffect(() => {
    if (reduceMotion || to <= 0) return;
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      setShown(n);
      if (n >= to) clearInterval(id);
    }, motion.lessonComplete / to);
    return () => clearInterval(id);
  }, [to, reduceMotion]);
  // Screen readers hear the final value once, not every step.
  return (
    <Text {...textProps} accessibilityLabel={format(to)}>
      {format(reduceMotion ? to : shown)}
    </Text>
  );
}
