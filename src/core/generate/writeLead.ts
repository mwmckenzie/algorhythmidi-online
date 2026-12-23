import type { TimeSignature } from '../timing/TimeSignature'
import type { Block } from './Block'
import type { GeneratorSettings } from './GeneratorSettings'
import { last } from './last'
import type { MeterPlan } from './MeterPlan'
import { pickWeighted } from './pickWeighted'
import { ChainModel, StepChooser, type Fit } from './StepChooser'

/** A block of the source placed in the new song. */
export interface PlacedBlock {
  readonly block: Block
  readonly start: number
}

/** Where a block sat in its bar in the source. */
export interface SourcePlace {
  readonly intoBar: number
  readonly meter: TimeSignature
}

export type FinishReason = 'length' | 'minutes' | 'bars' | 'effort'

export interface LeadResult {
  readonly placed: readonly PlacedBlock[]
  readonly finished: FinishReason
  readonly iterations: number
  readonly backtracks: number
  /** Dead ends left by jumping somewhere else in the source. */
  readonly jumps: number
  /** How open each step's choice was, on average, 0–1: a jump or a forced step counts as 0. */
  readonly freedom: number
}

interface Frame extends PlacedBlock {
  readonly seconds: number
  chooser: StepChooser | null
  readonly freedom: number
}

/**
 * Writes the lead part: block after block from the chain, backing up at dead ends. The bars come
 * first (`meter`); the blocks are fitted to them. After `backtrackLimit` steps undone in a row
 * it gives up on that dead end: the song goes on from its furthest point somewhere else.
 */
export function writeLead(input: {
  readonly blocks: readonly Block[]
  readonly placeOf: (block: Block) => SourcePlace
  readonly meter: MeterPlan
  readonly settings: GeneratorSettings
  readonly secondsOf: (block: Block) => number
  /** Ticks close enough to count as the same place in the bar. */
  readonly tolerance: number
  readonly random: () => number
}): LeadResult {
  const { blocks, placeOf, meter, settings, secondsOf, tolerance, random } = input
  const model = new ChainModel(blocks, settings.order)
  const maxSeconds = settings.maxMinutes * 60
  const endTick = settings.maxBars === 0 ? Infinity : meter.barStart(settings.maxBars)

  /** How well a block's place in the source fits this tick: the beat and meter pulls. */
  const fitAt = (tick: number): Fit => {
    const beatPull = settings.beatAlignment / 100
    const meterPull = settings.meterMatch / 100
    if (beatPull === 0 && meterPull === 0) return () => 1
    const bar = meter.barAt(tick)
    const intoBar = tick - bar.start
    return (block) => {
      const place = placeOf(block)
      const onBeat = Math.abs(place.intoBar - intoBar) <= tolerance
      const sameMeter =
        place.meter.numerator === bar.meter.numerator &&
        place.meter.denominator === bar.meter.denominator
      return (onBeat ? 1 : 1 - beatPull) * (sameMeter ? 1 : 1 - meterPull)
    }
  }
  const roomAt = (tick: number) => meter.nextSync(tick, settings.syncBars) - tick

  /** A block to set off from at `tick`: at the start, and after a dead end. */
  const setOff = (tick: number, opening: boolean): Block => {
    if (opening) return blocks[0] as Block
    const fits = blocks.filter((b) => b.duration <= roomAt(tick))
    // The last block leads nowhere.
    const pool = (fits.length > 0 ? fits : blocks).filter((b) => b.index < blocks.length - 1)
    const from = pool.length > 0 ? pool : blocks
    return from[pickWeighted(from.map(fitAt(tick)), random)] as Block
  }

  const frames: Frame[] = []
  const push = (block: Block, start: number, freedom = 0) => {
    const seconds = (last(frames)?.seconds ?? 0) + secondsOf(block)
    frames.push({ block, start, seconds, chooser: null, freedom })
  }
  const endOf = (frame: Frame) => frame.start + frame.block.duration

  const opening = settings.start === 'opening'
  const first = opening
    ? (blocks[0] as Block)
    : (blocks[Math.floor(random() * blocks.length)] as Block)
  const { intoBar } = placeOf(first)
  const firstBar = meter.barAt(0)
  push(first, settings.keepDownbeat && intoBar < firstBar.end ? intoBar : 0)

  let iterations = 0
  let backtracks = 0
  let jumps = 0
  /** The furthest point reached before backing up: its length and its last steps. */
  let peak: { readonly length: number; readonly tail: readonly Frame[] } | null = null
  let undone = 0
  const backToPeak = () => {
    if (peak === null) return
    frames.length = peak.length - peak.tail.length
    frames.push(...peak.tail)
    peak = null
    undone = 0
  }
  let finished: FinishReason = 'length'
  while (frames.length < settings.blockCount) {
    const top = last(frames) as Frame
    if (top.seconds >= maxSeconds) {
      finished = 'minutes'
      break
    }
    if (endOf(top) >= endTick) {
      finished = 'bars'
      break
    }
    if (iterations >= settings.maxIterations) {
      finished = 'effort'
      break
    }
    iterations++
    const tick = endOf(top)
    top.chooser ??= new StepChooser(
      model,
      frames.slice(-settings.order).map((f) => f.block),
      roomAt(tick),
      fitAt(tick),
      settings,
      random,
    )
    const next = top.chooser.next()
    if (next !== null) {
      push(next, tick, top.chooser.freedom)
      // Past the furthest point: that dead end is behind us.
      if (peak !== null && frames.length > peak.length) {
        peak = null
        undone = 0
      }
      continue
    }
    if (undone < settings.backtrackLimit && frames.length > 1) {
      // No more than the limit is ever undone, so the steps before these stay.
      peak ??= { length: frames.length, tail: frames.slice(-settings.backtrackLimit) }
      frames.pop()
      undone++
      backtracks++
      continue
    }
    backToPeak()
    const end = endOf(last(frames) as Frame)
    push(setOff(end, false), end)
    jumps++
  }
  // Out of effort while backing up: what was undone was fine as far as it went.
  if (finished === 'effort') backToPeak()

  return {
    placed: frames.map(({ block, start }) => ({ block, start })),
    finished,
    iterations,
    backtracks,
    jumps,
    // The first step isn't chosen by the chain.
    freedom: frames.reduce((sum, f) => sum + f.freedom, 0) / Math.max(1, frames.length - 1),
  }
}
