import { Group } from 'three'

import type { PlayerSettings } from '@/core/settings/PlayerSettings'

import type { GlowTwin } from '../GlowTwin'
import type { KeyBody } from '../model/KeyBody'
import { keyLayout } from '../model/keyLayout'
import { KEYBOARD } from '../model/KEYBOARD'
import type { KeyState } from '../model/KeyState'
import {
  type EffectKnobs,
  flashSpawn,
  type OnsetEffect,
  onsetSpawns,
  SUSTAIN_RATE,
  sustainSpawn,
} from '../model/particleSpawns'
import type { TimeUniforms } from '../TimeUniforms'
import { NoteColors } from '../NoteColors'
import { HeldGlow } from './HeldGlow'
import { type Emission, ParticleSystem } from './ParticleSystem'

type Effects = PlayerSettings['effects']

const ONSET_EFFECTS: readonly OnsetEffect[] = [
  'sparks',
  'scalingSparks',
  'flame',
  'explosion',
  'glitter',
]

const NO_KEYS: ReadonlySet<number> = new Set()

/** Smoke blends differently, so it has its own, smaller pool. */
const SMOKE_SHARE = 0.25

function knobs(e: Effects, prefix: OnsetEffect | 'sustain'): EffectKnobs {
  return {
    size: e[`${prefix}Size`],
    count: e[`${prefix}Count`],
    lifetime: e[`${prefix}Lifetime`],
    spread: e[`${prefix}Spread`],
  }
}

/**
 * Everything at the now line (brief decision 117): onset effects and sustain particles from GPU
 * particle pools sized by the quality level's budget, and the milestone 8 held glow.
 */
export class NowLineEffects {
  readonly group = new Group()
  private readonly particles: ParticleSystem
  private readonly smoke: ParticleSystem
  private readonly held = new HeldGlow()
  /** Note colours of particles and the held glow (the engine's shared palette). */
  private noteColors = new NoteColors()
  private readonly keyTop = new Float32Array(88)
  /** Fractional particles owed to each held key (sustain spawning at a rate). */
  private readonly owed = new Float32Array(88)
  /** Random source for spawns; seeded in capture mode so test captures repeat exactly. */
  private random: () => number = Math.random

  constructor(time: TimeUniforms, budget: number) {
    this.particles = new ParticleSystem(budget, time, false)
    this.smoke = new ParticleSystem(smokeCapacity(budget), time, true)
    keyLayout().forEach((key, i) => (this.keyTop[i] = key.raised))
    this.group.add(this.held.points, this.smoke.mesh, this.particles.mesh)
  }

  setBudget(budget: number): void {
    this.particles.setCapacity(budget)
    this.smoke.setCapacity(smokeCapacity(budget))
  }

  setScale(scale: number): void {
    this.held.setScale(scale)
  }

  setKeyTops(bodies: readonly KeyBody[]): void {
    bodies.forEach((body, i) => (this.keyTop[i] = body.top))
    this.held.setKeyTops(bodies)
  }

  /** The effects of one onset; `scale` comes from the note's velocity. */
  onset(midi: number, scale: number, effects: Effects, reducedMotion: boolean): void {
    const index = midi - KEYBOARD.lowest
    const key = keyLayout()[index]
    if (key === undefined) return
    const at = this.emissionPoint(index, key.x + key.width / 2, midi)
    const out: Emission[] = []
    if (reducedMotion) {
      // One still flash per onset, if any onset effect is on (decision 54).
      if (ONSET_EFFECTS.some((e) => effects[e])) {
        out.push({ ...at, spawn: flashSpawn(scale, knobs(effects, 'sparks')) })
      }
    } else {
      for (const effect of ONSET_EFFECTS) {
        if (!effects[effect]) continue
        for (const spawn of onsetSpawns(
          effect,
          key.width,
          knobs(effects, effect),
          scale,
          this.random,
        )) {
          out.push({ ...at, spawn })
        }
      }
    }
    this.particles.emit(out)
  }

  /**
   * Sustain particles and the held glow for this frame. `moving` is false while paused: held
   * keys stop spawning and the held glow stops pulsing, so a paused frame settles (brief
   * decision 119); particles already in flight finish on the wall clock. `held`: the keys the
   * player holds on their own keyboard, when those make effects; they go on while paused.
   */
  update(
    dt: number,
    states: readonly KeyState[],
    effects: Effects,
    scaleOf: (velocity: number) => number,
    reducedMotion: boolean,
    moving = true,
    held: ReadonlySet<number> = NO_KEYS,
  ): void {
    const sustain = effects.sustain
    this.held.points.visible = sustain === 'glow'
    const live = moving || held.size > 0
    if (sustain === 'glow') this.held.update(dt, states, scaleOf, reducedMotion, live)
    if (sustain === 'glow' || sustain === 'none' || reducedMotion || !live) {
      this.owed.fill(0)
      return
    }
    const rate = SUSTAIN_RATE[sustain] * effects.sustainCount
    const k = knobs(effects, 'sustain')
    const out: Emission[] = []
    const keys = keyLayout()
    const step = Math.min(dt, 0.1)
    states.forEach((state, i) => {
      if (!state.sounding || !(moving || held.has(i))) {
        this.owed[i] = 0
        return
      }
      const key = keys[i]
      if (key === undefined) return
      let owed = (this.owed[i] as number) + rate * step
      const scale = scaleOf(state.velocity)
      const at = this.emissionPoint(i, key.x + key.width / 2, key.midi)
      while (owed >= 1) {
        out.push({ ...at, spawn: sustainSpawn(sustain, key.width, k, scale, this.random) })
        owed -= 1
      }
      this.owed[i] = owed
    })
    if (sustain === 'smoke') this.smoke.emit(out)
    else this.particles.emit(out)
  }

  /** Something still moves with the transport paused: particles in flight, a glow fading out. */
  get busy(): boolean {
    const held = this.held.points.visible && this.held.busy
    return held || this.particles.busy || this.smoke.busy
  }

  /** The additive pool's glow twin (the smoke pool doesn't bloom). */
  get twins(): readonly GlowTwin[] {
    return this.particles.twin === null ? [] : [this.particles.twin]
  }

  /** Test seam: one random source for every spawn (capture mode seeds it). */
  setRandom(random: () => number): void {
    this.random = random
    this.particles.random = random
    this.smoke.random = random
  }

  /** Both pools' particle counts (capture mode's budget check). */
  particleStats() {
    return { particles: this.particles.stats(), smoke: this.smoke.stats() }
  }

  resetParticleStats(): void {
    this.particles.resetStats()
    this.smoke.resetStats()
  }

  /** Repeatable frames (capture): no effect remembers what ran before. */
  restart(): void {
    this.particles.restart()
    this.smoke.restart()
    this.held.resetClock()
  }

  clear(): void {
    this.particles.clear()
    this.smoke.clear()
    this.held.clear()
    this.owed.fill(0)
  }

  /** Uses the shared note colours: new particles take them; the held glow is recoloured. */
  recolor(colors: NoteColors): void {
    this.noteColors = colors
    this.held.recolor(colors)
  }

  dispose(): void {
    this.particles.dispose()
    this.smoke.dispose()
    this.held.dispose()
  }

  private emissionPoint(index: number, x: number, midi: number) {
    return {
      x,
      y: this.keyTop[index] as number,
      z: -KEYBOARD.whiteLength,
      color: this.noteColors.at(midi % 12),
    }
  }
}

function smokeCapacity(budget: number): number {
  return Math.max(64, Math.round(budget * SMOKE_SHARE))
}
