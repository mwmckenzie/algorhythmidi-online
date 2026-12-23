import {
  type BufferGeometry,
  type Mesh,
  type Material,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type ShaderMaterial,
  Vector3,
} from 'three'

import { probe } from '@/core/probe/probe'
import { mulberry32 } from '@/core/bench/mulberry32'
import { drawnLevel } from '@/core/quality/drawnLevel'
import type { Hand } from '@/core/hands/Hand'
import { EMPTY_COLOUR_SETS } from '@/core/color/EMPTY_COLOUR_SETS'
import type { NoteColourSets } from '@/core/color/NoteColourSets'
import { notePaletteColors } from '@/core/color/notePaletteColors'
import { DEFAULT_SETTINGS } from '@/core/settings/DEFAULT_SETTINGS'
import { fallbackFill } from '@/core/settings/fallbackFill'
import { frameCapMs } from '@/core/settings/frameCapMs'
import { QUALITY_LEVELS } from '@/core/settings/QUALITY_LEVELS'
import type { PlayerSettings } from '@/core/settings/PlayerSettings'
import { loopRepeatCount, MAX_LOOP_REPEATS, repeatActive } from '@/core/transport/loopRepeat'
import type { LoopWindow } from '@/core/transport/LoopWindow'

import type { CrossfadeBand } from '@/core/playlists/CrossfadeBand'
import type { BarMap } from '@/core/timing/BarMap'
import { frameDue } from '@/core/timing/frameDue'
import type { ProtectedZone } from '@/core/zone/ProtectedZone'
import { CageLayer } from './cages/CageLayer'
import { cageQuads } from './model/cageQuads'
import { handCageRegions } from './model/handCageRegions'
import type { PackedCages } from './model/PackedCages'
import { packCageQuads } from './model/packCageQuads'
import { placePackedCages } from './model/placePackedCages'
import type { RollingCageBuild } from './model/RollingCageBuild'
import { createTimeUniforms } from './createTimeUniforms'
import { NowLineEffects } from './effects/NowLineEffects'
import { FakeGlow } from './notes/FakeGlow'
import { PLAYFIELD_ORDER as ORDER } from './PLAYFIELD_ORDER'
import type { EngineSong } from './EngineSong'
import type { GpuInfo } from './GpuInfo'
import { Highway } from './Highway'
import { Keyboard } from './Keyboard'
import type { CameraPlacement } from './model/CameraPlacement'
import { cameraFit } from './model/cameraFit'
import { keyLayout } from './model/keyLayout'
import type { KeyFit } from '@/core/layout/KeyFit'
import { type KeyEffectSource, KeyEffectStates } from './model/KeyEffectStates'
import { KEYBOARD } from './model/KEYBOARD'
import { KeyStates } from './model/KeyStates'
import { lineColor } from './model/lineColor'
import { measureZone } from './model/measureZone'
import { twoBarsAheadTicks } from './model/twoBarsAheadTicks'
import { mergeSpans } from './model/mergeSpans'
import type { NoteInstance } from './model/NoteInstance'
import { noteInstances } from './model/noteInstances'
import { songClock } from './model/songClock'
import type { SongBuild } from './SongBuild'
import { unitsPerTick } from './model/unitsPerTick'
import { velocityScale } from './model/velocityScale'
import type { GlowTwin } from './GlowTwin'
import { NoteMask } from './notes/NoteMask'
import { BlackOutline } from './notes/BlackOutline'
import { LoopLines } from './lines/LoopLines'
import { PlaylistSeam } from './lines/PlaylistSeam'
import { LoopRepeat, type RepeatSource } from './LoopRepeat'
import type { TickWindow } from './model/NoteSpans'
import type { InstanceWindow } from './notes/InstanceWindow'
import { NoteLabelAtlas } from './names/NoteLabelAtlas'
import { type LabelCandidate, type LabelView, NoteNameLayer } from './names/NoteNameLayer'
import { BAR_START, labelRepeatRanks, RUN_START } from './model/labelRepeatRanks'
import { labelStackSlots } from './model/labelStackSlots'
import { placeLabels } from './model/placeLabels'
import type { LabelSnapshot } from './names/LabelSnapshot'
import { HeadLayer } from './notes/HeadLayer'
import { applyNoteStyle, createNoteStyleUniforms, notesEmit } from './notes/noteStyle'
import type { LetGo } from './notes/LetGo'
import { SustainLayer } from './notes/SustainLayer'
import type { RenderInfo } from './RenderInfo'
import { RenderPipeline } from './RenderPipeline'
import { NoteColors } from './NoteColors'
import { srgb } from './srgb'

const FOV_DEG = 40
/** Bigger jumps than this (seeks, loop wraps) are not "notes being reached": no sparks. */
const MAX_SPARK_JUMP_QUARTERS = 2
const STATS_WINDOW = 120
/** Bar/beat lines also cover a few bars before tick 0, for pre-roll count-ins. */
const PRE_SONG_BARS = 4
/** White-lane notes sit just above the highway surface and its lines. */
const WHITE_LANE_Y = 0.01
/** Black-lane notes: on the highway too, a hair above the white ones (a safety margin only). */
const BLACK_LANE_Y = WHITE_LANE_Y + 0.002
/** Room over the largest window a song shows, when the window buffers are sized. */
const PRESIZE_HEADROOM = 1.25
/** "Paused for ages": with a pinned animation clock, paused frames show every pulse settled. */
const SETTLED_SECONDS = 1e3

interface Onset {
  readonly tick: number
  readonly midi: number
  readonly velocity: number
}

interface SongParts {
  readonly ppq: number
  readonly barMap: BarMap
  /**
   * The look-ahead and label reach its culling windows were sized for ('' none yet): a song built
   * ahead is sized ahead too (milestone 11 Phase 4), so showing it doesn't.
   */
  presizedFor: string
  readonly highway: Highway
  readonly pedals: CageLayer
  /** Each hand's cages (milestone 10); visibility is set per frame from the settings. */
  readonly handCages: { readonly right: CageLayer; readonly left: CageLayer }
  /**
   * Both cage styles' instances (milestone 11.5), so switching the style swaps a buffer and
   * rebuilds nothing else: By bar's from the song, Rolling's once the plan arrives (none until
   * then). `planned`: Rolling is planned for this song (not yet for a playlist timeline, which
   * keeps By bar).
   */
  readonly cageStyles: {
    readonly byBar: Readonly<Record<Hand, PackedCages>>
    rolling: Readonly<Record<Hand, PackedCages>> | null
    /** The build placed (milestone 15): the same one again places nothing. */
    placed: RollingCageBuild | null
    /** Where Rolling's hands let go of notes the pedal holds (by note id), with its plan. */
    letGo: LetGo
    /** The loop whose own plan Rolling's has inside it (tests: `?stats=1`), or null. */
    loop: { readonly startTick: number; readonly endTick: number } | null
    readonly planned: boolean
    shown: 'byBar' | 'rolling' | 'none'
  }
  readonly sustains: { readonly white: SustainLayer; readonly black: SustainLayer }
  readonly heads: { readonly white: HeadLayer; readonly black: HeadLayer }
  /** Raised black-lane sustains (milestone 9.2), shown instead of the flat ones when on. */
  readonly ridges: HeadLayer
  readonly outline: BlackOutline
  /** Lite's halos around glowing heads, instead of bloom (milestone 11 Phase 3). */
  readonly fakeGlow: { readonly white: FakeGlow; readonly black: FakeGlow }
  readonly names: { readonly white: NoteNameLayer; readonly black: NoteNameLayer }
  /** The notes in the stencil buffer, so cages never draw under them. */
  readonly masks: readonly NoteMask[]
  /** The layers that draw only the notes in view; labels reach further than their notes. */
  /**
   * The culled layers. `clipped`: a region drawn from the clip line, not left out when it
   * starts before it (cages): a loop repeat takes every one that overlaps its iteration.
   */
  readonly windows: readonly {
    readonly layer: InstanceWindow
    readonly labels: boolean
    readonly clipped?: boolean
  }[]
  readonly keyStates: KeyStates
  /** Note onsets sorted by tick, for sparks and key re-strikes. */
  readonly onsets: readonly Onset[]
}

/**
 * The Three.js scene behind the player. Imperative and non-reactive: the UI calls mount(),
 * setSong(), applySettings(), resize() and dispose(). Each animation frame it reads the song
 * position from the time source; it never drives timing. Not playing, it draws only until
 * everything has come to rest, then when something changes (invalidate()). requestAnimationFrame
 * stops in hidden tabs, so rendering pauses there while audio keeps playing.
 */
/** The longest a frame waits for programs compiling in the background (compileAhead). */
const COMPILE_WAIT_MS = 4000

/** The page's first frame with a song is marked once ('pm-first-frame'). */
let firstFrameMarked = false

/** No note let go of: every tail drawn as held by its hand. */
const NO_LET_GO: LetGo = () => undefined
/** No cages: Rolling before its build arrives. */
const NO_CAGES = packCageQuads([])
/** Rolling's cages fade in over this when their build arrives (milestone 15). */
const CAGE_FADE_MS = 250

export class Engine {
  private pipeline: RenderPipeline | null = null
  private readonly scene = new Scene()
  /** Glow twins only (brief decision 109): the bloom pass draws this, not the main scene. */
  private readonly glowScene = new Scene()
  /** Lit borders and note-name labels, over the finished frame (RenderPipeline's overlay). */
  private readonly labelScene = new Scene()
  /** Bloom state the twins were last synced for; null = sync on the next frame. */
  private glowSyncedFor: boolean | null = null
  private readonly camera = new PerspectiveCamera(FOV_DEG, 1, 0.5, 1000)
  private readonly time = createTimeUniforms()
  private readonly noteStyle = createNoteStyleUniforms()
  private readonly atlas = new NoteLabelAtlas()
  /** Note colours (the palette), shared by everything drawn in a note's colour. */
  private readonly noteColors = new NoteColors()
  private colourSets: NoteColourSets = EMPTY_COLOUR_SETS
  /** The song whose baked colours match `noteColors`, and at which palette version. */
  private recolored: { song: SongParts | null; version: number } = { song: null, version: -1 }
  private readonly keyboard = new Keyboard(this.atlas.texture, this.noteColors)
  private readonly effects = new NowLineEffects(this.time, DEFAULT_SETTINGS.render.particleBudget)
  private readonly keyEffects = new KeyEffectStates()
  private song: SongParts | null = null
  /** What `song` was built from: a test rebuilds it at once to check a build ahead (Phase 4). */
  private shownSong: EngineSong | null = null
  /** The active loop on the highway (milestone 9.2), or null. */
  private loopWindow: LoopWindow | null = null
  private readonly loopRepeat = new LoopRepeat(this.time)
  private readonly loopLines = new LoopLines(this.time, 2 * (MAX_LOOP_REPEATS + 1), ORDER.loopLines)
  /** The playlist seam and crossfade band (milestone 9.5). */
  private readonly seam = new PlaylistSeam(this.time, ORDER.loopLines)
  private settings: PlayerSettings = DEFAULT_SETTINGS
  private keyboardKey = ''
  private placement: CameraPlacement | null = null
  /** The keys the camera frames (milestone 13: a phone upright fits the song); null for all 88. */
  private keySpan: { readonly left: number; readonly right: number } | null = null
  /** The song's bars, for the protected zone's reach (two bars ahead). */
  private barMap: BarMap | null = null
  private timeSource: () => number = () => 0
  private guides = false
  /** Test seam: false draws every note of the song. */
  private culling = true
  /** Test seam: cuts the window short at one edge, to prove the pixel comparison notices. */
  private breakWindow: 'near' | 'far' | null = null
  /** What the window buffers were last sized for (look-ahead and label reach), per song. */
  /** The materials compileAhead last compiled (materialSignature). */
  private compiledSignature = ''
  /**
   * Rolling's cages fading in (milestone 15): the frame time they started at, -1 until the next
   * frame (the first that draws them), null when none is.
   */
  private cageFadeFrom: number | null = null
  /**
   * When the song was set and its rolling cages were placed, how long placing took and the
   * first frame that drew them (milestone 15: the bench, `?stats=1`).
   */
  private rollingTimes: {
    setAt: number
    placedAt: number | null
    placeMs: number | null
    firstFrameMs: number | null
  } = { setAt: 0, placedAt: null, placeMs: null, firstFrameMs: null }
  private timeCageFrame = false
  private reducedMotion = false
  private fixedAnimationTime: number | null = null
  /** Capture mode (test seam): frames come only from captureStep(), on a synthetic clock. */
  private capturing = false
  private captureNow = 0
  /** The transport is playing (setPlaying); paused, the frame settles (brief decision 119). */
  private playing = false
  /** Playback resumed since the last frame: notes up to the paused position don't pulse. */
  private resumed = false
  /** Overlap-pass frame number and the label layout it was placed for (layoutNames). */
  private labelFrame = 0
  private labelLayoutKey = ''
  /** Seconds of looping animation (advances only while playing). */
  private loopClock = 0
  /** Wall-clock seconds since playback paused. */
  private pausedFor = 0
  /** The animation frame asked for; 0: none. */
  private frame = 0
  /** Frozen, every change draws a single frame, whatever still moves (Welcome's backdrop). */
  private frozen = false
  /** Draws every frame, at rest too (the benchmark measures a frame's cost). */
  private alwaysDraw = false
  /** The position moved in the last frame: what follows it (label room) gets one more. */
  private moved = false
  private dprQuery: MediaQueryList | null = null
  private rendered = 0
  private lastTick: number | null = null
  private lastFrameAt: number | null = null
  /** The frame cap's interval (milestone 11 Phase 3), or null; and when a frame was last drawn. */
  private capMs: number | null = null
  private drawnAt: number | null = null
  /**
   * Materials whose programs are compiling in the background (compileAhead): a frame waits for
   * them, except while playing.
   */
  private compiling: Set<Material> | null = null
  private readonly frameMs: number[] = []
  private readonly intervalMs: number[] = []
  /** Called after every drawn frame (the benchmark, the perf overlay): its timestamp and CPU ms. */
  onFrame: ((now: number, cpuMs: number) => void) | null = null
  /** Each frame's interval and whether the song was playing (Auto's governor, Phase 3b). */
  onInterval: ((interval: number, playing: boolean) => void) | null = null
  private sizeObserver: ResizeObserver | null = null
  /** Device pixel ratio the drawing buffer was last sized for. */
  private sizedForDpr = 0

  constructor() {
    this.scene.add(
      this.keyboard.group,
      this.effects.group,
      this.loopLines.mesh,
      this.seam.lines.mesh,
      this.seam.band,
    )
    this.labelScene.add(this.seam.label)
    this.effects.setKeyTops(this.keyboard.keyBodies)
    this.effects.recolor(this.noteColors)
    // Key labels fit their key by the names' widths, which change once the font has loaded.
    this.atlas.onDraw = () => {
      this.keyboard.setGlyphWidths(this.atlas.glyphEms)
      this.invalidate()
    }
    this.keyboard.setGlyphWidths(this.atlas.glyphEms)
  }

  mount(canvas: HTMLCanvasElement): void {
    this.pipeline = new RenderPipeline(
      canvas,
      this.scene,
      this.glowScene,
      this.camera,
      this.labelScene,
    )
    this.pipeline.onChange = () => this.invalidate()
    this.pipeline.overlayDepth = () => this.keyboard.inputBorders.any
    this.applySettings(this.settings)
    // Size changes in device pixels (window resize, browser zoom); where the browser can't
    // observe the device-pixel box, the CSS box. A device-pixel-ratio change alone has its own
    // listener (not every browser reports it to observers), and draw() checks it too.
    this.sizeObserver = new ResizeObserver(() => this.resize())
    try {
      this.sizeObserver.observe(canvas, { box: 'device-pixel-content-box' })
    } catch {
      this.sizeObserver.observe(canvas)
    }
    this.watchDpr()
    // What a browser may have dropped while the tab was hidden or the context lost. The
    // renderer's own listener was added first, so it has restored its state by then.
    document.addEventListener('visibilitychange', this.invalidate)
    canvas.addEventListener('webglcontextrestored', this.invalidate)
    this.invalidate()
  }

  /** A device-pixel-ratio change draws a frame (which sizes the buffer). */
  private readonly watchDpr = (): void => {
    this.dprQuery?.removeEventListener('change', this.watchDpr)
    this.dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    this.dprQuery.addEventListener('change', this.watchDpr)
    this.invalidate()
  }

  /** Song position source, in ticks; called once per frame. */
  setTimeSource(source: () => number): void {
    this.timeSource = source
  }

  /**
   * A new song. `continuity` (a playlist timeline swapped mid-song, milestone 9.5) keeps what's in
   * flight: particles and pulses go on, and the tick history moves by `shiftTicks` (the rebased
   * timeline's ticks are the old ones minus that), so the swap isn't read as a seek. `built`: the
   * song's parts, built ahead in steps by prepareSong (milestone 11 Phase 4, the playlist seam).
   */
  setSong(
    song: EngineSong,
    continuity: { readonly shiftTicks: number } | null = null,
    built: SongBuild | null = null,
  ): void {
    const lastTick = this.lastTick
    // A new song (not a timeline swapped mid-song): its rolling cages are timed afresh.
    if (continuity === null) {
      this.rollingTimes = {
        setAt: performance.now(),
        placedAt: null,
        placeMs: null,
        firstFrameMs: null,
      }
      this.cageFadeFrom = null
    }
    const parts =
      built instanceof PendingSong && built.song === song
        ? built.finish()
        : runSteps(this.buildSteps(song))
    // The old song leaves the scene now but is disposed only after the new one has compiled
    // (milestone 11 Phase 4): its materials keep their programs alive, so the new song's
    // identical materials reuse them instead of building them again (the playlist seam).
    const old = this.song
    if (old !== null) this.removeSong(old)
    this.barMap = song.barMap
    this.song = parts
    this.shownSong = song
    const s = this.song
    this.scene.add(
      s.highway.group,
      s.pedals.mesh,
      s.handCages.right.mesh,
      s.handCages.left.mesh,
      s.sustains.white.mesh,
      s.heads.white.mesh,
      s.outline.mesh,
      s.sustains.black.mesh,
      s.ridges.mesh,
      s.heads.black.mesh,
      s.fakeGlow.white.mesh,
      s.fakeGlow.black.mesh,
      ...s.masks.map((m) => m.mesh),
    )
    this.labelScene.add(s.names.white.mesh, s.names.black.mesh)
    this.loopRepeat.setSources(this.repeatSources(s))
    if (continuity === null) {
      this.lastTick = null
      this.effects.clear()
    } else {
      this.lastTick = lastTick === null ? null : lastTick - continuity.shiftTicks
      this.time.uJumpTick.value -= continuity.shiftTicks
    }
    this.applySettings(this.settings)
    if (old !== null) this.releaseSong(old)
    this.invalidate()
  }

  /**
   * Builds a song's parts in steps, for setSong (milestone 11 Phase 4): call step() between frames
   * until it returns true; nothing is shown until setSong. A build not shown: discard() it.
   */
  prepareSong(song: EngineSong): SongBuild {
    return new PendingSong(song, this.preparedSteps(song), (parts) => this.releaseSong(parts))
  }

  /** A song built ahead, its culling windows sized too, so the seam's swap doesn't size them. */
  private *preparedSteps(song: EngineSong): Generator<void, SongParts> {
    const parts = yield* this.buildSteps(song)
    yield
    yield* this.presizeSteps(parts, false)
    return parts
  }

  /** A song's parts, each layer a step: nothing here touches the scenes. */
  private *buildSteps(song: EngineSong): Generator<void, SongParts> {
    const instances = noteInstances(song.notes, song.ppq)
    const white = instances.filter((n) => !n.isBlack)
    const black = instances.filter((n) => n.isBlack)
    // Label stack slots and runs of repeated notes come from the music, across both lane
    // colours (brief decision 114); by default the first of a run in each bar is labelled.
    const ranks = labelRepeatRanks(
      instances,
      song.ppq,
      (tick) => song.barMap.tickToPosition(tick).bar,
    )
    const lanes = instances.map((n) => ({ startTick: n.startTick, centre: n.x + n.width / 2 }))
    /** Stack slots among the notes ranked at least `rank` (the ones a choice labels). */
    const slotsFrom = (rank: number) => {
      const labelled = instances.flatMap((_, i) => ((ranks[i] ?? 0) >= rank ? [i] : []))
      const slots = new Uint8Array(instances.length)
      labelStackSlots(labelled.map((i) => lanes[i] ?? { startTick: 0, centre: 0 })).forEach(
        (slot, k) => (slots[labelled[k] ?? 0] = slot),
      )
      return slots
    }
    const choiceSlots = {
      first: slotsFrom(RUN_START),
      bar: slotsFrom(BAR_START),
      all: slotsFrom(0),
    }
    const pick = (slots: Uint8Array, black: boolean) =>
      Uint8Array.from(slots.filter((_, i) => instances[i]?.isBlack === black))
    const slotsOf = (black: boolean) => ({
      first: pick(choiceSlots.first, black),
      bar: pick(choiceSlots.bar, black),
      all: pick(choiceSlots.all, black),
    })
    const ranksOf = (black: boolean) => pick(ranks, black)
    const { barMap } = song
    const barTicks = song.ppq * 4
    const beats = barMap
      .beatTicksBetween(-PRE_SONG_BARS * barTicks, song.endTick + barTicks)
      .map((tick) => ({ tick, isBar: barMap.tickToPosition(tick).beat === 1 }))
    yield
    const sustains = {
      white: new SustainLayer(
        white,
        this.time,
        this.noteStyle,
        ORDER.whiteSustains,
        this.noteColors,
      ),
      black: new SustainLayer(
        black,
        this.time,
        this.noteStyle,
        ORDER.blackSustains,
        this.noteColors,
      ),
    }
    yield
    const heads = {
      white: new HeadLayer(white, this.time, this.noteStyle, ORDER.whiteHeads, this.noteColors),
      black: new HeadLayer(black, this.time, this.noteStyle, ORDER.blackHeads, this.noteColors),
    }
    yield
    const ridges = new HeadLayer(
      black,
      this.time,
      this.noteStyle,
      ORDER.blackRidges,
      this.noteColors,
      true,
    )
    yield
    const names = {
      white: new NoteNameLayer(
        white,
        this.time,
        this.atlas.texture,
        ORDER.whiteNames,
        slotsOf(false),
        ranksOf(false),
      ),
      black: new NoteNameLayer(
        black,
        this.time,
        this.atlas.texture,
        ORDER.blackNames,
        slotsOf(true),
        ranksOf(true),
      ),
    }
    yield
    const outline = new BlackOutline(black, this.time, ORDER.outline)
    const fakeGlow = {
      white: new FakeGlow(sustains.white, ORDER.fakeGlow),
      black: new FakeGlow(sustains.black, ORDER.fakeGlow),
    }
    const masked = [sustains.white, sustains.black, ridges, heads.white, heads.black]
    const masks = masked.map((layer) => {
      const mask = new NoteMask(layer.mesh, ORDER.noteMasks)
      layer.window.follow(mask.mesh)
      return mask
    })
    yield
    // The pedal cage (brief decision 116): full width while the pedal is down.
    const pedals = new CageLayer(
      mergeSpans(song.pedalIntervals).map((s) => ({
        startTick: s.startTick,
        endTick: s.endTick,
        lowMidi: null,
        highMidi: null,
      })),
      this.time,
      this.noteStyle,
      { y: 0.003, renderOrder: ORDER.pedalCages },
    )
    // Just above the pedal cage, so the two never z-fight.
    yield
    const handCages = {
      right: new CageLayer(handCageRegions(song.handCages.right), this.time, this.noteStyle, {
        y: 0.0036,
        renderOrder: ORDER.rightHandCage,
      }),
      left: new CageLayer(handCageRegions(song.handCages.left), this.time, this.noteStyle, {
        y: 0.0036,
        renderOrder: ORDER.leftHandCage,
      }),
    }
    return {
      ppq: song.ppq,
      highway: new Highway(beats, this.time),
      pedals,
      cageStyles: {
        byBar: {
          right: packCageQuads(cageQuads(handCageRegions(song.handCages.right))),
          left: packCageQuads(cageQuads(handCageRegions(song.handCages.left))),
        },
        rolling: null,
        placed: null,
        letGo: NO_LET_GO,
        loop: null,
        planned: song.rolling === true,
        shown: 'byBar',
      },
      barMap: song.barMap,
      presizedFor: '',
      handCages,
      sustains,
      heads,
      ridges,
      masks,
      outline,
      fakeGlow,
      names,
      windows: [
        ...[...masked, outline].map((l) => ({ layer: l.window, labels: false })),
        // The cages are culled like the notes (milestone 11.5, plan step 3).
        ...[pedals, handCages.right, handCages.left].map((l) => ({
          layer: l.window,
          labels: false,
          clipped: true,
        })),
        { layer: names.white.window, labels: true },
        { layer: names.black.window, labels: true },
      ],
      keyStates: new KeyStates(instances),
      onsets: onsetsOf(instances),
    }
  }

  /**
   * Shows a loop on the highway (milestone 9.2): the window comes from the transport's loop and
   * pre-roll (loopWindowFor), null without a loop. Takes effect on the next frame drawn, the
   * same frame that shows the transport's jump to the loop start.
   */
  setLoop(window: LoopWindow | null): void {
    const a = this.loopWindow
    if (
      a === window ||
      (a !== null &&
        window !== null &&
        a.startTick === window.startTick &&
        a.endTick === window.endTick &&
        a.preStartTick === window.preStartTick)
    ) {
      return
    }
    this.loopWindow = window
    this.invalidate()
  }

  /**
   * The playlist seam (milestone 9.5): where the next song starts, with its label, and the
   * crossfade band where both songs sound (the ending song's notes dim through it). Null: none.
   */
  setPlaylistSeam(
    seam: { readonly tick: number; readonly label: string } | null,
    band: CrossfadeBand | null,
  ): void {
    this.seam.set(seam, band)
    this.invalidate()
  }

  /**
   * The hand cages as drawn (tests, `?stats=1`): instances and visibility per hand, and their
   * draw order against the pedal cage and the first note layer.
   */
  handCageInfo(): {
    readonly right: { readonly count: number; readonly visible: boolean }
    readonly left: { readonly count: number; readonly visible: boolean }
    readonly order: { readonly pedal: number; readonly cages: number; readonly notes: number }
    readonly style: 'byBar' | 'rolling' | 'none'
    readonly rollingLoop: { readonly startTick: number; readonly endTick: number } | null
    /** How far in their fade-in the hand cages are, 0–1 (milestone 15): 1 when not fading. */
    readonly appear: number
    /** The notes are masked out of the cages (NoteMask). */
    readonly masked: boolean
  } | null {
    const song = this.song
    if (song === null) return null
    const info = (layer: CageLayer) => ({
      count: layer.count,
      visible: layer.mesh.visible,
    })
    return {
      right: info(song.handCages.right),
      left: info(song.handCages.left),
      style: song.cageStyles.shown,
      rollingLoop: song.cageStyles.loop,
      appear: song.handCages.right.appear,
      masked: song.masks.some((m) => m.mesh.visible),
      order: {
        pedal: song.pedals.mesh.renderOrder,
        cages: song.handCages.right.mesh.renderOrder,
        notes: Math.min(song.sustains.white.mesh.renderOrder, song.heads.white.mesh.renderOrder),
      },
    }
  }

  /**
   * A song's rolling hand cages (milestone 11.5), built in the cages worker (milestone 15);
   * drawn while the Cage style is Rolling. Null drops them (a new plan on its way). Only placed
   * here: the arrays are wrapped as they came, and the same build again places nothing.
   */
  setRollingCages(build: RollingCageBuild | null): void {
    const song = this.song
    if (song === null || !song.cageStyles.planned || song.cageStyles.placed === build) return
    probe.span('cages: place', () => {
      const started = performance.now()
      const appearing = song.cageStyles.rolling === null
      song.cageStyles.placed = build
      song.cageStyles.loop = build?.loop ?? null
      const holds = new Map(build?.pedalHolds.map((h) => [h.id, h.from]) ?? [])
      song.cageStyles.letGo = (n) => holds.get(n.id)
      song.cageStyles.rolling = build?.cages ?? null
      this.showRolling(song, appearing)
      this.timePlacement(started)
    })
  }

  /**
   * When the song was set and its rolling cages were placed, how long placing took and the CPU
   * time of the first frame that drew them, ms (milestone 15: the bench). Null: not yet.
   */
  rollingTiming(): {
    readonly placedAfterMs: number | null
    readonly placeMs: number | null
    readonly firstFrameMs: number | null
  } {
    const t = this.rollingTimes
    const round = (v: number | null) => (v === null ? null : Number(v.toFixed(1)))
    return {
      placedAfterMs: t.placedAt === null ? null : round(t.placedAt - t.setAt),
      placeMs: round(t.placeMs),
      firstFrameMs: round(t.firstFrameMs),
    }
  }

  private timePlacement(started: number): void {
    const now = performance.now()
    this.rollingTimes.placedAt ??= now
    this.rollingTimes.placeMs ??= now - started
    this.timeCageFrame = this.rollingTimes.firstFrameMs === null
  }

  /**
   * A playlist timeline's rolling hand cages (milestone 11.5): each song's own build, in song
   * ticks, placed on the timeline as its notes are (its deck, its ticks, nothing new from the
   * middle of an overlap), so its cages fade with it through the crossfade band.
   */
  setRollingTimeline(
    parts: readonly {
      readonly build: RollingCageBuild
      readonly deck: number
      readonly toTick: (songTick: number) => number
      readonly starts: (songTick: number) => boolean
    }[],
    /** A song built ahead (prepareSong, finished) instead of the one shown: Phase 4. */
    onto: SongBuild | null = null,
  ): boolean {
    const song = onto === null ? this.song : onto instanceof PendingSong ? onto.built : null
    if (song === null || !song.cageStyles.planned) return false
    const started = performance.now()
    const placed = (hand: Hand) =>
      placePackedCages(
        parts.map((p) => ({
          cages: p.build.cages[hand],
          deck: p.deck,
          toTick: p.toTick,
          starts: p.starts,
        })),
      )
    // A song may come back later on the timeline: its notes are told apart by their ends.
    const holds = new Map<string, number>()
    for (const p of parts) {
      for (const h of p.build.pedalHolds) {
        if (p.starts(h.from)) holds.set(`${h.id}@${p.toTick(h.end)}`, p.toTick(h.from))
      }
    }
    const appearing = song.cageStyles.rolling === null
    song.cageStyles.placed = null
    song.cageStyles.loop = null
    song.cageStyles.letGo = (n) => holds.get(`${n.id}@${n.endTick}`)
    song.cageStyles.rolling = { right: placed('right'), left: placed('left') }
    if (song === this.song) {
      this.showRolling(song, appearing)
      this.timePlacement(started)
    } else {
      // Not shown yet: its cage buffers are made now, not at its swap.
      song.cageStyles.shown = 'none'
      this.applyHandCages(song, this.settings)
    }
    return true
  }

  /** Swaps in new rolling cages if Rolling is showing (or waiting); the glow twins follow. */
  private showRolling(song: SongParts, appearing = false): void {
    song.cageStyles.shown = 'none'
    this.applyHandCages(song, this.settings)
    this.syncStencil(song, this.settings)
    // Arriving where none were (the plan took seconds): a short fade in, not a pop (milestone
    // 15). Never in reduced motion or on a pinned clock (tests, captures): there, at once.
    const fade =
      appearing &&
      drawsRolling(song) &&
      !this.reducedMotion &&
      this.fixedAnimationTime === null &&
      !this.capturing &&
      !this.frozen
    this.cageFadeFrom = fade ? -1 : null
    this.setCageAppear(song, fade ? 0 : 1)
    this.syncGlow()
    this.invalidate()
  }

  /**
   * The note masks, on while any cage shows (brief decision 115). After every change of what
   * shows: the settings, and Rolling's cages, whose plan arrives after the song is set.
   */
  private syncStencil(song: SongParts, settings: PlayerSettings): void {
    const { pedal } = settings
    const cageShown =
      (pedal.show && (pedal.fillOpacity > 0 || pedal.border)) ||
      song.handCages.right.mesh.visible ||
      song.handCages.left.mesh.visible
    // Minimal draws cages as plain quads behind the notes: no stencil pass, no note masks.
    const stencil = QUALITY_LEVELS[drawnLevel(settings.render.quality)].draw.cages === 'stencil'
    for (const cage of [song.pedals, song.handCages.right, song.handCages.left]) {
      cage.setStencil(stencil)
    }
    for (const mask of song.masks) mask.sync(cageShown && stencil)
  }

  private setCageAppear(song: SongParts, amount: number): void {
    song.handCages.right.setAppear(amount)
    song.handCages.left.setAppear(amount)
  }

  /** Advances Rolling's fade in (milestone 15), from the frame that first draws the cages. */
  private stepCageFade(song: SongParts, now: number): void {
    if (this.cageFadeFrom === null) return
    // A pinned clock or capture mode began during a fade (tests, captures): its frames don't
    // advance time, so a fade would never end there; it's over at once (fix found in milestone 16).
    if (this.fixedAnimationTime !== null || this.capturing || this.frozen) {
      this.cageFadeFrom = null
      this.setCageAppear(song, 1)
      return
    }
    if (this.cageFadeFrom < 0) this.cageFadeFrom = now
    const t = Math.min(1, (now - this.cageFadeFrom) / CAGE_FADE_MS)
    // Ease out: most of it early, settling in.
    this.setCageAppear(song, 1 - (1 - t) ** 2)
    if (t >= 1) this.cageFadeFrom = null
  }

  /**
   * The hand cages' visibility and style (milestone 10), read at render time from the settings:
   * the toggles never rebuild anything.
   */
  private applyHandCages(song: SongParts, settings: PlayerSettings): void {
    const cages = settings.handCages
    const { appearance } = settings
    const styles = song.cageStyles
    // Rolling draws no cages until its plan arrives: never a visible swap of styles.
    const wanted =
      cages.style === 'rolling' && styles.planned
        ? styles.rolling === null
          ? 'none'
          : 'rolling'
        : 'byBar'
    if (wanted !== styles.shown) {
      styles.shown = wanted
      for (const hand of ['right', 'left'] as const) {
        const quads =
          wanted === 'byBar'
            ? styles.byBar[hand]
            : wanted === 'rolling'
              ? styles.rolling?.[hand]
              : undefined
        song.handCages[hand].setPacked(quads ?? NO_CAGES)
      }
      // New instances: the cages' culling buffers are sized again (not while playing, as a rule:
      // a plan arriving while playing is the exception). Only theirs: nothing else changed.
      runSteps(this.presizeSteps(song, true))
      // The pedal's tails (milestone 11.5) go with Rolling's cages: a note outside By bar's
      // cages is never drawn as let go.
      const letGo = wanted === 'rolling' ? styles.letGo : NO_LET_GO
      for (const layer of [song.sustains.white, song.sustains.black, song.ridges]) {
        layer.setLetGo(letGo)
      }
    }
    for (const hand of ['right', 'left'] as const) {
      const layer = song.handCages[hand]
      layer.setRolling({
        showMoves: cages.showMoves,
        moveOpacity: cages.moveOpacity,
        showOverlaps: cages.showOverlaps,
      })
      const color = lineColor(cages[`${hand}Color`], cages[`${hand}Custom`], appearance)
      layer.mesh.visible = cages.show && cages[hand] && layer.count > 0
      layer.setCarried(cages.carried)
      layer.setStyle({
        fill: fallbackFill(cages[`${hand}Fill`], drawnLevel(settings.render.quality)),
        fillColor: color,
        fillOpacity: cages.fillOpacity,
        border: cages.border,
        borderColor:
          cages[`${hand}BorderColor`] === 'custom' ? cages[`${hand}BorderCustom`] : color,
        borderWidth: cages.borderWidth,
        borderGlow: cages.borderGlow,
        cornerRadius: cages.cornerRadius,
        stripes: {
          a: { mode: 'custom', color: cages[`${hand}StripeA`] },
          b: { mode: 'custom', color: cages[`${hand}StripeB`] },
          aOpacity: cages[`${hand}StripeAOpacity`],
          bOpacity: cages[`${hand}StripeBOpacity`],
          width: cages[`${hand}StripeWidth`],
          balance: cages[`${hand}StripeBalance`],
          angleDeg: cages[`${hand}StripeAngle`],
          drift: cages[`${hand}StripeDrift`],
        },
      })
    }
  }

  /** Every layer that shows song content again in each repeat, with where its copies go. */
  private repeatSources(song: SongParts): RepeatSource[] {
    const scene = () => this.scene
    const glow = () => this.glowScene
    const labels = () => this.labelScene
    const main: Mesh<BufferGeometry, ShaderMaterial>[] = [
      song.sustains.white.mesh,
      song.sustains.black.mesh,
      song.ridges.mesh,
      ...(song.ridges.top === null ? [] : [song.ridges.top]),
      song.heads.white.mesh,
      song.heads.black.mesh,
      song.fakeGlow.white.mesh,
      song.fakeGlow.black.mesh,
      song.outline.mesh,
      song.pedals.mesh,
      song.handCages.right.mesh,
      song.handCages.left.mesh,
      ...song.masks.map((m) => m.mesh),
      ...song.highway.repeatMeshes,
    ]
    const twins: Mesh<BufferGeometry, ShaderMaterial>[] = [
      song.sustains.white.twin.mesh,
      song.sustains.black.twin.mesh,
      song.ridges.twin.mesh,
      song.heads.white.twin.mesh,
      song.heads.black.twin.mesh,
      song.names.white.twin.mesh,
      song.names.black.twin.mesh,
      song.pedals.twin.mesh,
      song.handCages.right.twin.mesh,
      song.handCages.left.twin.mesh,
      ...song.highway.repeatTwins,
    ]
    const windows = new Map<Object3D, InstanceWindow>()
    for (const { layer } of song.windows) for (const m of layer.followers) windows.set(m, layer)
    const source = (
      mesh: Mesh<BufferGeometry, ShaderMaterial>,
      parent: () => Object3D,
    ): RepeatSource => {
      const window = windows.get(mesh)
      return window === undefined ? { mesh, parent } : { mesh, parent, window }
    }
    return [
      ...main.map((mesh) => source(mesh, scene)),
      ...twins.map((mesh) => source(mesh, glow)),
      ...[song.names.white.mesh, song.names.black.mesh].map((mesh) => source(mesh, labels)),
    ]
  }

  /** Each note layer draws this frame's window; after the frame's uniforms are set. */
  private cullNotes(song: SongParts, tick: number): void {
    for (const { layer, labels } of song.windows) {
      layer.update(this.culling ? this.ticksInView(song, tick, labels) : null)
    }
  }

  /**
   * The song ticks a layer may show with the playhead at `tick`: from what still sounds to where
   * the haze has hidden everything (1.5 look-aheads), a beat more on both sides, and for labels
   * how far they sit from their notes. NoteSpans adds a bucket.
   */
  private ticksInView(song: SongParts, tick: number, labels: boolean): TickWindow {
    const ahead = this.time.uLookAheadTicks.value
    const { before, after } = this.viewReach(song, labels)
    if (this.breakWindow === 'near') {
      return { from: tick, to: tick + 2 * ahead, startFrom: tick + 0.5 * ahead }
    }
    if (this.breakWindow === 'far') return { from: tick - before, to: tick + 0.5 * ahead }
    return { from: tick - before, to: tick + after }
  }

  /** How far a layer's window reaches behind and ahead of the playhead (ticksInView). */
  private viewReach(song: SongParts, labels: boolean): { before: number; after: number } {
    const { uLookAheadTicks, uUnitsPerTick } = this.time
    const margin = song.ppq + (labels ? song.names.white.reachTicks(uUnitsPerTick.value) : 0)
    return { before: margin, after: 1.5 * uLookAheadTicks.value + margin }
  }

  /** A loop repeat's notes: those in view at its own playhead, of its one iteration. */
  private copyWindow(layer: InstanceWindow, tick: number, window: LoopWindow): TickWindow | null {
    const song = this.song
    if (song === null || !this.culling) return null
    const entry = song.windows.find((w) => w.layer === layer)
    const labels = entry?.labels === true
    const view = this.ticksInView(song, tick, labels)
    const reach = labels ? song.names.white.reachTicks(this.time.uUnitsPerTick.value) : 0
    // A cage starting before the iteration is clipped to it, not left out (milestone 11.5); a
    // beat either side takes in a border's outer half drawn past a region's end.
    if (entry?.clipped === true) {
      return {
        from: Math.max(view.from, window.preStartTick - song.ppq),
        to: Math.min(view.to, window.endTick + song.ppq),
      }
    }
    return {
      from: view.from,
      to: Math.min(view.to, window.endTick + reach),
      startFrom: window.preStartTick,
    }
  }

  /** Test seam (`?capture=1`): draws only the notes in view (true) or the whole song. */
  setCulling(on: boolean, breakWindow: 'near' | 'far' | null = null): void {
    this.culling = on
    this.breakWindow = breakWindow
    this.invalidate()
  }

  /** Notes each layer drew in the last frame, and how many the song has (tests). */
  drawnNotes(): { readonly drawn: readonly number[]; readonly notes: number } {
    const song = this.song
    return {
      drawn: song?.windows.map((w) => w.layer.drawn) ?? [],
      notes: song?.onsets.length ?? 0,
    }
  }

  /**
   * This frame's loop uniforms, repeats and boundary lines, for the playhead at `tick`: dim
   * outside [start, end); with Next repeat and the playhead inside the iteration, the song is
   * cut at the loop end and the iteration drawn again beyond it, as often as the highway reaches.
   */
  private updateLoop(tick: number): void {
    const window = this.loopWindow
    const { loop } = this.settings
    const t = this.time
    if (window === null) {
      t.uLoopDim.value = 0
      t.uLoopRepeat.value = 0
      t.uClipLo.value = -1e9
      t.uClipHi.value = 1e9
      this.loopRepeat.update(null, 0)
      this.loopLines.place([])
      return
    }
    const repeating = loop.after === 'repeat' && repeatActive(window, tick)
    t.uLoopStart.value = window.startTick
    t.uLoopEnd.value = window.endTick
    t.uLoopPeriod.value = window.periodTicks
    t.uLoopDim.value = loop.dim ? loop.dimStrength : 0
    t.uLoopRepeat.value = repeating ? 1 : 0
    t.uClipLo.value = -1e9
    t.uClipHi.value = repeating ? window.endTick : 1e9
    const count = repeating ? loopRepeatCount(window, tick, 1.5 * t.uLookAheadTicks.value) : 0
    this.loopRepeat.update(window, count, (layer, k) =>
      this.copyWindow(layer, tick - k * window.periodTicks, window),
    )
    const lines: { tick: number; end: boolean }[] = []
    for (let k = 0; k <= count; k++) {
      lines.push({ tick: window.startTick + k * window.periodTicks, end: false })
      lines.push({ tick: window.endTick + k * window.periodTicks, end: true })
    }
    this.loopLines.place(lines)
  }

  /** The player's note colour sets (milestone 10.6); the notes follow at once. */
  setColourSets(sets: NoteColourSets): void {
    this.colourSets = sets
    this.applyNoteColors(this.settings)
    this.invalidate()
  }

  /** The twelve note colours drawn now (tests, `?stats=1`). */
  noteColorHexes(): string[] {
    return notePaletteColors(this.settings.notes, this.colourSets).slice()
  }

  /**
   * Note colours from the palette setting: what reads them per frame follows by itself; the held
   * glow and the song's baked colours (notes, labels, the pitch now line) are rewritten once per
   * change, and once for each new song.
   */
  private applyNoteColors(settings: PlayerSettings): void {
    if (this.noteColors.set(notePaletteColors(settings.notes, this.colourSets))) {
      this.effects.recolor(this.noteColors)
    }
    const song = this.song
    const { version } = this.noteColors
    if (song === null || (this.recolored.song === song && this.recolored.version === version)) {
      return
    }
    this.recolored = { song, version }
    for (const layer of [
      song.sustains.white,
      song.sustains.black,
      song.heads.white,
      song.heads.black,
      song.ridges,
    ]) {
      layer.recolor()
    }
    song.names.white.recolor(this.noteColors)
    song.names.black.recolor(this.noteColors)
    song.highway.recolor(this.noteColors)
  }

  applySettings(settings: PlayerSettings): void {
    this.settings = settings
    this.scene.background = srgb(settings.colors.background)
    applyNoteStyle(this.noteStyle, settings)
    this.atlas.draw(settings.names)
    this.applyNoteColors(settings)
    this.effects.group.visible = settings.effects.enabled
    this.effects.setBudget(settings.render.particleBudget)
    this.keyboard.setFakeGlow(
      QUALITY_LEVELS[drawnLevel(settings.render.quality)].draw.glow === 'fake',
      settings.render.bloomStrength,
    )
    this.capMs = frameCapMs(settings.render)
    const keyboardKey = JSON.stringify(settings.keyboard)
    if (keyboardKey !== this.keyboardKey) {
      this.keyboardKey = keyboardKey
      this.keyboard.rebuild(settings.keyboard)
      this.effects.setKeyTops(this.keyboard.keyBodies)
    }
    this.keyboard.applySettings(settings)
    const { loop } = settings
    this.seam.setStyle(
      settings.lines.seam,
      lineColor(settings.lines.seamColor, settings.lines.seamCustom, settings.appearance),
    )
    this.loopLines.setStyle(
      loop.lines,
      lineColor(loop.linesColor, loop.linesCustom, settings.appearance),
      loop.linesWidth,
      loop.linesGlow,
    )
    const song = this.song
    if (song !== null) {
      const { notes } = settings
      song.highway.applySettings(settings)
      const { pedal, appearance } = settings
      song.pedals.mesh.visible = pedal.show
      song.pedals.setStyle({
        fill: fallbackFill(pedal.fill, drawnLevel(settings.render.quality)),
        fillColor: pedal.fillColor,
        fillOpacity: pedal.fillOpacity,
        border: pedal.border,
        borderColor: lineColor(pedal.borderColor, pedal.borderCustom, appearance),
        borderWidth: pedal.borderWidth,
        borderGlow: pedal.borderGlow,
        cornerRadius: pedal.cornerRadius,
        stripes: {
          a: { mode: 'custom', color: pedal.stripeA },
          b: { mode: 'custom', color: pedal.stripeB },
          aOpacity: pedal.stripeAOpacity,
          bOpacity: pedal.stripeBOpacity,
          width: pedal.stripeWidth,
          balance: pedal.stripeBalance,
          angleDeg: pedal.stripeAngle,
          drift: pedal.stripeDrift,
        },
      })
      this.applyHandCages(song, settings)
      const emit = notesEmit(settings)
      for (const layer of [song.sustains.white, song.sustains.black]) layer.twin.enabled = emit
      // Black-lane notes sit on the highway like the white ones (milestone 9.2: a lift made them
      // read late on a tilted camera). Every note layer is depth-tested, so a nearer note covers
      // a farther one whatever its colour; where black and white share a surface (overlapping
      // sustains, a chord's front faces) the black one wins by a hair of lift and a depth bias
      // (HeadLayer.setLift), never by skipping the depth test.
      const ridgesOn = notes.heads3d && notes.blackRidge
      for (const [layer, y, top] of [
        [song.sustains.white, WHITE_LANE_Y, false],
        [song.sustains.black, BLACK_LANE_Y, true],
      ] as const) {
        layer.setLift(y, top)
        layer.setFlatHeads(!notes.heads3d)
        layer.setSustainTransparency(notes.sustainCenterTransparency, notes.sustainEdgeTransparency)
      }
      song.sustains.black.mesh.visible = !ridgesOn
      const heights = { white: notes.whiteHeadHeight, black: notes.blackHeadHeight }
      for (const [layer, y, top, height, sideShading] of [
        [song.heads.white, WHITE_LANE_Y, false, heights.white, 0],
        [song.heads.black, BLACK_LANE_Y, true, heights.black, notes.blackSideShading],
      ] as const) {
        layer.mesh.visible = notes.heads3d
        layer.setLift(y, top)
        layer.setShape(
          height,
          notes.headRounded,
          QUALITY_LEVELS[drawnLevel(settings.render.quality)].draw.heads,
        )
        layer.setSideShading(sideShading)
      }
      song.ridges.mesh.visible = ridgesOn
      const fake = QUALITY_LEVELS[drawnLevel(settings.render.quality)].draw.glow === 'fake'
      const tail = 1 - notes.sustainCenterTransparency
      song.fakeGlow.white.set(fake, settings.render.bloomStrength, tail)
      song.fakeGlow.black.set(fake, settings.render.bloomStrength, tail)
      const dimColor = srgb(settings.colors.highway)
      for (const layer of [song.heads.white, song.heads.black, song.ridges]) {
        layer.setDimColor(dimColor)
      }
      song.ridges.setLift(BLACK_LANE_Y, true)
      song.ridges.setShape(notes.blackRidgeHeight, false)
      song.ridges.setSideShading(notes.blackSideShading)
      song.ridges.setTopOpacity(1 - notes.sustainCenterTransparency)
      song.outline.set(notes.blackOutline, notes.blackOutlineStrength)
      const namesOnNotes = settings.names.mode === 'notes' || settings.names.mode === 'both'
      for (const [layer, y, headTop] of [
        [song.names.white, WHITE_LANE_Y, notes.heads3d ? heights.white : 0],
        [song.names.black, BLACK_LANE_Y + 0.003, notes.heads3d ? heights.black : 0],
      ] as const) {
        layer.mesh.visible = namesOnNotes
        layer.setLift(y)
        layer.applySettings(settings.names, headTop)
      }
      this.syncStencil(song, settings)
    }
    if (this.pipeline !== null) {
      this.pipeline.configure(settings.render, settings.highway.vignette)
      this.resize()
    }
    this.placeCamera()
    this.syncGlow()
    this.compileAhead()
    this.invalidate()
  }

  /**
   * Compiles what the scenes now show in the background (milestone 11 Phase 3): with
   * `KHR_parallel_shader_compile` the programs build on the driver's threads, and the next frame
   * waits for them instead of stalling the page on the first draw (a cold first frame, a level
   * or a look shown for the first time). Already-built programs resolve at once.
   */
  private compileAhead(): void {
    const pipeline = this.pipeline
    if (pipeline === null || this.song === null || this.capturing) return
    // Nothing a program depends on changed (milestone 11 Phase 4): a look easing across a
    // playlist seam applies settings every frame, and compile() would prepare every material.
    // The render settings that shape programs too (a level's targets and passes), not the bloom
    // look's numbers, which a look eases through every frame.
    const { quality, antialias, bloomResolution, shaderDetail } = this.settings.render
    const signature = `${materialSignature([this.scene, this.glowScene, this.labelScene])}|${quality}|${antialias}|${bloomResolution}|${shaderDetail}`
    if (signature === this.compiledSignature) return
    this.compiledSignature = signature
    const { renderer } = pipeline
    const pending = new Set<Material>()
    for (const scene of [this.scene, this.glowScene, this.labelScene]) {
      for (const material of renderer.compile(scene, this.camera)) pending.add(material)
    }
    const started = performance.now()
    this.compiling = pending
    const check = () => {
      if (this.compiling !== pending) return
      for (const material of pending) if (this.programReady(material)) pending.delete(material)
      // Never longer than COMPILE_WAIT_MS: a driver that can't say when it's ready draws anyway.
      if (pending.size > 0 && performance.now() - started < COMPILE_WAIT_MS) {
        setTimeout(check, 10)
        return
      }
      this.compiling = null
      this.invalidate()
    }
    check()
  }

  /** A material's program is built (always true without KHR_parallel_shader_compile). */
  private programReady(material: Material): boolean {
    const renderer = this.pipeline?.renderer
    if (renderer === undefined) return true
    const props = renderer.properties.get(material) as {
      currentProgram?: { isReady(): boolean }
    }
    return props.currentProgram === undefined || props.currentProgram.isReady()
  }

  /**
   * While playing, a frame never waits for compiling: what isn't built yet is left out of this
   * frame only (round-1 answer 8). Returns the objects hidden, to show again after the draw.
   */
  private hideUnready(): Object3D[] {
    const pending = this.compiling
    if (pending === null) return []
    const unready = new Set([...pending].filter((m) => !this.programReady(m)))
    const hidden: Object3D[] = []
    if (unready.size === 0) return hidden
    for (const scene of [this.scene, this.glowScene, this.labelScene]) {
      scene.traverseVisible((object) => {
        const material = (object as Partial<Mesh>).material
        if (material !== undefined && !Array.isArray(material) && unready.has(material)) {
          hidden.push(object)
        }
      })
    }
    for (const object of hidden) object.visible = false
    return hidden
  }

  /** Reduced motion (brief decision 54): no flicker, breathing, drift or moving particles. */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
    this.time.uReducedMotion.value = reduced ? 1 : 0
    this.invalidate()
  }

  /**
   * Whether the transport is playing. Paused, pulses and particles in flight finish on the wall
   * clock, looping animation and sustain spawning stop, and seeking starts no pulses, so the
   * frame settles and then holds still (brief decision 119).
   */
  setPlaying(playing: boolean): void {
    if (playing === this.playing) return
    if (playing) this.resumed = true
    this.playing = playing
    this.invalidate()
  }

  /**
   * A MIDI keyboard is connected (milestone 17): the lit borders' programs are built now, so the
   * first press doesn't wait for them, and never for a player without one.
   */
  enableInput(): void {
    const { group } = this.keyboard.inputBorders
    if (group.parent !== null) return
    this.labelScene.add(group)
    this.compileAhead()
  }

  /** A key on the player's MIDI keyboard: its border lights and it goes down. */
  setInputKey(midi: number, down: boolean, velocity = 0): void {
    this.enableInput()
    const index = midi - KEYBOARD.lowest
    if (down) this.keyEffects.press(index, velocity)
    else this.keyEffects.release(index)
    if (this.keyboard.setInput(midi, down)) this.invalidate()
  }

  /** The player's sustain pedal: released keys keep a faint border while it's down. */
  setInputPedal(down: boolean): void {
    if (this.keyboard.setInputPedal(down)) this.invalidate()
  }

  /** The keys with a border: held, or held by the pedal alone (tests). */
  inputShown(): { readonly held: readonly number[]; readonly sustained: readonly number[] } {
    return this.keyboard.inputBorders.shown
  }

  /** What a press was to the song, for the two optional effects (milestone 17). */
  markInputKey(midi: number, verdict: 'right' | 'wrong'): void {
    this.keyboard.markInput(midi, verdict)
    this.invalidate()
  }

  /** How many presses were marked so far (tests: none with the optional effects off). */
  inputMarks(): { readonly right: number; readonly wrong: number } {
    return this.keyboard.inputBorders.marks
  }

  /** Whose notes set off the look's key effects (milestone 17). */
  setKeyEffectsFrom(source: KeyEffectSource): void {
    if (this.keyEffects.source === source) return
    this.keyEffects.source = source
    this.invalidate()
  }

  /** Draws every frame although nothing moves (the benchmark); normally off. */
  setAlwaysDraw(on: boolean): void {
    this.alwaysDraw = on
    this.invalidate()
  }

  /**
   * Test seam for the visual shots: pins the animation clock (seconds) so flicker, noise and
   * breathing render the same frame every run; null follows the frame timestamps again.
   */
  setFixedAnimationTime(seconds: number | null): void {
    this.fixedAnimationTime = seconds
    this.invalidate()
  }

  /**
   * The song shown, built again now in one piece (a test's check that a song built ahead
   * between frames draws the same as one built at once: milestone 11 Phase 4).
   */
  rebuildSong(): void {
    if (this.shownSong !== null) this.setSong(this.shownSong, { shiftTicks: 0 }, null)
  }

  /**
   * Test seam (`?capture=1`, for the range contact sheets): stops the render loop for good and
   * makes frames repeatable — spawns use a seeded random source and the animation clock starts
   * at `loopTime`. Frames are then drawn only by captureStep().
   */
  startCapture(seed = 1, loopTime = 3): void {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.capturing = true
    this.frozen = true
    this.fixedAnimationTime = null
    this.loopClock = loopTime
    this.captureNow = 100_000
    this.lastFrameAt = null
    this.effects.setRandom(mulberry32(seed))
    this.effects.clear()
    this.effects.resetParticleStats()
    this.effects.restart()
    this.keyboard.resetKeys()
    this.time.uTicksPerSecond.value = 0
    this.pausedFor = 0
    // The first captured frame is a jump: it fires no onsets crossed since the last real frame.
    this.lastTick = null
  }

  /**
   * Capture mode: draws one frame at song position `tick`, `dt` seconds after the previous
   * one, as if playing (onsets crossed since the last step fire). The first step after
   * startCapture() is a jump, so it fires nothing.
   */
  captureStep(tick: number, dt: number, playing = true): void {
    if (!this.capturing) return
    const now = this.captureNow + dt * 1000
    this.lastFrameAt = this.captureNow
    this.captureNow = now
    this.timeSource = () => tick
    this.playing = playing
    this.draw(now)
  }

  /**
   * Auto's probe (milestone 11 Phase 3b): builds the programs the scenes need at the current
   * settings in the background (`KHR_parallel_shader_compile` where there is one), so timed
   * frames don't include compiling. Passes the scenes don't hold compile on the first frames.
   */
  async compiled(): Promise<void> {
    const pipeline = this.pipeline
    if (pipeline === null) return
    const { renderer } = pipeline
    for (const scene of [this.scene, this.glowScene, this.labelScene]) {
      await renderer.compileAsync(scene, this.camera)
    }
  }

  /**
   * Capture mode, timed: draws one frame as captureStep() does and waits for the GPU to finish
   * it (a one-pixel read). Returns the frame's time in ms, CPU and GPU together.
   */
  timedStep(tick: number, dt: number): number {
    const pipeline = this.pipeline
    if (pipeline === null || !this.capturing) return 0
    const started = performance.now()
    this.captureStep(tick, dt)
    const gl = pipeline.renderer.getContext()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.syncPixel)
    return performance.now() - started
  }

  private readonly syncPixel = new Uint8Array(4)

  /** Particle counts against the budget (capture mode's "where it hits the budget"). */
  particleStats() {
    return this.effects.particleStats()
  }

  /**
   * Frames the keyboard from one key to another (both white, as fitOctaves gives), or all 88
   * keys with null (milestone 13, rule 8). Only the camera moves: every key is still drawn.
   */
  setKeyFit(fit: KeyFit | null): void {
    const keys = keyLayout()
    const low = fit === null ? undefined : keys.find((k) => k.midi === fit.low)
    const high = fit === null ? undefined : keys.find((k) => k.midi === fit.high)
    const span =
      low === undefined || high === undefined ? null : { left: low.x, right: high.x + high.width }
    if (span?.left === this.keySpan?.left && span?.right === this.keySpan?.right) return
    this.keySpan = span
    // Before the first frame it waits for the mount's placement.
    if (this.placement === null) return
    this.placeCamera()
    this.invalidate()
  }

  /** Debug review aid: marker lines at 1× and 1.5× look-ahead. */
  setGuides(visible: boolean): void {
    this.guides = visible
    this.placeCamera()
    this.invalidate()
  }

  /**
   * Frozen, the scene renders one frame now and then one whenever invalidate() is called or its
   * size, settings or song change, playing or not.
   */
  setFrozen(frozen: boolean): void {
    if (frozen === this.frozen || this.capturing) return
    this.frozen = frozen
    // A stale timestamp would make the first frame after a freeze one long time step.
    this.lastFrameAt = null
    this.invalidate()
  }

  /** Asks for a frame (and those after it until everything is at rest), unless one is coming. */
  readonly invalidate = (): void => {
    if (this.capturing || this.pipeline === null || this.frame !== 0) return
    this.frame = requestAnimationFrame(this.loop)
  }

  /** No frame is coming: nothing moves and nothing has changed. */
  get resting(): boolean {
    return this.frame === 0
  }

  /** Resting, and not only until programs compiling in the background are ready. */
  get atRest(): boolean {
    return this.pipeline !== null && this.resting && this.compiling === null
  }

  resize(): void {
    const pipeline = this.pipeline
    if (pipeline === null) return
    const canvas = pipeline.renderer.domElement
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    pipeline.resize(width, height)
    this.sizedForDpr = window.devicePixelRatio
    this.camera.aspect = width / height
    this.placeCamera()
    const bufferHeight = height * pipeline.renderer.getPixelRatio()
    this.effects.setScale(bufferHeight / (2 * Math.tan(((FOV_DEG / 2) * Math.PI) / 180)))
    const ratio = pipeline.renderer.getPixelRatio()
    const sized = [this.keyboard, ...(this.song === null ? [] : Object.values(this.song.names))]
    for (const layer of sized) layer.setViewport(width * ratio, bufferHeight, ratio)
    this.invalidate()
  }

  /** Average CPU time per frame and average interval between frames, in ms. */
  stats(): {
    readonly averageFrameMs: number
    readonly averageIntervalMs: number
    readonly frames: number
    /** Frames rendered since mount. */
    readonly rendered: number
  } {
    const mean = (xs: readonly number[]) =>
      xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length
    return {
      averageFrameMs: mean(this.frameMs),
      averageIntervalMs: mean(this.intervalMs),
      frames: this.frameMs.length,
      rendered: this.rendered,
    }
  }

  /**
   * The scene as it is now, scaled down to at most `maxWidth` pixels wide, as a JPEG data URL
   * (the library's backdrop). It renders a frame first: a WebGL canvas can only be read in the
   * same task that drew it.
   */
  captureFrame(maxWidth = 960): string | null {
    const pipeline = this.pipeline
    if (pipeline === null) return null
    const source = pipeline.renderer.domElement
    if (source.width === 0 || source.height === 0) return null
    pipeline.render()
    const scale = Math.min(1, maxWidth / source.width)
    const copy = document.createElement('canvas')
    copy.width = Math.max(1, Math.round(source.width * scale))
    copy.height = Math.max(1, Math.round(source.height * scale))
    const context = copy.getContext('2d')
    if (context === null) return null
    context.drawImage(source, 0, 0, copy.width, copy.height)
    return copy.toDataURL('image/jpeg', 0.85)
  }

  /**
   * The protected zone on screen right now (design rule 1, brief decision 131), in CSS pixels
   * from the viewport's top left: the highway up to two bars ahead of the playhead (or the
   * look-ahead's end, if nearer) and the keyboard. Null before the engine is mounted.
   */
  protectedZone(): ProtectedZone | null {
    const placement = this.placement
    const canvas = this.pipeline?.renderer.domElement
    if (placement === null || canvas === undefined) return null
    const rect = canvas.getBoundingClientRect()
    const point = new Vector3()
    const project = (x: number, y: number, z: number) => {
      point.set(x, y, z).project(this.camera)
      return {
        x: rect.left + ((point.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - point.y) / 2) * rect.height,
      }
    }
    const ppq = this.song?.ppq ?? 480
    // Without a song: two bars of 4/4.
    const aheadTicks =
      this.barMap === null ? 8 * ppq : twoBarsAheadTicks(this.barMap, this.timeSource())
    const { keyboard } = this.settings
    const zone = measureZone({
      project,
      nowZ: placement.nowZ,
      aheadLength: Math.min(placement.lookAheadLength, aheadTicks * this.time.uUnitsPerTick.value),
      keyTop: keyboard.blackHeight,
      // Black bodies reach deepest (keyBodies); pressed keys stay inside this.
      keyBottom: -(keyboard.thickness + keyboard.blackHeight),
    })
    // The keys' lower corners project past the canvas; beside it is the panel, not the zone.
    const box = zone.keyboard
    return {
      ...zone,
      keyboard: {
        left: Math.max(rect.left, box.left),
        top: Math.max(rect.top, box.top),
        right: Math.min(rect.right, box.right),
        bottom: Math.min(rect.bottom, box.bottom),
      },
    }
  }

  /** Internal resolution and anti-aliasing actually in use. */
  renderInfo(): RenderInfo | null {
    return this.pipeline?.info() ?? null
  }

  gpuInfo(): GpuInfo | null {
    return this.pipeline?.gpuInfo() ?? null
  }

  resetGpuTimer(): void {
    this.pipeline?.resetGpuTimer()
  }

  /** Repeatable particles (benchmark cells); null: random again. */
  seedEffects(seed: number | null): void {
    this.effects.setRandom(seed === null ? Math.random : mulberry32(seed))
  }

  /** `loseContext`: give the WebGL context back at once (an engine made for a moment, the probe). */
  dispose(loseContext = false): void {
    const renderer = this.pipeline?.renderer
    cancelAnimationFrame(this.frame)
    this.sizeObserver?.disconnect()
    this.dprQuery?.removeEventListener('change', this.watchDpr)
    document.removeEventListener('visibilitychange', this.invalidate)
    this.pipeline?.renderer.domElement.removeEventListener('webglcontextrestored', this.invalidate)
    this.disposeSong()
    this.loopLines.dispose()
    this.seam.dispose()
    this.keyboard.dispose()
    this.effects.dispose()
    this.atlas.dispose()
    this.pipeline?.dispose()
    this.pipeline = null
    if (loseContext) renderer?.forceContextLoss()
  }

  private readonly loop = (now: number): void => {
    this.frame = 0
    // Programs still compiling (a song load, a new level or look while stopped): this frame is
    // left out, and compileAhead asks for one when they're ready. Never while playing.
    if (this.compiling !== null && !this.frozen && !this.playing) return
    // Capped (Lite, Minimal, or a frame rate set by hand): a display frame that isn't due is
    // skipped and the next one asked for. Frozen frames (tests) are never capped.
    if (!this.frozen && !frameDue(now, this.drawnAt, this.capMs)) {
      this.frame = requestAnimationFrame(this.loop)
      return
    }
    this.drawnAt = now
    if (!firstFrameMarked && this.song !== null) {
      // Start-up time (milestone 11 Phase 3, the cold-start compile): once per page.
      firstFrameMarked = true
      queueMicrotask(() => performance.mark('pm-first-frame'))
    }
    // Asked for before drawing, so an error in one frame doesn't stop the ones after it.
    if (!this.frozen && (this.playing || this.alwaysDraw)) this.invalidate()
    if (this.frozen) this.lastFrameAt = null
    const hidden = this.frozen ? [] : this.hideUnready()
    try {
      this.draw(now)
    } finally {
      for (const object of hidden) object.visible = true
    }
    if (this.frozen || this.frame !== 0) return
    if (this.busy()) this.invalidate()
    else this.rest()
  }

  /** Not playing: something in the last frame was still on its way. */
  private busy(): boolean {
    if (this.moved) return true
    const { song } = this
    if (song === null) return false
    const { effects, names } = this.settings
    if (this.keyboard.busy) return true
    if (this.cageFadeFrom !== null) return true
    // With a pinned animation clock neither particles nor pulses move.
    if (this.fixedAnimationTime === null) {
      if (effects.enabled && this.effects.busy) return true
      // Held by the player, their effects go on although the song is paused.
      const holding = this.keyEffects.held.size > 0 && !this.reducedMotion
      if (effects.enabled && effects.sustain !== 'none' && holding) return true
      if (effects.pulse && this.pausedFor < effects.pulseDecayMs / 1000) return true
    }
    const onNotes = names.mode === 'notes' || names.mode === 'both'
    const revealing = song.names.white.revealing || song.names.black.revealing
    return onNotes && names.avoidOverlaps && revealing
  }

  /**
   * The loop stops. Time goes on unseen: the next frame has no time step, and what has faded out
   * by now stays so (a longer decay set later must not bring it back).
   */
  private rest(): void {
    this.lastFrameAt = null
    this.pausedFor = SETTLED_SECONDS
    this.keyboard.settle()
  }

  private draw(now: number): void {
    const pipeline = this.pipeline
    if (pipeline === null) return
    // Moving to another monitor or zooming changes the DPR without necessarily resizing the
    // canvas; a stale buffer would be stretched and look soft (the m4 renderer's main blur).
    if (window.devicePixelRatio !== this.sizedForDpr) this.resize()
    const started = performance.now()
    const dt = this.lastFrameAt === null ? 0 : (now - this.lastFrameAt) / 1000
    if (this.lastFrameAt !== null) {
      this.record(this.intervalMs, now - this.lastFrameAt)
      if (!this.capturing) this.onInterval?.(now - this.lastFrameAt, this.playing)
    }
    this.lastFrameAt = now

    const tick = this.timeSource()
    const playing = this.playing
    if (playing) {
      this.loopClock += dt
      this.pausedFor = 0
    } else {
      this.pausedFor += dt
    }
    const fixed = this.fixedAnimationTime
    this.time.uTick.value = tick
    if (this.song !== null) this.cullNotes(this.song, tick)
    this.updateLoop(tick)
    this.seam.update(
      this.pipeline?.renderer.domElement.clientHeight ?? 720,
      this.camera.projectionMatrix.elements[5] ?? 1,
    )
    this.time.uTime.value = fixed ?? now / 1000
    this.time.uLoopTime.value = fixed ?? this.loopClock
    this.time.uPausedFor.value = fixed === null || playing ? this.pausedFor : SETTLED_SECONDS
    const clock = songClock(
      this.lastTick,
      tick,
      dt,
      this.song?.ppq ?? 480,
      this.time.uTicksPerSecond.value,
      playing,
    )
    this.time.uTicksPerSecond.value = clock.rate
    if (clock.jumped) this.time.uJumpTick.value = tick
    else if (this.resumed) this.time.uJumpTick.value = this.lastTick ?? tick
    this.resumed = false
    const song = this.song
    if (song !== null) {
      const { keys, effects } = this.settings
      const crossed = playing ? this.crossedOnsets(song, tick) : []
      const songEffects = this.keyEffects.song
      for (const onset of crossed) {
        const scale = velocityScale(onset.velocity, effects)
        this.keyboard.restrike(onset.midi, scale, songEffects)
        if (effects.enabled && songEffects) {
          this.effects.onset(onset.midi, scale, effects, this.reducedMotion)
        }
      }
      for (const { midi, velocity } of this.keyEffects.takePresses()) {
        const scale = velocityScale(velocity, effects)
        this.keyboard.pulseInput(midi, scale)
        if (effects.enabled) this.effects.onset(midi, scale, effects, this.reducedMotion)
      }
      const states = song.keyStates.at(tick, keys.fadeBeats * song.ppq, keys.maxApproachAlpha)
      const lit = this.keyEffects.from(states)
      this.keyboard.update(states, dt, lit)
      if (effects.enabled) {
        this.effects.update(
          dt,
          lit,
          effects,
          (v) => velocityScale(v, effects),
          this.reducedMotion,
          playing,
          this.keyEffects.held,
        )
      }
    }
    if (song !== null) {
      this.layoutNames(song, tick, dt, clock.jumped)
      for (const layer of [song.names.white, song.names.black]) layer.window.refresh()
    }
    this.moved = tick !== this.lastTick
    this.lastTick = tick
    // The chain can change after applySettings (FXAA/SMAA passes load asynchronously).
    if (pipeline.bloomActive !== this.glowSyncedFor) this.syncGlow()
    if (song !== null) this.stepCageFade(song, now)
    pipeline.render()
    this.rendered++
    const cpuMs = performance.now() - started
    if (this.timeCageFrame) {
      // The first frame drawing new rolling cages: their window buffers are filled and uploaded.
      this.timeCageFrame = false
      this.rollingTimes.firstFrameMs = cpuMs
    }
    this.record(this.frameMs, cpuMs)
    this.onFrame?.(now, cpuMs)
  }

  /** Labels placed in the last overlap pass, for tests (`?stats=1`). */
  labelSnapshot(): LabelSnapshot[] {
    const out: LabelSnapshot[] = []
    this.song?.names.white.snapshot(this.labelFrame, 'w', out)
    this.song?.names.black.snapshot(this.labelFrame, 'b', out)
    return out
  }

  /**
   * The overlap pass (brief decision 114), across both lane colours, nearest first: one-way, so
   * a shown label stays shown and a hidden one shows once there's room. A seek, or a change to
   * how labels are laid out, places every label afresh, at once (no fades).
   */
  private layoutNames(song: SongParts, tick: number, dt: number, jumped: boolean): void {
    const { names } = this.settings
    const onNotes = names.mode === 'notes' || names.mode === 'both'
    if (!onNotes || !names.avoidOverlaps) return
    const layoutKey = JSON.stringify([
      names.style,
      names.textSize,
      names.anchor,
      names.offset,
      names.height,
      names.showWithin,
      names.fadeLength,
      names.repeats,
      this.settings.notes.heads3d,
      this.settings.notes.whiteHeadHeight,
      this.settings.notes.blackHeadHeight,
    ])
    // Skipping a frame number makes every label new.
    this.labelFrame += jumped || layoutKey !== this.labelLayoutKey ? 2 : 1
    this.labelLayoutKey = layoutKey
    const canvas = this.pipeline?.renderer.domElement
    const view: LabelView = {
      camera: this.camera,
      tick,
      unitsPerTick: this.time.uUnitsPerTick.value,
      nowZ: this.time.uNowZ.value,
      lookAheadTicks: this.time.uLookAheadTicks.value,
      width: canvas?.clientWidth ?? 1,
      height: canvas?.clientHeight ?? 1,
      frame: this.labelFrame,
    }
    const labels: LabelCandidate[] = []
    song.names.white.candidates(view, labels)
    song.names.black.candidates(view, labels)
    labels.sort((a, b) => a.ahead - b.ahead)
    placeLabels(labels).forEach((state, i) => {
      const label = labels[i]
      label?.layer.place(label.index, state, this.labelFrame)
    })
    for (const layer of [song.names.white, song.names.black]) layer.update(dt, this.reducedMotion)
  }

  /** Onsets reached since the last frame, unless the position jumped (seek, loop wrap). */
  private crossedOnsets(song: SongParts, tick: number): readonly Onset[] {
    const last = this.lastTick
    if (last === null || tick <= last || tick - last > MAX_SPARK_JUMP_QUARTERS * song.ppq) return []
    const onsets = song.onsets
    let lo = 0
    let hi = onsets.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((onsets[mid]?.tick ?? 0) <= last) lo = mid + 1
      else hi = mid
    }
    const out: Onset[] = []
    for (let i = lo; i < onsets.length; i++) {
      const onset = onsets[i]
      if (onset === undefined || onset.tick > tick) break
      out.push(onset)
    }
    return out
  }

  private placeCamera(): void {
    const { camera: cam, highway } = this.settings
    const placement = cameraFit({
      tiltDeg: cam.tiltDeg,
      fovDeg: FOV_DEG,
      aspect: this.camera.aspect,
      distanceOffset: cam.distanceOffset,
      pan: cam.pan,
      span: this.keySpan ?? undefined,
    })
    this.placement = placement
    this.camera.position.set(placement.position.x, placement.position.y, placement.position.z)
    this.camera.lookAt(placement.target.x, placement.target.y, placement.target.z)
    this.camera.updateProjectionMatrix()
    const ppq = this.song?.ppq ?? 480
    const lookAheadTicks = highway.lookAheadBeats * ppq
    this.time.uNowZ.value = placement.nowZ
    this.time.uLookAheadTicks.value = lookAheadTicks
    this.time.uUnitsPerTick.value = unitsPerTick(placement, lookAheadTicks)
    this.song?.highway.setGuides(
      this.guides,
      placement.nowZ - placement.lookAheadLength,
      placement.nowZ - placement.highwayLength,
    )
    this.presizeWindows()
  }

  /**
   * Sizes every culling window's buffers for the largest window it can show at this look-ahead,
   * plus a quarter (the layer's own and every loop repeat's): at a song load or a change of
   * look-ahead, camera or note-name offset, never while playing. A buffer built while playing
   * draws its first frame slightly differently (docs/reports/fix-m11-gpu-pixels.md).
   */
  private presizeWindows(): void {
    const song = this.song
    if (song !== null && song.presizedFor !== this.presizeKey(song)) {
      runSteps(this.presizeSteps(song, false))
    }
  }

  private presizeKey(song: SongParts): string {
    return `${this.time.uLookAheadTicks.value}|${song.names.white.reachTicks(this.time.uUnitsPerTick.value)}`
  }

  /** presizeWindows' work a layer a step, for a song shown or built ahead; `cages`: theirs only. */
  private *presizeSteps(song: SongParts, cages: boolean): Generator<void, void> {
    const key = this.presizeKey(song)
    const ahead = this.time.uLookAheadTicks.value
    const { barMap } = song
    // A loop is at least a bar: as many repeats as the shortest bar fits into what shows.
    let shortestBar = Infinity
    for (let bar = barMap.firstBar; bar <= barMap.barCount; bar++) {
      shortestBar = Math.min(shortestBar, barMap.barStartTick(bar + 1) - barMap.barStartTick(bar))
    }
    const repeats = Math.min(MAX_LOOP_REPEATS, Math.ceil((1.5 * ahead) / shortestBar) + 1)
    for (const { layer, labels, clipped } of song.windows) {
      if (cages && clipped !== true) continue
      const { before, after } = this.viewReach(song, labels)
      layer.presize(Math.ceil(layer.largestWindow(before, after) * PRESIZE_HEADROOM), repeats)
      yield
    }
    if (!cages) song.presizedFor = key
  }

  /**
   * Refills the glow scene and syncs every twin with its mesh (brief decision 109). Only when
   * settings, the song or the pass chain change: per-frame changes reach twins through shared
   * uniforms and buffers, so frames don't pay for it.
   */
  private syncGlow(): void {
    const bloomActive = this.pipeline?.bloomActive ?? false
    this.glowSyncedFor = this.pipeline === null ? null : bloomActive
    const song = this.song
    const twins: GlowTwin[] = [
      ...this.keyboard.twins,
      ...this.effects.twins,
      this.loopLines.twin,
      this.seam.lines.twin,
    ]
    if (song !== null) {
      twins.push(
        ...song.highway.twins,
        song.pedals.twin,
        song.handCages.right.twin,
        song.handCages.left.twin,
        song.sustains.white.twin,
        song.sustains.black.twin,
        song.heads.white.twin,
        song.heads.black.twin,
        song.ridges.twin,
        song.names.white.twin,
        song.names.black.twin,
      )
    }
    this.glowScene.clear()
    for (const twin of twins) {
      twin.sync(bloomActive)
      this.glowScene.add(twin.mesh)
    }
    this.loopRepeat.attachTo(this.glowScene)
  }

  private disposeSong(): void {
    const song = this.song
    if (song === null) return
    this.removeSong(song)
    this.releaseSong(song)
  }

  /** Takes a song's parts out of the scenes; they are still alive. */
  private removeSong(song: SongParts): void {
    this.scene.remove(
      song.highway.group,
      ...songLayers(song).map((p) => p.mesh),
      ...song.masks.map((m) => m.mesh),
      song.fakeGlow.white.mesh,
      song.fakeGlow.black.mesh,
    )
    this.labelScene.remove(song.names.white.mesh, song.names.black.mesh)
    this.loopRepeat.setSources([])
    if (this.song === song) this.song = null
    this.syncGlow()
  }

  /** Disposes a song's parts, out of the scenes already. */
  private releaseSong(song: SongParts): void {
    for (const mask of song.masks) mask.dispose()
    song.fakeGlow.white.dispose()
    song.fakeGlow.black.dispose()
    song.highway.dispose()
    for (const part of songLayers(song)) part.dispose()
  }

  private record(window: number[], value: number): void {
    window.push(value)
    if (window.length > STATS_WINDOW) window.shift()
  }
}

/**
 * What renderer.compile() would prepare in `scenes`: every drawable object, its materials and
 * their versions (a changed shader bumps the version). Equal signatures, nothing new to compile.
 */
function materialSignature(scenes: readonly Object3D[]): string {
  let hash = 0
  let count = 0
  const add = (n: number) => (hash = (Math.imul(hash, 31) + n) | 0)
  for (const scene of scenes) {
    scene.traverse((object) => {
      const { material } = object as Object3D & { material?: Material | Material[] }
      if (material === undefined) return
      add(object.id)
      for (const m of Array.isArray(material) ? material : [material]) {
        add(m.id)
        add(m.version)
        count++
      }
    })
  }
  return `${count}:${hash}`
}

/** Whether a song's hand cages are Rolling's now (applyHandCages may have just changed them). */
function drawsRolling(song: SongParts): boolean {
  return song.cageStyles.shown === 'rolling'
}

/** Runs a build's steps to the end. */
function runSteps<T>(steps: Generator<void, T>): T {
  for (;;) {
    const next = steps.next()
    if (next.done === true) return next.value
  }
}

/** Engine.prepareSong's build: its steps, then its parts until setSong takes them. */
class PendingSong implements SongBuild {
  private parts: SongParts | null = null
  private taken = false

  constructor(
    readonly song: EngineSong,
    private readonly steps: Generator<void, SongParts>,
    private readonly release: (parts: SongParts) => void,
  ) {}

  get done(): boolean {
    return this.parts !== null
  }

  /** The parts once built (and not yet shown or discarded), else null. */
  get built(): SongParts | null {
    return this.taken ? null : this.parts
  }

  step(): boolean {
    if (this.parts === null) {
      const next = this.steps.next()
      if (next.done === true) this.parts = next.value
    }
    return this.parts !== null
  }

  /** The parts, built to the end now if steps are left; setSong owns them from here. */
  finish(): SongParts {
    this.parts ??= runSteps(this.steps)
    this.taken = true
    return this.parts
  }

  discard(): void {
    if (this.parts !== null && !this.taken) this.release(this.parts)
    this.taken = true
  }
}

/** A song's layers with a mesh and a dispose(). */
function songLayers(song: SongParts) {
  return [
    song.sustains.white,
    song.sustains.black,
    song.heads.white,
    song.heads.black,
    song.ridges,
    song.outline,
    song.pedals,
    song.handCages.right,
    song.handCages.left,
    song.names.white,
    song.names.black,
  ] as const
}

function onsetsOf(notes: readonly NoteInstance[]): Onset[] {
  return notes
    .map((n) => ({ tick: n.startTick, midi: n.midi, velocity: n.velocity }))
    .sort((a, b) => a.tick - b.tick)
}
