import type { AudioSettings } from '@/audio/AudioSettings'
import type { YouPlay } from '@/core/play/YouPlay'
import type { PlayerSettings } from '@/core/settings/PlayerSettings'

/** The persisted Audio settings in the shape the scheduler takes (decision 61). */
export function toAudioSettings(
  audio: PlayerSettings['audio'],
  youPlay: YouPlay = 'none',
): AudioSettings {
  return {
    master: audio.master,
    hands: {
      right: { volume: audio.rightVolume, audio: audio.rightAudio },
      left: { volume: audio.leftVolume, audio: audio.leftAudio },
    },
    youPlay,
    quietLevel: audio.quietLevel,
    metronome: { mode: audio.metronomeMode, volume: audio.metronomeVolume },
  }
}
