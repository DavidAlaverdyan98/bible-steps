import { randomUUID } from 'expo-crypto';

/** A new random UUID v4, e.g. a result's clientResultId (D13). */
export function newId(): string {
  return randomUUID();
}
