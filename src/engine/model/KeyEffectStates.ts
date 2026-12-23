import { keyLayout } from './keyLayout'
import type { KeyState } from './KeyState'

/** "Key effects from" (milestone 17): the song's notes, the player's own, or either. */
export type KeyEffectSource = 'song' | 'mine' | 'both'

/** A press on the player's MIDI keyboard since the last frame. */
export interface KeyPress {
  readonly midi: number
  readonly velocity: number
}

const NO_KEYS: ReadonlySet<number> = new Set()

/**
 * Which keys the look's effects take as sounding (milestone 17). What the keys themselves show (the
 * song's colour, the approach) always comes from the song; only the effects ask here.
 */
export class KeyEffectStates {
  source: KeyEffectSource = 'song'
  /** Velocity of each key the player holds, by key index. */
  private readonly down = new Map<number, number>()
  private presses: KeyPress[] = []
  private readonly heldKeys = new Set<number>()
  private readonly states: KeyState[] = keyLayout().map((key) => ({
    midi: key.midi,
    colorIndex: key.midi % 12,
    alpha: 0,
    sounding: false,
    velocity: 0,
  }))

  get song(): boolean {
    return this.source !== 'mine'
  }

  /** Keys the player holds that make effects: those go on while the song is paused. */
  get held(): ReadonlySet<number> {
    return this.source === 'song' ? NO_KEYS : this.heldKeys
  }

  press(index: number, velocity: number): void {
    const state = this.states[index]
    if (state === undefined) return
    this.down.set(index, velocity)
    this.heldKeys.add(index)
    if (this.source !== 'song') this.presses.push({ midi: state.midi, velocity })
  }

  release(index: number): void {
    this.down.delete(index)
    this.heldKeys.delete(index)
  }

  /** The player's presses since the last call. */
  takePresses(): readonly KeyPress[] {
    if (this.presses.length === 0) return this.presses
    const taken = this.presses
    this.presses = []
    return taken
  }

  /** `song` in key order; the same array while the effects follow the song. */
  from(song: readonly KeyState[]): readonly KeyState[] {
    if (this.source === 'song') return song
    this.states.forEach((state, i) => {
      const own = this.down.get(i)
      const theirs = this.source === 'both' ? song[i] : undefined
      state.sounding = own !== undefined || theirs?.sounding === true
      state.velocity = Math.max(own ?? 0, theirs?.sounding === true ? theirs.velocity : 0)
    })
    return this.states
  }
}
