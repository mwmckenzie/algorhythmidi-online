import { Instrument, type NoteEvent, type Smplr, type SmplrPreset } from 'smplr'

import type { Hand } from '@/core/hands/Hand'
import type { CrossfadeCurve } from '@/core/playlists/CrossfadeCurve'
import { crossfadeGains } from '@/core/playlists/crossfadeGains'
import { OFFLINE_CACHES } from '@/core/offline/OFFLINE_CACHES'
import type { ScheduledNote } from '@/core/transport/ScheduledNote'

import type { AudioOutput } from './AudioOutput'
import { decodeLimit } from './decodeLimit'
import { firstPassPreset, presetSamples } from './firstPassPreset'
import type { OutputGains } from './OutputGains'
import type { PianoInstrument } from './PianoInstrument'
import type { SampleProgress } from './SampleProgress'
import { sampleFileName } from './sampleFileName'
import { sampleFormat } from './sampleFormat'
import type { SampleStage } from './SampleStage'
import { selfHostedPianoPreset } from './selfHostedPianoPreset'
import { TwoPassPiano } from './TwoPassPiano'

type Route = `${Hand}-${'normal' | 'preRoll'}`
/** A route on one of the two playlist decks (milestone 9.5: a crossfade fades one into the other). */
type DeckRoute = `${Route}:${0 | 1}`

/** A piano instrument from a preset and buffers already decoded; `repoint` swaps both in place. */
const Piano = Instrument<
  { readonly preset: SmplrPreset; readonly buffers: ReadonlyMap<string, AudioBuffer> },
  PianoInstrument<AudioBuffer>
>((_ctx, options, smplr) => ({
  ready: smplr.loadInstrument(options.preset, { buffers: new Map(options.buffers) }),
  extras: {
    // smplr swaps the matcher and buffers together once this resolves; voices already
    // sounding keep their own buffer, and stop by stopId still finds them.
    repoint: (preset, buffers) => smplr.loadInstrument(preset, { buffers: new Map(buffers) }),
  },
}))
type PianoVoice = Smplr & PianoInstrument<AudioBuffer>

const ROUTES: readonly Route[] = ['right-normal', 'left-normal', 'right-preRoll', 'left-preRoll']
const DECK_ROUTES: readonly DeckRoute[] = ROUTES.flatMap((r) => [`${r}:0`, `${r}:1`] as const)
const routeOf = (deckRoute: DeckRoute) => deckRoute.slice(0, -2) as Route
/** Curve points for a fade (setValueCurveAtTime). */
const FADE_POINTS = 64

/**
 * Generations let releaseAll() fade out everything sounding in ~30 ms while new notes start at
 * once on a fresh set of instruments. Three, round-robin, so a generation's release tails have
 * finished before it is reused even when resets come in quick succession (e.g. a tempo drag).
 */
const GENERATIONS = 3
const FADE_SEC = 0.03
/** Smooths gain changes so slider moves don't click. */
const GAIN_SMOOTHING_SEC = 0.015

interface Generation {
  readonly buses: Record<DeckRoute, GainNode>
  readonly pianos: Record<DeckRoute, PianoVoice>
}

interface Pending {
  readonly time: number
  readonly cancel: () => void
  /** Order of queueing, so the benchmark can tell what was queued before an action. */
  readonly seq: number
}

/**
 * Web Audio output: the self-hosted Splendid Grand Piano via smplr, plus a synthesized
 * metronome. smplr has no per-note destination, so each route (hand × normal/pre-roll) is
 * its own instrument. The samples load in two passes (milestone 14, TwoPassPiano): every
 * instrument is made from the first pass's buffers, then re-pointed at the full piano in place;
 * each sample is fetched and decoded once, and shared by every instrument.
 *
 *   piano (route, deck, generation) → generation bus → deck gain (crossfade)
 *     → route gain (1 or pre-roll level) → hand gain → master → destination;
 *   clicks → metronome gain → master;
 *   the player's own notes (local echo, milestone 17) → an instrument of their own → master, so a
 *   seek, a hand's mute or a crossfade never touches them
 *
 * Decks (milestone 9.5): outside listening everything plays on deck 0 at gain 1. A playlist
 * timeline alternates songs between decks, and a crossfade ramps one deck's gains down as the
 * other's come up.
 */
export class SmplrOutput implements AudioOutput {
  /** The first pass is ready: every key plays (milestone 14). */
  readonly ready: Promise<void>
  /** True once the full piano plays; false if it never will (a file failed twice). */
  readonly full: Promise<boolean>
  /** Every sample of the full piano, in this browser's format (milestone 16: Ready offline). */
  readonly sampleUrls: readonly string[]
  /** Samples fetched so far: from the service worker's cache or the network (the bench). */
  readonly sources = { cache: 0, network: 0 }
  private readonly piano: TwoPassPiano<AudioBuffer>
  private releaseSecondPass = () => {}
  /** A song playing: the second pass loads fewer at once (decodeLimit). */
  private playing = false
  /** `countStarts` (tests): every note's stopId once started, and how many started again. */
  private readonly started: Set<string | number> | null
  private doubled = 0
  private readonly master: GainNode
  private readonly handGains: Record<Hand, GainNode>
  private readonly routeGains: Record<Route, GainNode>
  private readonly deckGains: Record<DeckRoute, GainNode>
  private readonly metronomeGain: GainNode
  private generations: Generation[] = []
  private active = 0
  private live: PianoVoice | null = null
  private pending: Pending[] = []
  private stopIds = 0
  private queuedCount = 0
  /** Called with every note handed over (the benchmark): its time and the audio clock's. */
  onNote: ((time: number, now: number) => void) | null = null
  /**
   * The benchmark's "no voices" (milestone 11 Phase 4): notes are handed over as usual but
   * none starts in the sampler, so the audio thread renders silence.
   */
  skipVoices = false
  private disposed = false
  private masterLevel = 1
  private muted = false

  constructor(
    private readonly context: AudioContext,
    options: {
      readonly baseUrl: string
      readonly onProgress?: (progress: SampleProgress) => void
      /** Records each note's start, so tests can tell that none starts twice. */
      readonly countStarts?: boolean
    },
  ) {
    this.master = this.gain(context.destination)
    this.handGains = { right: this.gain(this.master), left: this.gain(this.master) }
    this.routeGains = {
      'right-normal': this.gain(this.handGains.right),
      'left-normal': this.gain(this.handGains.left),
      'right-preRoll': this.gain(this.handGains.right, 0),
      'left-preRoll': this.gain(this.handGains.left, 0),
    }
    this.deckGains = {} as Record<DeckRoute, GainNode>
    for (const dr of DECK_ROUTES) this.deckGains[dr] = this.gain(this.routeGains[routeOf(dr)])
    this.metronomeGain = this.gain(this.master)
    this.started = options.countStarts === true ? new Set() : null
    const full = selfHostedPianoPreset(options.baseUrl)
    const format = sampleFormat(full.samples.formats)
    this.sampleUrls = presetSamples(full).map(
      (sample) => `${options.baseUrl}/${sampleFileName(sample)}.${format}`,
    )
    this.piano = new TwoPassPiano<AudioBuffer>({
      full,
      first: firstPassPreset(full),
      load: (sample) => this.fetchSample(options.baseUrl, sample, format),
      limit: () => decodeLimit(navigator.hardwareConcurrency, this.playing),
      instruments: (preset, buffers) => this.makeInstruments(preset, buffers),
      secondPassAfter: new Promise<void>((resolve) => (this.releaseSecondPass = resolve)),
      onProgress: options.onProgress,
    })
    this.ready = this.piano.firstPass
    this.full = this.piano.full
  }

  /** Where the loading is: the first pass, the first pass playing, or the full piano. */
  get stage(): SampleStage {
    return this.piano.stage
  }

  /** A song started or stopped: the second pass's limit follows (decodeLimit). */
  setPlaying(playing: boolean): void {
    if (playing === this.playing) return
    this.playing = playing
    this.piano.limitChanged()
  }

  /** Lets the second pass start: a song is open (or the page won't open one). */
  startSecondPass(): void {
    this.releaseSecondPass()
  }

  /** The song's key range: its samples load first. */
  setRange(low: number, high: number): void {
    this.piano.setRange(low, high)
  }

  /** The bench (milestone 14): back to the first pass, then the second pass loaded again. */
  reloadSecondPass(): Promise<boolean> {
    return this.piano.reloadSecondPass()
  }

  /** `countStarts`: notes started, and how many of them started a second time. */
  get starts(): { readonly started: number; readonly doubled: number } {
    return { started: this.started?.size ?? 0, doubled: this.doubled }
  }

  playNote(note: ScheduledNote): void {
    const generation = this.generations[this.active]
    if (generation === undefined || this.disposed) return
    this.onNote?.(note.time, this.context.currentTime)
    if (this.skipVoices) return
    const route: DeckRoute = `${note.hand}-${note.preRoll ? 'preRoll' : 'normal'}:${note.deck === 1 ? 1 : 0}`
    // A unique stopId lets cancelPending() stop just this note, not every note of that pitch.
    const stop = generation.pianos[route].start({
      note: note.midi,
      velocity: note.velocity,
      time: note.time,
      duration: note.duration,
      stopId: ++this.stopIds,
    })
    this.track(note.time, () => stop())
  }

  /** The player's own note, now (local echo); returns what stops it. */
  playLive(midi: number, velocity: number): () => void {
    if (this.live === null || this.disposed || this.skipVoices) return () => {}
    const stop = this.live.start({ note: midi, velocity, stopId: `live-${++this.stopIds}` })
    return () => stop()
  }

  playClick(time: number, accent: boolean): void {
    if (this.disposed) return
    const osc = this.context.createOscillator()
    const envelope = this.context.createGain()
    osc.type = 'square'
    osc.frequency.value = accent ? 1600 : 1100
    const peak = accent ? 0.5 : 0.3
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(peak, time + 0.002)
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.05)
    osc.connect(envelope).connect(this.metronomeGain)
    osc.start(time)
    osc.stop(time + 0.06)
    osc.onended = () => envelope.disconnect()
    this.track(time, () => osc.stop())
  }

  /** How many notes and clicks have been queued so far (the benchmark's `controls` cell). */
  get queuedSeq(): number {
    return this.queuedCount
  }

  /** Notes and clicks queued up to `seq`, due at or after `time`, and not cancelled. */
  queuedBefore(seq: number, time: number): number {
    return this.pending.filter((p) => p.seq <= seq && p.time >= time).length
  }

  cancelPending(time: number): void {
    const keep: Pending[] = []
    for (const p of this.pending) {
      if (p.time >= time) p.cancel()
      else keep.push(p)
    }
    this.pending = keep
  }

  releaseAll(): void {
    const old = this.generations[this.active]
    if (old === undefined) return
    const now = this.context.currentTime
    this.cancelPending(now)
    for (const route of DECK_ROUTES) {
      const bus = old.buses[route].gain
      bus.cancelScheduledValues(now)
      bus.setValueAtTime(bus.value, now)
      bus.linearRampToValueAtTime(0, now + FADE_SEC)
      // Voices release under a silent bus; smplr's own release would take ~0.5 s.
      old.pianos[route].stop({ time: now + FADE_SEC })
    }
    this.active = (this.active + 1) % this.generations.length
    const next = this.generations[this.active] as Generation
    for (const route of DECK_ROUTES) {
      const bus = next.buses[route].gain
      bus.cancelScheduledValues(now)
      bus.setValueAtTime(1, now)
    }
  }

  setGains(gains: OutputGains): void {
    const set = (node: GainNode, value: number) =>
      node.gain.setTargetAtTime(value, this.context.currentTime, GAIN_SMOOTHING_SEC)
    this.masterLevel = gains.master
    set(this.master, this.muted ? 0 : gains.master)
    set(this.handGains.right, gains.right)
    set(this.handGains.left, gains.left)
    set(this.routeGains['right-preRoll'], gains.preRoll)
    set(this.routeGains['left-preRoll'], gains.preRoll)
    set(this.metronomeGain, gains.metronome)
  }

  /** Listening's mute: silences the master without touching the volume settings. */
  setMuted(muted: boolean): void {
    this.muted = muted
    this.master.gain.setTargetAtTime(
      muted ? 0 : this.masterLevel,
      this.context.currentTime,
      GAIN_SMOOTHING_SEC,
    )
  }

  /** Sets a deck's gain now (both 1 outside a crossfade; a seek skips any fade in progress). */
  setDeckGain(deck: 0 | 1, value: number): void {
    const now = this.context.currentTime
    for (const route of ROUTES) {
      const gain = this.deckGains[`${route}:${deck}`].gain
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(value, now)
    }
  }

  /**
   * A crossfade (milestone 9.5 D2): from `time` over `duration` seconds, deck `from` falls and the
   * other rises along `curve`. Both decks end where the next song plays alone.
   */
  crossfade(
    from: 0 | 1,
    time: number,
    duration: number,
    curve: CrossfadeCurve,
    fromProgress = 0,
  ): void {
    const to = from === 0 ? 1 : 0
    const out = new Float32Array(FADE_POINTS)
    const fadeIn = new Float32Array(FADE_POINTS)
    // A fade picked up part-way (playback resumed mid-overlap) runs from `fromProgress` to the end.
    const p0 = Math.min(1, Math.max(0, fromProgress))
    for (let i = 0; i < FADE_POINTS; i++) {
      const t = p0 + (1 - p0) * (i / (FADE_POINTS - 1))
      const gains = crossfadeGains(t, curve)
      out[i] = gains.out
      fadeIn[i] = gains.in
    }
    const start = Math.max(time, this.context.currentTime)
    const length = Math.max(0.01, duration)
    for (const route of ROUTES) {
      for (const [deck, values] of [
        [from, out],
        [to, fadeIn],
      ] as const) {
        const gain = this.deckGains[`${route}:${deck}`].gain
        gain.cancelScheduledValues(start)
        gain.setValueCurveAtTime(values, start, length)
      }
    }
  }

  dispose(): void {
    this.disposed = true
    this.piano.stop()
    this.cancelPending(-Infinity)
    for (const generation of this.generations) {
      for (const route of DECK_ROUTES) {
        generation.pianos[route].dispose()
        generation.buses[route].disconnect()
      }
    }
    this.generations = []
    this.live?.dispose()
    this.live = null
    this.master.disconnect()
  }

  private async fetchSample(baseUrl: string, sample: string, format: string): Promise<AudioBuffer> {
    const response = await fetch(`${baseUrl}/${sampleFileName(sample)}.${format}`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    // Marked by the service worker on what it kept (milestone 16): the bench says which.
    if (response.headers.get(OFFLINE_CACHES.cachedHeader) === null) this.sources.network++
    else this.sources.cache++
    return this.context.decodeAudioData(await response.arrayBuffer())
  }

  /** Every route's instrument in each generation, from the first pass's buffers. */
  private async makeInstruments(
    preset: SmplrPreset,
    buffers: ReadonlyMap<string, AudioBuffer>,
  ): Promise<readonly PianoVoice[]> {
    const onStart =
      this.started === null
        ? undefined
        : (event: NoteEvent) => {
            if (typeof event !== 'object' || event.stopId === undefined) return
            if (this.started?.has(event.stopId) === true) this.doubled++
            else this.started?.add(event.stopId)
          }
    const generations: Generation[] = []
    for (let gen = 0; gen < GENERATIONS; gen++) {
      const buses = {} as Record<DeckRoute, GainNode>
      const pianos = {} as Record<DeckRoute, PianoVoice>
      for (const route of DECK_ROUTES) {
        buses[route] = this.gain(this.deckGains[route], gen === 0 ? 1 : 0)
        pianos[route] = Piano(this.context, { preset, buffers, destination: buses[route], onStart })
      }
      generations.push({ buses, pianos })
    }
    const live = Piano(this.context, { preset, buffers, destination: this.master, onStart })
    const all = [...generations.flatMap((g) => DECK_ROUTES.map((r) => g.pianos[r])), live]
    await Promise.all(all.map((p) => p.ready))
    if (this.disposed) {
      for (const p of all) p.dispose()
      return []
    }
    this.generations = generations
    this.live = live
    return all
  }

  private gain(destination: AudioNode, value = 1): GainNode {
    const node = this.context.createGain()
    node.gain.value = value
    node.connect(destination)
    return node
  }

  private track(time: number, cancel: () => void): void {
    // Drop entries that have started; only future ones can still be cancelled.
    const now = this.context.currentTime
    if (this.pending.length > 256) this.pending = this.pending.filter((p) => p.time >= now)
    this.pending.push({ time, cancel, seq: ++this.queuedCount })
  }
}
