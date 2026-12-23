import { onBeforeUnmount, watch } from 'vue'

import type { AutoProbe } from '@/core/bench/BenchResult'
import type { GovernorChange, GovernorEvent } from '@/core/quality/governor'
import type { ProbeRecord } from '@/core/quality/ProbeRecord'
import { probeVerdict } from '@/core/quality/probeVerdict'
import type { Engine } from '@/engine/Engine'

import type { PlaybackSession } from '../playback/PlaybackSession'
import { useQualityStore } from '../stores/qualityStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import { useUiStateStore } from '../stores/uiStateStore'
import { runProbe } from './runProbe'

/** The probe waits for this long stopped and idle (Home or the player at rest). */
const IDLE_MS = 1000
/** The note (design rule 1: in the top band, once per session). */
const REDUCED_NOTE = 'Effects reduced for smooth playback'

interface AutoQualityDeps {
  readonly engine: () => Engine | null
  readonly session: () => PlaybackSession | null
  readonly canvas: () => HTMLCanvasElement | null
}

/**
 * Auto in the player (milestone 11 Phase 3b): what the engine draws, the governor fed from the
 * engine's frames and the transport's safe points, the note after a step down, and the probe at
 * the first stopped, idle second (Home showing or not) when this device has no result yet, or
 * when "Run the check again" asks.
 */
export function useAutoQuality(deps: AutoQualityDeps) {
  const quality = useQualityStore()
  const settingsStore = useSettingsStore()
  const toasts = useToastStore()
  const ui = useUiStateStore()
  const unsubscribe: (() => void)[] = []
  let idleTimer = 0
  let probe: AbortController | null = null
  let requested = false

  const playing = () => deps.session()?.transport.state === 'playing'

  /** The settings the engine draws: under Auto at the level Auto is at now. */
  function engineSettings() {
    return quality.engineSettings(settingsStore.snapshot())
  }

  function apply(): void {
    deps.engine()?.applySettings(engineSettings())
  }

  function changed(change: GovernorChange | null): void {
    if (change === null || change.reason !== 'stutter' || quality.noted) return
    quality.noted = true
    toasts.showActions(REDUCED_NOTE, [
      {
        label: 'Device settings',
        run: () => {
          ui.sidebarTab = 'device'
          ui.sidebarSection = 'render'
          ui.sidebarOpen = true
        },
      },
    ])
  }

  const event = (e: GovernorEvent) => changed(quality.feed(e))

  /** The probe at the next stopped, idle second, if there's something to probe. */
  function schedule(): void {
    window.clearTimeout(idleTimer)
    if (!(quality.needsProbe || requested) || quality.checking || playing()) return
    idleTimer = window.setTimeout(() => void run(), IDLE_MS)
  }

  /**
   * Measures now and keeps the result, unless one arrived meanwhile (another check, a test
   * seam). Null when aborted (playback started) or there's nothing to probe (software).
   */
  async function measureNow(): Promise<ProbeRecord | null> {
    const canvas = deps.canvas()
    const levels = quality.start.levels
    if (canvas === null || levels.length === 0 || quality.checking) return null
    quality.checking = true
    probe = new AbortController()
    const before = quality.record
    try {
      const measured = await runProbe({
        levels,
        settings: settingsStore.snapshot(),
        width: Math.max(1, canvas.clientWidth),
        height: Math.max(1, canvas.clientHeight),
        signal: probe.signal,
      })
      if (measured === null) return null
      const record: ProbeRecord = {
        version: 1,
        gpu: quality.gpu ?? '',
        level: probeVerdict(measured),
        at: new Date().toISOString(),
        rule: quality.start.rule,
        measured,
      }
      if (quality.record === before) quality.saveRecord(record)
      return record
    } finally {
      quality.checking = false
      probe = null
    }
  }

  async function run(): Promise<void> {
    if (playing()) return
    if (quality.start.levels.length === 0) {
      requested = false
      return
    }
    const record = await measureNow()
    if (record !== null) requested = false
    // Aborted (playback started): again at the next idle second.
    schedule()
  }

  /** The `auto` benchmark suite: the probe now, as the app runs it, timed. */
  async function probeNow(): Promise<AutoProbe | null> {
    // The app's own probe may be running (a fresh profile is on Auto): it gives way.
    window.clearTimeout(idleTimer)
    probe?.abort()
    while (quality.checking) await new Promise((resolve) => setTimeout(resolve, 20))
    const started = performance.now()
    const start = quality.start
    if (start.levels.length === 0) {
      return { level: start.level, rule: start.rule, measured: [], ms: 0 }
    }
    const record = await measureNow()
    if (record === null) return null
    return {
      level: record.level,
      rule: record.rule,
      measured: record.measured,
      ms: Math.round(performance.now() - started),
    }
  }

  /** Once the engine has drawn: its GPU, and its frames for the governor. */
  function attachEngine(engine: Engine): void {
    quality.setGpu(engine.gpuInfo()?.renderer ?? null)
    engine.onInterval = (interval, isPlaying) =>
      quality.feed({ kind: 'frame', interval, playing: isPlaying })
    // Not before the first song has drawn (milestone 11 Phase 4): on a fresh profile the probe's
    // own engine would compile and draw while the song is still loading.
    afterFirstSongFrame(schedule)
  }

  function attachSession(session: PlaybackSession): void {
    unsubscribe.push(
      session.bus.on('timelineChange', ({ reason }) => {
        if (reason === 'play') {
          window.clearTimeout(idleTimer)
          probe?.abort()
        }
        if (reason === 'pause') event({ kind: 'pause' })
        if (reason === 'stop' || reason === 'end') event({ kind: 'stop' })
        if (reason === 'song') event({ kind: 'song' })
        if (reason === 'pause' || reason === 'stop' || reason === 'end') schedule()
      }),
      session.bus.on('loopWrap', () => event({ kind: 'loop' })),
    )
  }

  /** A playlist's crossfade seam (listening mode): a safe point. */
  function seam(): void {
    event({ kind: 'seam' })
  }

  /**
   * Test seam (`?stats=1`): a new play that stutters for long enough, then pauses, so the
   * governor steps down once, as it would (and the note shows, once per session).
   */
  function nudgeDown(): void {
    event({ kind: 'stop' })
    for (let ms = 0; ms < 8000; ms += 100) {
      quality.feed({ kind: 'frame', interval: 100, playing: true })
    }
    event({ kind: 'pause' })
  }

  watch(() => quality.current, apply)
  watch(() => quality.needsProbe, schedule)
  watch(
    () => quality.probeRequests,
    () => {
      requested = true
      schedule()
    },
  )

  onBeforeUnmount(() => {
    window.clearTimeout(idleTimer)
    probe?.abort()
    for (const off of unsubscribe) off()
    const engine = deps.engine()
    if (engine !== null) engine.onInterval = null
  })

  return { engineSettings, attachEngine, attachSession, seam, nudgeDown, probeNow }
}

/** Runs `then` once the page's first frame with a song is drawn (the 'pm-first-frame' mark). */
function afterFirstSongFrame(then: () => void): void {
  if (performance.getEntriesByName('pm-first-frame').length > 0) {
    then()
    return
  }
  const observer = new PerformanceObserver((list) => {
    if (list.getEntriesByName('pm-first-frame').length === 0) return
    observer.disconnect()
    then()
  })
  observer.observe({ type: 'mark' })
}
