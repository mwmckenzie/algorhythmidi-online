<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useRouter } from 'vue-router'

import type { SampleProgress } from '@/audio/SampleProgress'
import type { CommandId } from '@/core/commands/CommandId'
import { commandForEvent } from '@/core/commands/shortcutBindings'
import { fitOctaves } from '@/core/layout/fitOctaves'
import { panelsOver } from '@/core/layout/formFactorOf'
import type { TransportState } from '@/core/transport/TransportState'
import { Engine } from '@/engine/Engine'

import AppButton from '../components/AppButton.vue'
import IconButton from '../components/IconButton.vue'
import { formatTime } from '../format/formatTime'
import GeneratePanel from '../generate/GeneratePanel.vue'
import SongSwitch from '../generate/SongSwitch.vue'
import { isTypingTarget } from '../input/isTypingTarget'
import { keepsOwnKeys } from '../input/keepsOwnKeys'
import { keyCapture } from '../input/keyCapture'
import { layers } from '../input/layers'
import { usePlayfieldMouse } from '../input/usePlayfieldMouse'
import { useFormFactor } from '../layout/useFormFactor'
import type { LoadedSong } from '../playback/LoadedSong'
import type { PlaybackSession } from '../playback/PlaybackSession'
import { sampleOptions } from '../playback/sampleOptions'
import { RollingCagePlanner } from '../playback/RollingCagePlanner'
import { sceneSnapshot } from '../playback/sceneSnapshot'
import { sharedSession } from '../playback/sharedSession'
import { toAudioSettings } from '../playback/toAudioSettings'
import BarBeatCounter from '../player/BarBeatCounter.vue'
import HudMenuButton from '../player/HudMenuButton.vue'
import HudToggle from '../player/HudToggle.vue'
import { hudTextDue } from '../player/hudTextDue'
import type { Playhead } from '../player/Playhead'
import PlayerTimeline from '../player/PlayerTimeline.vue'
import PlayfieldSidebar from '../player/PlayfieldSidebar.vue'
import type { RenderStatus } from '../player/RenderStatus'
import { sameFields } from '../player/sameFields'
import { useIdleHide } from '../player/useIdleHide'
import { useAutoQuality } from '../quality/useAutoQuality'
import { useGeneratorStore } from '../stores/generatorStore'
import { useLibraryStore } from '../stores/libraryStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'
import { useUiStateStore } from '../stores/uiStateStore'
import { useReducedMotion } from '../theme/useReducedMotion'

/**
 * The studio: the highway with the source or the generated song on it, the transport, and the
 * generator (or the playfield settings) docked beside it. The engine and the playback session
 * stay outside Vue; the HUD reads them once a frame.
 */
const loadSettings = () => import('../settings/SettingsWindow.vue')
const SettingsWindow = defineAsyncComponent(loadSettings)

const TEMPO_MIN = 25
const TEMPO_MAX = 200
const TEMPO_STEP = 5

const router = useRouter()
const settings = useSettingsStore()
const library = useLibraryStore()
const generator = useGeneratorStore()
const toasts = useToastStore()
const ui = useUiStateStore()
const reducedMotion = useReducedMotion()
const form = useFormFactor()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

let session: PlaybackSession | null = null
let engine: Engine | null = null
const cleanups: (() => void)[] = []
let hudFrame = 0
let unmounted = false
const quality = useAutoQuality({
  engine: () => engine,
  session: () => session,
  canvas: () => canvas.value,
})

const loaded = shallowRef<LoadedSong | null>(null)
const error = ref('')
const settingsOpen = ref(false)
const settingsLoaded = ref(false)
const samplesReady = ref(false)
const sampleProgress = ref<SampleProgress>({ stage: 'loading', loaded: 0, total: 0 })
/** Play was asked for before the piano could: it starts when the samples are in. */
const waitingToPlay = ref(false)

// ── What is on the highway ──

const title = computed(() => {
  const entry = generator.source?.entry
  if (entry === undefined) return ''
  return generator.showing === 'generated' && generator.comparable
    ? `${entry.title} · seed ${generator.draft?.stored.seed}`
    : entry.title
})
const composer = computed(() => generator.source?.entry.composer ?? '')

/** Opens what the library says (the last song, or the one just chosen there). */
async function openSource(): Promise<void> {
  error.value = ''
  try {
    const target = await library.startEntry()
    const [opened] = await Promise.all([library.openSong(target.songId), generator.loadDraft()])
    if (unmounted) return
    generator.source = opened
    // The session starts the piano's downloads: not before the song has been read.
    attachSession()
    show()
    if (target.bar !== undefined) session?.transport.seekToBar(target.bar)
    void library.setLastOpened(target.songId, target.bar ?? null)
  } catch (e) {
    console.error("[studio] Couldn't open the song:", e)
    error.value = e instanceof Error ? e.message : String(e)
    attachSession()
  }
  if (!library.loaded && !unmounted) void library.refresh().catch(() => undefined)
}

/** Puts the source or the generated song on the highway; kept as it is if it's there already. */
function show(): void {
  const source = generator.source
  if (session === null || source === null) return
  const draft = generator.showing === 'generated' && generator.comparable ? generator.draft : null
  const song = draft?.song ?? source.song
  const handOf = draft?.handOf ?? source.handOf
  const override = draft === null ? source.override : null
  const hands = song.notes.map((n) => handOf(n)?.[0] ?? '-').join('')
  const key = JSON.stringify([song.id, hands, override])
  const prepared =
    session.songKey === key && session.song !== null
      ? session.song
      : session.load(song, { handOf, override, key })
  loaded.value = prepared
  engine?.setSong({
    notes: prepared.notes,
    ppq: song.ppq,
    barMap: prepared.barMap,
    pedalIntervals: prepared.pedalIntervals,
    endTick: song.durationTicks,
    handCages: prepared.handCages,
    rolling: true,
  })
  if (performance.getEntriesByName('pm-song').length === 0) performance.mark('pm-song')
  planCages()
  wakeHud()
}

/** Switching between the two keeps playing, from the start of the other. */
watch(
  () => generator.showing,
  () => {
    const playing = session?.transport.state === 'playing'
    show()
    if (playing) play()
  },
)

async function generate(): Promise<void> {
  // A click or a key is a gesture: the sound may start later, when the song is ready.
  void session?.unlock()
  const before = generator.showing
  if (!(await generator.generate()) || unmounted) return
  // Already on the generated one: the watcher above has nothing to see.
  if (before === 'generated') show()
  session?.transport.stop()
  // Over the highway, the panel would hide the song it just made.
  if (overPanels.value) closePanels()
  if (generator.playWhenReady) play()
}

async function keep(): Promise<void> {
  const draft = generator.draft
  if (!generator.comparable || draft === null || draft.stored.keptAs !== null) return
  if ((await generator.keep()) === null) error.value = library.error
  else toasts.show(`${draft.stored.title} is in the library`)
}

function toggleOriginal(): void {
  if (!generator.comparable) return
  generator.showing = generator.showing === 'original' ? 'generated' : 'original'
}

// ── Playing ──

function attachSession(): void {
  if (session !== null) return
  const playback = sharedSession()
  session = playback
  quality.attachSession(playback)
  playback.transport.setTempoPercent(tempoPercent.value)
  playback.setAudioSettings(toAudioSettings(settings.settings.audio))
  cleanups.push(
    playback.bus.on('timelineChange', ({ reason }) => {
      if (reason === 'pause' || reason === 'stop' || reason === 'end') rememberBar()
      engine?.setPlaying(playback.transport.state === 'playing')
      engine?.invalidate()
      wakeHud()
    }),
    playback.onSampleProgress((progress) => (sampleProgress.value = progress)),
  )
  playback.ready.then(
    () => {
      samplesReady.value = true
      if (waitingToPlay.value && !unmounted) play()
    },
    (e: unknown) => (error.value = `The piano couldn't be loaded: ${String(e)}`),
  )
}

function play(): void {
  waitingToPlay.value = !samplesReady.value
  if (samplesReady.value) void session?.play()
  else void session?.unlock()
}

function togglePlay(): void {
  if (waitingToPlay.value) waitingToPlay.value = false
  else if (session?.transport.state === 'playing') session.transport.pause()
  else play()
}

/** Where playback stopped, for the next visit: only the source's bars mean anything then. */
function rememberBar(): void {
  if (generator.showing === 'original') void library.setStoppedBar(hudCount.value.bar)
}

const tempoPercent = ref(100)
function setTempo(percent: number): void {
  tempoPercent.value = Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, percent))
  session?.transport.setTempoPercent(tempoPercent.value)
  wakeHud()
}

const metronomeOn = computed(() => settings.settings.audio.metronomeMode === 'always')
const toggleMetronome = () =>
  settings.set('audio.metronomeMode', metronomeOn.value ? 'off' : 'always')

// ── The HUD ──

const hudState = ref<TransportState>('stopped')
const hudCount = shallowRef({ bar: 1, beat: 1, beats: 4 })
const hudText = shallowRef({ time: '0:00', bpm: 0, meter: '' })
let hudTextAt = -Infinity
const tick = shallowRef(0)
const endTick = computed(() => Math.max(1, loaded.value?.song.durationTicks ?? 1))
const playhead: Playhead = {
  get tick() {
    return tick.value
  },
  get position() {
    return Math.min(1, Math.max(0, tick.value / endTick.value))
  },
}
const firstBar = computed(() => loaded.value?.barMap.firstBar ?? 1)
const lastBar = computed(() => Math.max(firstBar.value, loaded.value?.barMap.barCount ?? 1))
const length = computed(() => formatTime(loaded.value?.song.durationSeconds ?? 0))
/** Bar marks on the timeline, thinned out for a long song. */
const barTicks = computed(() => {
  const map = loaded.value?.barMap
  if (map === undefined) return []
  let step = 1
  while (lastBar.value / step > 80) step *= 2
  const out: number[] = []
  for (let bar = 1 + step; bar <= lastBar.value; bar += step)
    out.push(map.barStartTick(bar) / endTick.value)
  return out
})
const beatDigits = computed(() => {
  const map = loaded.value?.barMap
  if (map === undefined) return 1
  const most = Math.max(...map.meterSegments().map((s) => s.timeSignature.numerator))
  return String(most).length
})
const status = computed(() => {
  if (error.value !== '' || samplesReady.value) return ''
  const { loaded: done, total } = sampleProgress.value
  return total === 0 ? 'Loading the piano…' : `Loading the piano… ${done}/${total}`
})

function barAt(fraction: number): number {
  const map = loaded.value?.barMap
  return map === undefined
    ? 1
    : Math.min(lastBar.value, map.tickToPosition(fraction * endTick.value).bar)
}

function seekBar(bar: number): void {
  session?.transport.seekToBar(bar)
}

/** Asks for a HUD frame; while not playing it only follows changes. */
function wakeHud(): void {
  if (hudFrame === 0 && !unmounted) hudFrame = requestAnimationFrame(updateHud)
}

function updateHud(): void {
  hudFrame = 0
  const song = loaded.value
  if (session === null || song === null) return
  const { transport } = session
  if (transport.state === 'playing') wakeHud()
  const seconds = transport.position
  const now = Math.max(0, song.tempoMap.secondsToTick(seconds))
  const at = song.barMap.tickToPosition(now)
  const bar = Math.max(at.bar, song.barMap.firstBar)
  hudState.value = transport.state
  tick.value = now
  const count = { bar, beat: at.beat, beats: song.barMap.beatsPerBar(bar) }
  if (!sameFields(hudCount.value, count)) hudCount.value = count
  const time = performance.now()
  if (!hudTextDue(time, hudTextAt, transport.state === 'playing')) return
  hudTextAt = time
  const { numerator, denominator } = song.barMap.timeSignature(bar)
  const text = {
    time: formatTime(seconds),
    bpm: (song.tempoMap.bpmAt(now) * transport.tempoPercent) / 100,
    meter: `${numerator}/${denominator}`,
  }
  if (!sameFields(hudText.value, text)) hudText.value = text
}

const overControls = ref(false)
const controlsHidden = useIdleHide(
  () => {
    const { hideControls, hideControlsAfter } = settings.settings.appearance
    return hideControls ? hideControlsAfter * 1000 : null
  },
  () => hudState.value === 'playing' && !overControls.value && !settingsOpen.value,
)

// ── The scene ──

const planner = new RollingCagePlanner()
/** Where each hand sits over time, worked out in a worker when that style is on. */
function planCages(): void {
  const song = loaded.value
  const cages = settings.settings.handCages
  if (song === null || !cages.show || cages.style !== 'rolling') return
  planner
    .build(song, cages)
    .then((build) => {
      if (loaded.value === song && settings.settings.handCages === cages)
        engine?.setRollingCages(build)
    })
    .catch((e: unknown) => console.warn("[studio] Couldn't plan the hand cages:", e))
}

const overPanels = computed(() => panelsOver(form.value))
const panelOpen = computed(() => ui.generateOpen || ui.sidebarOpen)
/** A phone held upright fits the keyboard to the song, in whole octaves. */
const keyFit = computed(() =>
  form.value === 'phone-portrait' && loaded.value !== null
    ? fitOctaves(loaded.value.notes.map((n) => n.midi))
    : null,
)
watch(keyFit, (fit) => engine?.setKeyFit(fit))
/** Under a full page (Settings, the shortcuts) the scene rests. */
watch(
  () => ui.openPages.size > 0,
  (still) => engine?.setFrozen(still),
)
watch(reducedMotion, (reduced) => engine?.setReducedMotion(reduced))
watch(
  () => settings.settings,
  (now, before) => {
    engine?.applySettings(quality.engineSettings())
    if (now.audio !== before.audio) session?.setAudioSettings(toAudioSettings(now.audio))
    if (now.handCages !== before.handCages) planCages()
    wakeHud()
  },
)
watch(
  () => settings.noteColourSets,
  (sets) => engine?.setColourSets(sets),
)

function renderStatus(): RenderStatus | null {
  const info = engine?.renderInfo() ?? null
  return info === null ? null : { info, frameMs: engine?.stats().averageFrameMs ?? 0 }
}

// ── Commands ──

const openLibrary = () => void router.push({ name: 'library' })
function openSettings(): void {
  settingsLoaded.value = true
  settingsOpen.value = true
}
function editHands(): void {
  const songId = generator.source?.entry.songId
  if (songId !== undefined) void router.push({ name: 'hands', params: { songId } })
}
function openPlayfield(): void {
  settingsOpen.value = false
  ui.sidebarOpen = true
}
function closePanels(): void {
  ui.generateOpen = false
  ui.sidebarOpen = false
}
// "Change shortcuts…" from the cheat sheet on any page.
watch(
  () => ui.settingsTabRequest,
  (tab) => {
    if (tab !== null) openSettings()
  },
  { immediate: true },
)

const key = (id: CommandId) => settings.shortcutLabel(id)
const ACTIONS: Readonly<Partial<Record<CommandId, () => void>>> = {
  playPause: togglePlay,
  generate: () => void generate(),
  toggleOriginal,
  keepSong: () => void keep(),
  previousBar: () => session?.transport.prevBar(),
  nextBar: () => session?.transport.nextBar(),
  stop: () => session?.transport.stop(),
  tempoDown: () => setTempo(tempoPercent.value - TEMPO_STEP),
  tempoUp: () => setTempo(tempoPercent.value + TEMPO_STEP),
  tempoReset: () => setTempo(100),
  toggleMetronome,
  toggleGenerator: () => (ui.generateOpen = !ui.generateOpen),
  togglePlayfield: () => (ui.sidebarOpen = !ui.sidebarOpen),
  openLibrary,
  openSettings,
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented || keyCapture.value || layers.popupOpen() || ui.openPages.size > 0)
    return
  if (isTypingTarget(event.target) || keepsOwnKeys(event.target)) return
  const command = commandForEvent(settings.bindings, 'player', event)
  const action = command === null ? undefined : ACTIONS[command]
  if (action === undefined) return
  event.preventDefault()
  // Held down, Generate and the switches would run over and over.
  if (event.repeat && !['previousBar', 'nextBar', 'tempoUp', 'tempoDown'].includes(command ?? ''))
    return
  action()
}
usePlayfieldMouse(canvas)

onMounted(() => {
  engine = new Engine()
  engine.setColourSets(settings.noteColourSets)
  engine.applySettings(quality.engineSettings())
  engine.setReducedMotion(reducedMotion.value)
  engine.setTimeSource(() => session?.audibleTick() ?? 0)
  if (canvas.value !== null) {
    engine.mount(canvas.value)
    quality.attachEngine(engine)
    engine.setKeyFit(keyFit.value)
    const resize = new ResizeObserver(() => engine?.resize())
    resize.observe(canvas.value)
    cleanups.push(() => resize.disconnect())
  }
  if (sampleOptions().countStarts) {
    // Debug-only: lets a test read what the engine draws and what plays.
    Object.assign(window, {
      algorhythmidiEngineStats: () => engine?.stats(),
      algorhythmidiPosition: () => session?.transport.position ?? 0,
    })
  }
  // The browser starts sound only after a gesture.
  const unlock = () => void session?.unlock()
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pagehide', rememberBar)
  cleanups.push(
    () => window.removeEventListener('pointerdown', unlock),
    () => window.removeEventListener('keydown', onKeyDown),
    () => window.removeEventListener('pagehide', rememberBar),
  )
  void loadSettings()
  void openSource()
})

onBeforeUnmount(() => {
  unmounted = true
  cancelAnimationFrame(hudFrame)
  // The library shows the scene's last frame behind its glass.
  sceneSnapshot.value = engine?.captureFrame() ?? sceneSnapshot.value
  if (session?.transport.state === 'playing') session.transport.pause()
  for (const cleanup of cleanups) cleanup()
  engine?.dispose()
  engine = null
  session = null
})
</script>

<template>
  <main class="studio" :class="[form, { 'panels-over': overPanels }]">
    <div class="stage" :class="{ idle: controlsHidden }">
      <canvas ref="canvas" class="canvas" data-testid="stage" />
      <PlayerTimeline
        class="timeline-strip"
        :playhead="playhead"
        :loop="null"
        :ticks="barTicks"
        :bar="hudCount.bar"
        :first-bar="firstBar"
        :last-bar="lastBar"
        :bar-at="barAt"
        @seek-bar="seekBar"
      />

      <div class="side left">
        <section class="hud-text" aria-label="Song">
          <h1 class="title" :title="title" data-testid="hud-title">{{ title }}</h1>
          <p v-if="composer" class="sub composer" :title="composer">{{ composer }}</p>
          <SongSwitch class="switch" />
          <BarBeatCounter
            :bar="hudCount.bar"
            :beat="hudCount.beat"
            :pre-roll="false"
            :dot-beat="hudCount.beat"
            :dot-beats="hudCount.beats"
            :bar-digits="String(lastBar).length"
            :beat-digits="beatDigits"
          />
          <p class="sub bar-of">
            bar {{ hudCount.bar }} of <span data-testid="hud-bars">{{ lastBar }}</span> ·
            <span data-testid="hud-meter">{{ hudText.meter }}</span>
          </p>
        </section>
        <nav
          class="app-menu fades"
          :class="{ hidden: controlsHidden }"
          aria-label="App"
          @pointerenter="overControls = true"
          @pointerleave="overControls = false"
        >
          <HudMenuButton
            icon="spark"
            label="Generate panel"
            :shortcut="key('toggleGenerator')"
            :active="ui.generateOpen"
            data-testid="menu-generate"
            @click="ui.generateOpen = !ui.generateOpen"
          />
          <HudMenuButton
            icon="library"
            label="Library"
            :shortcut="key('openLibrary')"
            data-testid="menu-library"
            @click="openLibrary"
          />
          <HudMenuButton
            icon="sliders"
            label="Playfield panel"
            :shortcut="key('togglePlayfield')"
            :active="ui.sidebarOpen"
            data-testid="menu-playfield"
            @click="ui.sidebarOpen = !ui.sidebarOpen"
          />
          <HudMenuButton
            icon="settings"
            label="Settings"
            :shortcut="key('openSettings')"
            data-testid="menu-settings"
            @click="openSettings"
          />
          <HudMenuButton
            icon="keyboard"
            label="Keyboard shortcuts"
            :shortcut="key('showShortcuts')"
            data-testid="menu-shortcuts"
            @click="ui.shortcutsOpen = true"
          />
        </nav>
      </div>

      <div class="side right">
        <section class="hud-text tempo" aria-label="Tempo and time">
          <p class="bpm-line">
            <span class="bpm" data-testid="hud-bpm">{{ hudText.bpm.toFixed(0) }}</span>
            <span class="unit">bpm</span>
          </p>
          <p class="sub">
            <span data-testid="hud-position">{{ hudText.time }}</span> /
            <span data-testid="hud-length">{{ length }}</span>
          </p>
        </section>
        <section
          class="playback fades"
          :class="{ hidden: controlsHidden }"
          aria-label="Playback"
          @pointerenter="overControls = true"
          @pointerleave="overControls = false"
        >
          <div class="transport" role="toolbar" aria-label="Transport">
            <IconButton
              icon="stop"
              label="Stop"
              :shortcut="key('stop')"
              data-testid="stop"
              @click="session?.transport.stop()"
            />
            <IconButton
              icon="prevBar"
              label="Previous bar"
              :shortcut="key('previousBar')"
              @click="session?.transport.prevBar()"
            />
            <IconButton
              :icon="hudState === 'playing' || waitingToPlay ? 'pause' : 'play'"
              :label="
                waitingToPlay
                  ? 'Starts when the piano is in'
                  : hudState === 'playing'
                    ? 'Pause'
                    : 'Play'
              "
              :shortcut="key('playPause')"
              size="lg"
              variant="outline"
              data-testid="play-pause"
              @click="togglePlay"
            />
            <IconButton
              icon="nextBar"
              label="Next bar"
              :shortcut="key('nextBar')"
              @click="session?.transport.nextBar()"
            />
          </div>
          <div class="speed" role="group" aria-label="Tempo">
            <IconButton
              icon="minus"
              label="Slower"
              size="sm"
              :shortcut="key('tempoDown')"
              @click="setTempo(tempoPercent - TEMPO_STEP)"
            />
            <button
              type="button"
              class="percent"
              :class="{ changed: tempoPercent !== 100 }"
              title="Back to 100%"
              data-testid="tempo-percent"
              @click="setTempo(100)"
            >
              {{ tempoPercent }}%
            </button>
            <IconButton
              icon="plus"
              label="Faster"
              size="sm"
              :shortcut="key('tempoUp')"
              @click="setTempo(tempoPercent + TEMPO_STEP)"
            />
          </div>
          <HudToggle
            icon="metronome"
            :on="metronomeOn"
            name="Metronome"
            value="on"
            :rest="false"
            :shortcut="key('toggleMetronome')"
            :aria-pressed="metronomeOn"
            data-testid="toggle-metronome"
            @click="toggleMetronome"
          />
        </section>
        <p v-if="status" class="status" role="status" data-testid="hud-status">{{ status }}</p>
      </div>

      <!-- On a phone the panel is closed most of the time: Generate stays within reach. -->
      <AppButton
        v-if="overPanels && !panelOpen"
        class="quick-generate"
        variant="primary"
        icon="spark"
        :disabled="generator.source === null || generator.generating"
        data-testid="quick-generate"
        @click="generate"
        >{{ generator.generating ? 'Writing…' : 'Generate' }}</AppButton
      >
      <p v-if="error" class="stage-error" role="alert" data-testid="studio-error">{{ error }}</p>
    </div>

    <div v-if="overPanels && panelOpen" class="scrim" @click="closePanels" />
    <GeneratePanel
      v-if="ui.generateOpen"
      class="panel"
      @close="ui.generateOpen = false"
      @generate="generate"
      @keep="keep"
      @choose-song="openLibrary"
      @edit-hands="editHands"
    />
    <PlayfieldSidebar
      v-else-if="ui.sidebarOpen"
      class="panel"
      :render-status="renderStatus"
      @close="ui.sidebarOpen = false"
      @open-settings="openSettings"
    />
    <SettingsWindow
      v-if="settingsLoaded"
      v-model:open="settingsOpen"
      @open-playfield="openPlayfield"
    />
  </main>
</template>

<style scoped>
.studio {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg);
}

.stage {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: clip;
}

.stage.idle {
  cursor: none;
}

.canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.timeline-strip {
  position: absolute;
  top: var(--safe-top);
  right: calc(28px + var(--safe-right));
  left: calc(28px + var(--safe-left));
}

.side {
  position: absolute;
  top: calc(50px + var(--safe-top));
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.side > * {
  pointer-events: auto;
}

.left {
  left: calc(28px + var(--safe-left));
  max-width: 45%;
}

.right {
  right: calc(28px + var(--safe-right));
  align-items: flex-end;
}

.hud-text {
  color: var(--text-1);
  text-shadow: var(--text-shadow-hud);
}

.hud-text p {
  margin: 0;
}

.title {
  margin: 0;
  overflow: hidden;
  font-size: var(--text-lg);
  font-weight: var(--weight-medium);
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub {
  color: var(--text-3);
  font-size: var(--text-sm);
}

.composer {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.switch {
  margin: 10px 0 4px;
}

.hud-text .bar-of {
  margin-top: 6px;
}

.tempo {
  text-align: right;
}

.bpm {
  font-size: var(--text-hero);
  font-weight: var(--weight-light);
  letter-spacing: -0.02em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: var(--text-shadow-hud-number);
}

.unit {
  margin-left: 6px;
  color: var(--text-4);
  font-size: var(--text-sm);
}

.app-menu {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  margin-top: 32px;
}

.playback {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  margin-top: 28px;
}

.transport,
.speed {
  display: flex;
  align-items: center;
  gap: 6px;
  filter: var(--icon-shadow-hud);
}

.transport {
  margin-right: -9px;
}

.percent {
  min-width: 52px;
  min-height: max(28px, var(--target-min));
  border: 0;
  background: transparent;
  color: var(--text-2);
  font: inherit;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.percent.changed {
  color: var(--primary);
}

.percent:focus-visible {
  border-radius: 6px;
  outline: none;
  box-shadow: var(--focus-ring);
}

.fades {
  transition: opacity var(--dur-slow) var(--ease-out);
}

.fades.hidden {
  opacity: 0;
  pointer-events: none;
}

.status {
  margin: 8px 0 0;
  color: var(--text-3);
  font-size: var(--text-xs);
  text-shadow: var(--text-shadow-hud);
}

.stage-error {
  position: absolute;
  top: 40%;
  left: 50%;
  max-width: 80%;
  margin: 0;
  padding: 10px 16px;
  border-radius: 10px;
  background: rgb(5 7 15 / 85%);
  color: var(--danger);
  translate: -50% 0;
}

.quick-generate {
  position: absolute;
  top: calc(28px + var(--safe-top));
  left: 50%;
  min-height: 44px;
  translate: -50% 0;
}

/* Phones and tablets upright: a panel opens over the highway, which keeps its size. */
.scrim {
  position: absolute;
  z-index: 3;
  inset: 0;
  background: rgb(5 7 15 / 55%);
}

.studio.panels-over {
  grid-template-columns: minmax(0, 1fr);
}

.studio.panels-over > .panel {
  position: absolute;
  z-index: 4;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(calc(400px + var(--safe-right)), 100%);
  padding: var(--safe-top) var(--safe-right) var(--safe-bottom) 0;
  background: var(--bg);
}

/* A phone sideways: everything small, in the corners; the menu in a row. */
.phone-landscape {
  --text-hero: 34px;
}

.phone-landscape .side {
  top: calc(32px + var(--safe-top));
}

.phone-landscape .app-menu {
  flex-direction: row;
  margin-top: 8px;
}

.phone-landscape .playback {
  gap: 2px;
  margin-top: 6px;
}

.phone-landscape .composer,
.phone-landscape .bar-of {
  display: none;
}

/* A phone upright: the HUD in a band above the playfield, the menu a row at its foot. */
.phone-portrait {
  --text-hero: 34px;
  --hud-band: calc(318px + var(--safe-top));
}

.phone-portrait .canvas {
  position: absolute;
  top: var(--hud-band);
  height: calc(100% - var(--hud-band));
}

.phone-portrait .timeline-strip {
  right: 12px;
  left: 12px;
}

.phone-portrait .side {
  top: calc(36px + var(--safe-top));
}

.phone-portrait .left {
  left: 12px;
  max-width: calc(100% - 130px);
}

.phone-portrait .right {
  right: 12px;
  left: 12px;
  pointer-events: none;
}

.phone-portrait .playback {
  position: absolute;
  top: 132px;
  left: 0;
  flex-flow: row wrap;
  gap: 0 24px;
  justify-content: center;
  width: 100%;
  margin: 0;
}

.phone-portrait .transport {
  justify-content: center;
  width: 100%;
  margin-right: 0;
}

/* The counter says the bar already, and the transport needs the room. */
.phone-portrait .bar-of {
  display: none;
}

/* Over the far end of the highway: the keys stay in view. */
.phone-portrait .quick-generate {
  top: calc(var(--hud-band) + 10px);
}

.phone-portrait .app-menu {
  position: fixed;
  top: calc(270px + var(--safe-top));
  left: 0;
  flex-direction: row;
  justify-content: space-evenly;
  width: 100%;
  margin: 0;
}

.phone-portrait .status {
  position: absolute;
  top: 62px;
}

.phone-portrait.panels-over > .panel {
  top: auto;
  left: 0;
  width: 100%;
  height: min(72%, calc(100% - 64px));
  padding: 0 var(--safe-right) var(--safe-bottom) var(--safe-left);
  border-radius: 20px 20px 0 0;
  overflow: hidden;
}
</style>
