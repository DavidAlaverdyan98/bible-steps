import { createAudioPlayer, setAudioModeAsync, type AudioMode, type AudioSource } from 'expo-audio';

/* Short UI and celebration sound effects (D37, D73). Each file is loaded once and reused; every
   call to play comes only from src/lib/moments.ts, never from screens directly. */

export const SOUND_NAMES = [
  'tap',
  'correct',
  'wrong',
  'lessonComplete',
  'streak',
  'levelComplete',
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

/** Follow the phone's silent/vibrate switch and never pause background music or podcasts. */
export const SOUND_AUDIO_MODE: Partial<AudioMode> = {
  playsInSilentMode: false,
  interruptionMode: 'mixWithOthers',
  shouldPlayInBackground: false,
  allowsRecording: false,
  shouldRouteThroughEarpiece: false,
};

export type SoundPlayer = {
  seekTo: (seconds: number) => Promise<void>;
  play: () => void;
  remove: () => void;
};

export type SoundBackend = {
  setAudioMode: (mode: Partial<AudioMode>) => Promise<void>;
  createPlayer: (source: AudioSource) => SoundPlayer;
};

export type SoundBank = {
  /** Configures the audio session and creates one player per sound, at most once. */
  prepare: () => void;
  /** Replays the named sound from the start. Fails quietly if the audio system is unavailable. */
  play: (name: SoundName) => void;
};

const SOURCES: Record<SoundName, AudioSource> = {
  tap: require('../../assets/sounds/tap.mp3') as AudioSource,
  correct: require('../../assets/sounds/correct.mp3') as AudioSource,
  wrong: require('../../assets/sounds/wrong.mp3') as AudioSource,
  lessonComplete: require('../../assets/sounds/lesson-complete.mp3') as AudioSource,
  streak: require('../../assets/sounds/streak.mp3') as AudioSource,
  levelComplete: require('../../assets/sounds/level-complete.mp3') as AudioSource,
};

const quiet = (p: Promise<unknown>) => void p.catch(() => undefined);

export function createSoundBank(
  backend: SoundBackend,
  sources: Record<SoundName, AudioSource> = SOURCES,
): SoundBank {
  let prepared = false;
  const players = new Map<SoundName, SoundPlayer>();

  const prepare = () => {
    if (prepared) return;
    prepared = true;
    try {
      quiet(backend.setAudioMode(SOUND_AUDIO_MODE));
    } catch {
      // Ignore platforms without an audio session (web, headless tests).
    }
    for (const name of SOUND_NAMES) {
      try {
        players.set(name, backend.createPlayer(sources[name]));
      } catch {
        // One broken sound never stops the others or the lesson.
      }
    }
  };

  const play = (name: SoundName) => {
    prepare();
    const player = players.get(name);
    if (!player) return;
    try {
      quiet(
        player.seekTo(0).then(() => {
          try {
            player.play();
          } catch {
            // Audio unavailable.
          }
        }),
      );
    } catch {
      // Audio unavailable.
    }
  };

  return { prepare, play };
}

const expoBackend: SoundBackend = {
  setAudioMode: (mode) => setAudioModeAsync(mode),
  createPlayer: (source) =>
    createAudioPlayer(source, { keepAudioSessionActive: false, allowsExternalPlayback: false }),
};

const bank = createSoundBank(expoBackend);

/** Preloads the six sound players once (called from the root layout after startup). */
export const prepareSounds = (): void => bank.prepare();

/** The app's sound output, wired into src/lib/moments.ts (D37). */
export const expoSounds = {
  play: (name: SoundName): void => bank.play(name),
};
