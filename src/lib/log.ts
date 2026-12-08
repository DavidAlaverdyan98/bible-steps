/* The app's only door to the console (AGENTS.md: no console.log in committed code). Never pass
   emails, usernames, answers or reflections to it (AGENTS.md #5). */

type Level = 'debug' | 'info' | 'warn' | 'error';
type Sink = Pick<Console, Level>;
export type Logger = Record<Level, (message: string, ...details: unknown[]) => void>;

/** A logger that writes to `sink` only when `enabled`. */
export function createLogger(enabled: boolean, sink: Sink = console): Logger {
  const write =
    (level: Level) =>
    (message: string, ...details: unknown[]) => {
      if (enabled) sink[level](message, ...details);
    };
  return { debug: write('debug'), info: write('info'), warn: write('warn'), error: write('error') };
}

/** Writes in development, silent in production builds. */
export const log: Logger = createLogger(__DEV__);
