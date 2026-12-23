import { AudioContextClock } from '@/audio/AudioContextClock'
import { AudioScheduler } from '@/audio/AudioScheduler'
import type { AudioSettings } from '@/audio/AudioSettings'
import { LatencyCompensatedClock } from '@/audio/LatencyCompensatedClock'
import type { SampleProgress } from '@/audio/SampleProgress'
import { SmplrOutput } from '@/audio/SmplrOutput'
import { WorkerTicker } from '@/audio/WorkerTicker'
import { EventBus } from '@/core/events/EventBus'
import { heardAt } from '@/core/input/heardAt'
import { computeHandCages } from '@/core/cages/computeHandCages'
import { channelHandOf } from '@/core/hands/channelHandOf'
import { assignHands } from '@/core/hands/assignHands'
import { DEFAULT_HAND_ASSIGNMENT } from '@/core/hands/HandAssignment'
import type { HandOf } from '@/core/hands/HandOf'
import type { Song } from '@/core/song/Song'
import { applySustain } from '@/core/sustain/applySustain'
import { BarMap } from '@/core/timing/BarMap'
import type { MeterOverride } from '@/core/timing/MeterOverride'
import { TempoMap } from '@/core/timing/TempoMap'
import { Transport } from '@/core/transport/Transport'
import type { TransportEvents } from '@/core/transport/TransportEvents'

import type { LoadedSong } from './LoadedSong'
import { sampleOptions } from './sampleOptions'

const SAMPLES_URL = `${import.meta.env.BASE_URL}samples/splendid-grand-piano`

/**
 * Audio context, transport, scheduler and sampled piano wired together, for any screen that
 * plays songs. Plain TS and non-reactive: views keep it outside Vue state.
 */
export class PlaybackSession {
  readonly context = new AudioContext()
  readonly bus = new EventBus<TransportEvents>()
  readonly transport: Transport
  readonly output: SmplrOutput
  /** The first pass of piano samples is ready: playing may start (milestone 14). */
  readonly ready: Promise<void>
  /** True once the full piano plays; false if it never will. */
  readonly full: Promise<boolean>
  private readonly scheduler: AudioScheduler
  private readonly visualClock: LatencyCompensatedClock
  /** Called after every scheduler step (~25 ms, hidden tabs too): listening is driven by it. */
  onTick: (() => void) | null = null
  private loaded: LoadedSong | null = null
  private loadedKey: string | null = null
  private progress: SampleProgress = { stage: 'loading', loaded: 0, total: 0 }
  private readonly progressListeners = new Set<(progress: SampleProgress) => void>()

  constructor() {
    const clock = new AudioContextClock(this.context)
    this.visualClock = new LatencyCompensatedClock(this.context)
    this.transport = new Transport({ clock, bus: this.bus })
    this.output = new SmplrOutput(this.context, {
      baseUrl: SAMPLES_URL,
      ...sampleOptions(),
      onProgress: (progress) => {
        this.progress = progress
        for (const listener of this.progressListeners) listener(progress)
      },
    })
    this.ready = this.output.ready
    this.full = this.output.full
    // Start-up marks for the benchmark (milestone 11, 14), when each pass is in. pm-samples keeps
    // meaning the full piano, so earlier runs still compare.
    const mark = (name: string, startTime = performance.now()) => {
      if (performance.getEntriesByName(name).length === 0) performance.mark(name, { startTime })
    }
    this.ready.then(
      () => mark('pm-samples-first'),
      () => {},
    )
    void this.full.then((full) => {
      if (!full) return
      // Two names for one moment.
      const now = performance.now()
      mark('pm-samples-full', now)
      mark('pm-samples', now)
    })
    // The second pass loads fewer samples at once while a song plays (milestone 14).
    this.bus.on('stateChange', ({ state }) => this.output.setPlaying(state === 'playing'))
    this.scheduler = new AudioScheduler({
      transport: this.transport,
      bus: this.bus,
      clock,
      output: this.output,
      ticker: new WorkerTicker(),
      afterTick: () => this.onTick?.(),
    })
    this.scheduler.start()
  }

  get song(): LoadedSong | null {
    return this.loaded
  }

  /** The key passed to the last load(), so a view can tell whether a song is already set up. */
  get songKey(): string | null {
    return this.loadedKey
  }

  /** Sample loading progress; the listener is called now and on every update. Returns an unsubscribe. */
  onSampleProgress(listener: (progress: SampleProgress) => void): () => void {
    this.progressListeners.add(listener)
    listener(this.progress)
    return () => this.progressListeners.delete(listener)
  }

  /** A song set up for playback (hands, sustain, maps) without loading it: a playlist's next song. */
  static prepare(
    song: Song,
    options: { readonly handOf?: HandOf; readonly override?: MeterOverride | null } = {},
  ): LoadedSong {
    const tempoMap = new TempoMap(song.ppq, song.tempoEvents)
    const barMap = BarMap.fromSong(song, options.override ?? null)
    // One function decides every note's hand: sound, the highway and the cages (milestone 10).
    const handOf = options.handOf ?? channelHandOf(DEFAULT_HAND_ASSIGNMENT)
    const notes = assignHands(applySustain(song.notes, song.pedalIntervals), handOf)
    // The pedal of a channel is shown when any of its notes is (it isn't a hand's).
    const shown = new Set(notes.map((n) => n.channel))
    return {
      song,
      tempoMap,
      barMap,
      notes,
      pedalIntervals: song.pedalIntervals.filter((p) => shown.has(p.channel)),
      // Recomputed only here: on song load and a change of hands, never on tempo or seek.
      handCages: computeHandCages(notes, barMap, (n) => n.hand),
      override: options.override ?? null,
    }
  }

  load(
    song: Song,
    options: {
      readonly handOf?: HandOf
      readonly override?: MeterOverride | null
      readonly key?: string
    } = {},
  ): LoadedSong {
    const loaded = PlaybackSession.prepare(song, options)
    this.loaded = loaded
    this.focusSamples(loaded)
    this.loadedKey = options.key ?? null
    this.transport.setSong({
      notes: loaded.notes,
      tempoMap: loaded.tempoMap,
      barMap: loaded.barMap,
      endTick: song.durationTicks,
    })
    return loaded
  }

  /** The song's keys load first while samples are still loading (milestone 14). */
  private focusSamples(loaded: LoadedSong): void {
    // The song is read: the rest of the piano may load now without holding it up.
    this.output.startSecondPass()
    if (this.output.stage === 'full' || loaded.notes.length === 0) return
    let low = 127
    let high = 0
    for (const n of loaded.notes) {
      if (n.midi < low) low = n.midi
      if (n.midi > high) high = n.midi
    }
    this.output.setRange(low, high)
  }

  /** Listening's quick mute (session only; the volume settings stay as they are). */
  setMuted(muted: boolean): void {
    this.output.setMuted(muted)
  }

  /** Notes that never sounded because the main thread was too late for them (the benchmark). */
  get droppedNotes(): number {
    return this.scheduler.droppedNotes
  }

  get audioSettings(): AudioSettings {
    return this.scheduler.audioSettings
  }

  setAudioSettings(settings: AudioSettings): void {
    this.scheduler.setSettings(settings)
  }

  /** Browsers only run the audio clock after a user gesture; call from gesture handlers. */
  async unlock(): Promise<void> {
    if (this.context.state !== 'running') await this.context.resume()
  }

  async play(): Promise<void> {
    await this.unlock()
    this.transport.play()
  }

  async togglePlay(): Promise<void> {
    if (this.transport.state === 'playing') this.transport.pause()
    else await this.play()
  }

  /** The audio clock minus the output latency: the time the picture is drawn for. */
  visualTime(): number {
    return this.visualClock.now()
  }

  /**
   * The audio time the player was hearing at `atMs` on the page's clock: when a MIDI message was
   * sent, say. The output latency is already in it (see heardAt).
   */
  heardAt(atMs: number): number {
    const { context } = this
    const stamp =
      typeof context.getOutputTimestamp === 'function' ? context.getOutputTimestamp() : null
    const fallback = { audibleNow: this.visualClock.now(), nowMs: performance.now() }
    return heardAt(atMs, stamp, fallback)
  }

  /** Song position in ticks as heard at visual time `at` (now by default), for rendering. */
  audibleTick(at: number = this.visualClock.now()): number {
    const loaded = this.loaded
    if (loaded === null) return 0
    // Wrap-aware (milestone 11 Phase 4): right after a loop wrap, or after a stall across one,
    // the picture shows the loop's end or the next pass, whether or not a tick has run since.
    const seconds = this.transport.positionAt(at)
    return loaded.tempoMap.secondsToTick(seconds)
  }

  dispose(): void {
    this.transport.stop()
    this.scheduler.dispose()
    this.output.dispose()
    void this.context.close()
  }
}
