import type { EventBus } from '@/core/events/EventBus'
import { handGains } from '@/core/practice/handGains'
import type { Clock } from '@/core/transport/Clock'
import type { TimelineChangeReason } from '@/core/transport/TimelineChangeReason'
import { probe } from '@/core/probe/probe'
import { planQueue } from '@/core/transport/planQueue'
import type { Transport } from '@/core/transport/Transport'
import type { TransportEvents } from '@/core/transport/TransportEvents'

import type { AudioOutput } from './AudioOutput'
import { type AudioSettings, DEFAULT_AUDIO_SETTINGS } from './AudioSettings'
import type { Ticker } from './Ticker'

/**
 * How far ahead notes are queued (milestone 11 Phase 4): long enough that a main-thread stall of
 * up to ~500 ms finds them already queued. Every control cancels and re-queues what it changes
 * (HARD_RESETS, SOFT_RESETS) or acts on gains after the queue, so this costs no responsiveness.
 */
const DEFAULT_LOOKAHEAD_SEC = 0.6
/** After a late tick, notes older than this are dropped instead of all playing at once. */
const STALE_SEC = 0.05

/** Position jumps or rate changes: what is sounding is wrong now and must be released. */
const HARD_RESETS: ReadonlySet<TimelineChangeReason> = new Set([
  'seek',
  'pause',
  'stop',
  'tempo',
  'song',
])
/** The future changed but the present didn't: only re-plan what hasn't started. */
const SOFT_RESETS: ReadonlySet<TimelineChangeReason> = new Set(['loop', 'preRoll', 'resync'])

/**
 * Look-ahead scheduler (the "two clocks" pattern): a ticker wakes it every ~25 ms, it advances
 * the transport, then hands the output every note and click due in the next DEFAULT_LOOKAHEAD_SEC at exact
 * audio-clock times. It sees across loop wraps through Transport.segmentsBetween, so the loop
 * start plays on time with no gap and no double trigger.
 */
export class AudioScheduler {
  private settings: AudioSettings = DEFAULT_AUDIO_SETTINGS
  /** Audio time up to which everything has been handed to the output; null when idle. */
  private scheduledUntil: number | null = null
  private dropped = 0
  private unsubscribe: (() => void) | null = null
  private readonly transport: Transport
  private readonly bus: EventBus<TransportEvents>
  private readonly clock: Clock
  private readonly output: AudioOutput
  private readonly ticker: Ticker
  private readonly lookaheadSec: number
  private readonly afterTick: (() => void) | undefined

  constructor(options: {
    readonly transport: Transport
    readonly bus: EventBus<TransportEvents>
    readonly clock: Clock
    readonly output: AudioOutput
    readonly ticker: Ticker
    readonly lookaheadSec?: number
    /** Called after each ticker step. */
    readonly afterTick?: () => void
  }) {
    this.transport = options.transport
    this.bus = options.bus
    this.clock = options.clock
    this.output = options.output
    this.ticker = options.ticker
    this.afterTick = options.afterTick
    this.lookaheadSec = options.lookaheadSec ?? DEFAULT_LOOKAHEAD_SEC
  }

  start(): void {
    if (this.unsubscribe !== null) return
    this.unsubscribe = this.bus.on('timelineChange', (e) => this.onTimelineChange(e.reason))
    this.applyGains()
    this.ticker.start(() => {
      this.tick()
      this.afterTick?.()
    })
  }

  dispose(): void {
    this.ticker.stop()
    this.unsubscribe?.()
    this.unsubscribe = null
    this.output.releaseAll()
    this.scheduledUntil = null
  }

  /**
   * Notes skipped since start because a tick came too late for them (more than STALE_SEC
   * overdue): they never sound. The benchmark counts them as the worst timing error.
   */
  get droppedNotes(): number {
    return this.dropped
  }

  /** The audio settings in use. */
  get audioSettings(): AudioSettings {
    return this.settings
  }

  setSettings(settings: AudioSettings): void {
    const metronomeChanged = settings.metronome.mode !== this.settings.metronome.mode
    this.settings = settings
    this.applyGains()
    // Clicks already queued were planned for the old mode.
    if (metronomeChanged) this.replanPending()
  }

  /** One scheduler step: advance the transport (emitting note events), then schedule ahead. */
  tick(): void {
    // Spans for the task probe (milestone 15): off, each is one check.
    probe.span('tick: transport', () => this.transport.update())
    probe.span('tick: schedule', () => this.schedule())
  }

  private onTimelineChange(reason: TimelineChangeReason): void {
    if (reason === 'preRoll') this.applyGains()
    if (HARD_RESETS.has(reason)) {
      this.output.releaseAll()
      this.restartScheduling()
    } else if (SOFT_RESETS.has(reason)) {
      this.replanPending()
    } else if (reason === 'play') {
      this.restartScheduling()
    } else {
      // 'end': let tails and pedal ring out; nothing more to schedule.
      this.scheduledUntil = null
    }
  }

  private replanPending(): void {
    if (this.scheduledUntil === null) return
    this.output.cancelPending(this.clock.now())
    this.restartScheduling()
  }

  private restartScheduling(): void {
    this.scheduledUntil = this.transport.state === 'playing' ? this.clock.now() : null
    // Schedule right away rather than on the next tick, so a seek or play starts promptly.
    this.schedule()
  }

  private applyGains(): void {
    const { right, left } = handGains(this.settings.hands, this.settings.youPlay)
    const quiet = this.transport.preRoll.mode === 'quiet'
    this.output.setGains({
      master: clamp01(this.settings.master),
      right,
      left,
      preRoll: quiet ? clamp01(this.settings.quietLevel) : 0,
      metronome: clamp01(this.settings.metronome.volume),
    })
  }

  private schedule(): void {
    if (this.transport.state !== 'playing') {
      this.scheduledUntil = null
      return
    }
    const now = this.clock.now()
    const from = this.scheduledUntil ?? now
    const to = now + this.lookaheadSec
    const plan = planQueue(
      this.transport,
      { from, to, staleBefore: now - STALE_SEC },
      this.settings.metronome.mode,
    )
    this.dropped += plan.dropped
    for (const note of plan.notes) this.output.playNote(note)
    for (const click of plan.clicks) this.output.playClick(click.time, click.accent)
    this.scheduledUntil = Math.max(from, to)
  }
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}
