import type { AudioSource } from 'expo-audio';

import {
  createSoundBank,
  SOUND_AUDIO_MODE,
  SOUND_NAMES,
  type SoundBackend,
  type SoundName,
  type SoundPlayer,
} from './sounds';

const fakeSources = Object.fromEntries(SOUND_NAMES.map((name, i) => [name, i + 1])) as Record<
  SoundName,
  AudioSource
>;

function fakeBackend() {
  const players = new Map<AudioSource, jest.Mocked<SoundPlayer>>();
  const setAudioMode = jest.fn(() => Promise.resolve());
  const createPlayer = jest.fn((source: AudioSource) => {
    const player: jest.Mocked<SoundPlayer> = {
      seekTo: jest.fn((_seconds: number) => Promise.resolve()),
      play: jest.fn(),
      remove: jest.fn(),
    };
    players.set(source, player);
    return player;
  });
  const backend: SoundBackend = { setAudioMode, createPlayer };
  return { backend, players, setAudioMode, createPlayer };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('sounds', () => {
  it('D37: loads each sound once and configures audio to follow the silent switch and mix', () => {
    const { backend, setAudioMode, createPlayer } = fakeBackend();
    const bank = createSoundBank(backend, fakeSources);

    bank.prepare();
    bank.prepare();

    expect(setAudioMode).toHaveBeenCalledTimes(1);
    expect(setAudioMode).toHaveBeenCalledWith(SOUND_AUDIO_MODE);
    expect(SOUND_AUDIO_MODE.playsInSilentMode).toBe(false);
    expect(SOUND_AUDIO_MODE.interruptionMode).toBe('mixWithOthers');
    expect(createPlayer).toHaveBeenCalledTimes(SOUND_NAMES.length);
  });

  it('D37: replays from the start without creating new players', async () => {
    const { backend, players, createPlayer } = fakeBackend();
    const bank = createSoundBank(backend, fakeSources);

    bank.play('correct');
    bank.play('correct');
    await flush();

    expect(createPlayer).toHaveBeenCalledTimes(SOUND_NAMES.length);
    const correct = players.get(fakeSources.correct);
    expect(correct?.seekTo).toHaveBeenCalledTimes(2);
    expect(correct?.seekTo).toHaveBeenCalledWith(0);
    expect(correct?.play).toHaveBeenCalledTimes(2);
  });

  it('fails quietly when audio mode, player creation or playback throws', async () => {
    const backend: SoundBackend = {
      setAudioMode: () => Promise.reject(new Error('no audio')),
      createPlayer: (source) => {
        if (source === fakeSources.tap) throw new Error('bad file');
        return {
          seekTo: () => Promise.reject(new Error('seek failed')),
          play: () => {
            throw new Error('play failed');
          },
          remove: () => {},
        };
      },
    };
    const bank = createSoundBank(backend, fakeSources);
    expect(() => {
      bank.prepare();
      bank.play('tap');
      bank.play('wrong');
    }).not.toThrow();
    await flush();
  });
});
