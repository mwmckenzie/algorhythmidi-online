import type { BenchCell, BenchSuite } from './BenchCell'
import type { GovernorChange } from '../quality/governor'
import type { ProbeMeasure } from '../quality/ProbeMeasure'
import type { QualityLevel } from '../settings/QualityLevel'
import type { ProbeEvent } from '../probe/ProbeEvent'
import type { GpuClass } from './classifyGpu'

export const BENCH_SCHEMA = 'algorhythmidi-bench'
export const BENCH_VERSION = 1

/** Frame intervals (ms) summed up. Dropped: longer than 1.5 × the budget. */
export interface FrameStats {
  readonly frames: number
  readonly fps: number
  readonly median: number
  readonly p95: number
  readonly p99: number
  readonly longest: number
  /** Shares (0–1) of frames over the targets, as written and with room for timer jitter. */
  readonly over17: number
  readonly over18: number
  readonly over34: number
  readonly over35: number
  readonly dropped: number
}

/** A per-frame cost in ms. The mean says most: browsers round their timers to 0.1 ms. */
export interface CostStats {
  readonly mean: number
  readonly median: number
  readonly p95: number
}

/**
 * What the task probe saw in a cell (milestone 15), from its setup to its end: `at` is ms from
 * the measured window's start, negative before it (the song's setup and the warm-up).
 */
export interface CellProbe {
  /** Worker messages (ticks of 8 ms or more) and spans of 4 ms or more, in order. */
  readonly events: readonly ProbeEvent[]
  /** Every worker message, per worker and type, inside the window and before it. */
  readonly messages: readonly ProbeMessages[]
  /** Events the probe couldn't keep (its limit). */
  readonly overflow: number
}

export interface ProbeMessages {
  readonly worker: string
  readonly type: string
  /** Before the window (setup and warm-up) or in it. */
  readonly when: 'before' | 'window'
  readonly count: number
  readonly totalMs: number
  readonly longestMs: number
  /** The longest one's start, ms from the window's start. */
  readonly longestAt: number
}

/**
 * A long animation frame before the window opened (milestone 15): the setup's and the warm-up's,
 * which LongTasks leaves out. `endsInWindow`: it ran on past the window's start, so the notes
 * it held up count in the window while it doesn't.
 */
export interface EarlyFrame {
  /** ms from the window's start (negative). */
  readonly at: number
  readonly ms: number
  readonly blockingMs: number
  readonly endsInWindow: boolean
  /** Its longest scripts: invoker, function and file, and ms. */
  readonly scripts: readonly { readonly name: string; readonly ms: number }[]
}

export interface LongTasks {
  readonly count: number
  readonly totalMs: number
  readonly longestMs: number
  /** Where the long animation frames' script time went, most first. */
  readonly scripts: readonly { readonly name: string; readonly ms: number }[]
  /**
   * The longest frames' make-up (milestone 11 Phase 4), longest first, at most 3: so a run tells
   * a frame of the page's tasks from one of its rendering step, without a trace.
   */
  readonly frames?: readonly LongFrame[]
  /**
   * Of `count`, frames that began before the window and ran on into it (milestone 15): counted
   * since round 2, their whole length, as the notes they held up count in the window.
   */
  readonly straddling?: number
  /** The longest frame and what ran in it, from the task probe (milestone 15). */
  readonly longest?: TaskAttribution
}

/**
 * A long frame and its cause (milestone 15): its longest scripts (the browser's attribution)
 * and the worker messages and spans the task probe timed inside it.
 */
export interface TaskAttribution {
  /** ms from the window's start; negative: began before it. */
  readonly at: number
  readonly ms: number
  readonly scripts: readonly { readonly name: string; readonly ms: number }[]
  /** Worker messages in it: which worker, what they answer, the handler's and worker's time. */
  readonly messages: readonly {
    readonly worker: string
    readonly type: string
    readonly ms: number
    readonly workerMs?: number
  }[]
  /** Spans of 1 ms or more in it, longest first, at most 5. */
  readonly spans: readonly { readonly name: string; readonly ms: number }[]
}

/**
 * Rolling cages in a cell (milestone 15), ms: from the song being set to its cages placed, the
 * placing itself, and the CPU time of the first frame drawing them (its buffers filled and
 * uploaded). Null: not placed by the cell's end (or another style).
 */
export interface CageTiming {
  readonly placedAfterMs: number | null
  readonly placeMs: number | null
  readonly firstFrameMs: number | null
}

/** One long animation frame, in ms. Absent where the browser doesn't say (`longtask` only). */
export interface LongFrame {
  readonly ms: number
  /** Before the rendering step: tasks (script or not), from the frame's start. */
  readonly tasksMs: number
  /** The rendering step: animation-frame callbacks, then style, layout and paint. */
  readonly renderMs: number
  /** Of the rendering step, style and layout on (and the paint's main-thread part). */
  readonly styleMs: number
  /** Script attributed in the frame, any part. */
  readonly scriptMs: number
  readonly blockingMs: number
}

export interface AudioStats {
  /** Seconds between a note being handed over and its time; negative: late. */
  readonly marginMin: number | null
  readonly marginP5: number | null
  readonly handed: number
  readonly late: number
  /**
   * Notes the scheduler skipped because it reached them too late: they never sounded, the
   * worst timing error (milestone 11 Phase 4). Absent in older runs.
   */
  readonly dropped?: number | null
  /** Notes the song has there; null where the segment jumps about. */
  readonly expected: number | null
  readonly missing: number | null
  /** How far the audio clock ran from the wall clock over the cell, in ms. */
  readonly driftMs: number
  readonly outputLatencyMs: number | null
  /** The audio clock over the cell, sampled (milestone 11 Phase 4); absent in older runs. */
  readonly clock?: ClockSummary | null
}

/**
 * One reading of the audio clock against the wall clock (milestone 11 Phase 4, step 1). What
 * the browser doesn't offer is null.
 */
export interface ClockSample {
  /** `performance.now()`, ms. */
  readonly wall: number
  /** `AudioContext.currentTime`, s. */
  readonly audio: number
  /** `getOutputTimestamp()`: the audio time leaving the speaker (s) at a wall time (ms). */
  readonly outAudio: number | null
  readonly outWall: number | null
  readonly baseLatencyMs: number | null
  readonly outputLatencyMs: number | null
  /** Chrome's `playbackStats`, cumulative since the context started. */
  readonly underruns: number | null
  readonly underrunMs: number | null
}

/** The audio clock over a cell: evenly slow, stalling in steps, or neither. */
export interface ClockSummary {
  readonly samples: number
  /** Audio seconds per wall second over the cell: 1 is right. */
  readonly rate: number
  /** Wall time the audio clock lost, in ms: in stalls, and spread evenly over the rest. */
  readonly stalls: number
  readonly stalledMs: number
  readonly longestStallMs: number
  readonly evenLossMs: number
  /** Readings where the audio clock moved on faster than the wall clock (catching up). */
  readonly catchUps: number
  /** The speaker's audio seconds per wall second, from `getOutputTimestamp()`. */
  readonly outputRate: number | null
  /** How far `currentTime` is ahead of what leaves the speaker, in ms: median and most. */
  readonly outputLagMs: number | null
  readonly outputLagMaxMs: number | null
  /** Underruns over the cell (Chrome's `playbackStats`), and the time they took. */
  readonly underruns: number | null
  readonly underrunMs: number | null
  readonly baseLatencyMs: number | null
  readonly outputLatencyMs: number | null
}

export interface CellResult {
  readonly cell: BenchCell
  readonly seconds: number
  readonly frames: FrameStats
  /** The longest warm-up frame, apart: programs compile there. */
  readonly warmUpLongest: number
  /** The engine's CPU time per frame. */
  readonly cpu: CostStats
  readonly hud: CostStats
  readonly gpuMs: number | null
  readonly longTasks: LongTasks | null
  /** Song-position steps against frame intervals, in ms; null while not playing straight on. */
  readonly motionErrorP95: number | null
  readonly audio: AudioStats
  readonly renderer: {
    readonly drawCalls: number
    readonly triangles: number
    readonly points: number
    readonly programs: number
    readonly geometries: number
    readonly textures: number
    readonly width: number
    readonly height: number
    /** Render targets, estimated from their sizes (browsers don't tell). */
    readonly targetBytes: number
  }
  readonly heapStart: number | null
  readonly heapEnd: number | null
  /** Raw frame intervals, ms; left out of stored summaries. */
  readonly intervals?: readonly number[]
  /** The raw audio-clock readings; only in a `clock` suite run (milestone 11 Phase 4). */
  readonly clockTrace?: readonly ClockSample[]
  /** A cell played at Auto (milestone 11 Phase 3b): its level before and after, and why. */
  readonly auto?: AutoCell
  /** The `controls` cell's actions, each timed (milestone 11 Phase 4). */
  readonly controls?: readonly ControlTiming[]
  /**
   * The `samples` suite's probe cells (milestone 14): how long the second pass took, ms, and
   * whether the full piano came back; the cell measures at least that long.
   */
  readonly secondPass?: {
    readonly ms: number
    readonly full: boolean
    /** Not done within the cell's limit (SECOND_PASS_LIMIT_SEC): `ms` is how long it was given. */
    readonly unfinished?: boolean
  }
  /** The task probe (milestone 15): worker messages and spans, setup to end. */
  readonly probe?: CellProbe
  /** Long frames before the window opened, at most 20 (milestone 15). */
  readonly beforeWindow?: readonly EarlyFrame[]
  /**
   * Samples the cell fetched (the samples suite loads the second pass again), by where they
   * came from (milestone 16); absent when it fetched none.
   */
  readonly samplesFrom?: { readonly cache: number; readonly network: number }
  /** Rolling cages' timing (milestone 15, round 2). */
  readonly cages?: CageTiming
}

/** One `auto` cell: the level Auto drew at, its changes, and the budget it was judged against. */
export interface AutoCell {
  readonly levelStart: QualityLevel
  readonly levelEnd: QualityLevel
  readonly changes: readonly GovernorChange[]
  readonly budgetMs: number
}

/** Auto's probe in an `auto` run (milestone 11 Phase 3b). */
export interface AutoProbe {
  readonly level: QualityLevel
  readonly rule: string
  readonly measured: readonly ProbeMeasure[]
  /** How long the probe took, ms. */
  readonly ms: number
}

/**
 * One control used while playing (the `controls` cell, milestone 11 Phase 4): how long the call
 * held the main thread, and whether anything queued before it still sounded after it.
 */
export interface ControlTiming {
  readonly action: string
  /** Wall time of the call, ms. */
  readonly callMs: number
  /**
   * Notes and clicks queued before the call, due after it, and still queued after it: sound
   * from before the action. Expected for gain-only actions (the gain changes instead).
   */
  readonly stale: number
  /** Audio time from the call to the first note queued after it, ms; null if none came. */
  readonly firstNoteMs: number | null
}

export interface DeviceInfo {
  readonly gpu: string | null
  readonly gpuClass: GpuClass
  readonly gpuRule: string
  readonly webgl2: boolean
  readonly gpuTimer: boolean
  readonly floatTargets: boolean
  readonly maxTextureSize: number
  readonly cores: number | null
  readonly memoryGb: number | null
  readonly screen: readonly [number, number]
  readonly viewport: readonly [number, number]
  readonly pixelRatio: number
  readonly refreshMs: number
  readonly reducedMotion: boolean
  readonly userAgent: string
}

export interface BenchRun {
  readonly schema: typeof BENCH_SCHEMA
  readonly version: typeof BENCH_VERSION
  readonly id: string
  /** ISO 8601. */
  readonly at: string
  readonly suite: BenchSuite
  readonly label: string
  readonly notes: string
  readonly app: { readonly version: string; readonly commit: string; readonly dev: boolean }
  readonly device: DeviceInfo
  /** Milliseconds from navigation; null where it wasn't seen. */
  readonly startUp: {
    readonly firstPaint: number | null
    readonly songOpened: number | null
    readonly samplesLoaded: number | null
    /** The first frame with a song (milestone 11 Phase 3); absent in older runs. */
    readonly firstFrame?: number | null
    /**
     * The piano's first pass and full set ready (milestone 14); absent in older runs.
     * `samplesLoaded` is the full set too, as before.
     */
    readonly samplesFirst?: number | null
    readonly samplesFull?: number | null
    /**
     * Where the piano's samples came from (milestone 16): the service worker's cache or the
     * network, counted from the page's start to the run's end; absent in older runs.
     */
    readonly samplesFrom?: { readonly cache: number; readonly network: number }
    /**
     * The service worker (milestone 16): serving the page, bypassed (`?sw=off`), or none (not
     * registered, blocked, or a first visit before it took over).
     */
    readonly serviceWorker?: 'serving' | 'bypassed' | 'none'
  }
  readonly flags: readonly string[]
  readonly cells: readonly CellResult[]
  /** The `auto` suite's probe (milestone 11 Phase 3b); absent elsewhere. */
  readonly auto?: AutoProbe
}
