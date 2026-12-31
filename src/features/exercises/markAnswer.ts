import type { HostInstance } from 'react-native';

/**
 * S08: marks a part of an exercise that must stay in view above the feedback sheet after Check
 * (the answer chosen, the right one, the pairs or the order built), by a stable id.
 */
export type MarkAnswer = (id: string) => (view: HostInstance | null) => void;
