// One definition for the whole app; it lives in src/domain because domain code may only import
// from src/domain.
export { err, ok, type Result } from '@/domain/result.ts';
