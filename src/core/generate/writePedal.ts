import type { PedalInterval } from '../song/PedalInterval'
import type { GeneratorSettings } from './GeneratorSettings'
import { last } from './last'
import type { MeterPlan } from './MeterPlan'
import type { PlacedBlock } from './writeLead'

interface Span {
  readonly start: number
  readonly end: number
}

/** When the pedal is down in the new song, in order and apart. */
export function writePedal(input: {
  readonly settings: Pick<GeneratorSettings, 'pedalMode' | 'pedalBars' | 'pedalLift'>
  readonly placed: readonly PlacedBlock[]
  readonly source: readonly PedalInterval[]
  readonly meter: MeterPlan
  readonly ppq: number
  readonly endTick: number
}): Span[] {
  const { settings, placed, source, meter, ppq, endTick } = input
  if (settings.pedalMode === 'none') return []
  if (settings.pedalMode === 'bars') {
    const out: Span[] = []
    for (let bar = 0; meter.barStart(bar) < endTick; bar += settings.pedalBars) {
      const from = meter.barStart(bar)
      const beat = (ppq * 4) / meter.barAt(from).meter.denominator
      const start = from + (beat * settings.pedalLift) / 100
      const end = Math.min(endTick, meter.barStart(bar + settings.pedalBars))
      if (end > start) out.push({ start, end })
    }
    return out
  }
  // The pedal as it was under each block; blocks that follow on keep it down between them.
  const spans = source.map((p) => ({ start: p.startTick, end: p.endTick }))
  const out: Span[] = []
  for (const { block, start } of placed) {
    for (const span of spans) {
      const from = Math.max(span.start, block.start)
      const to = Math.min(span.end, block.start + block.duration)
      if (to <= from) continue
      out.push({
        start: Math.min(endTick, start + from - block.start),
        end: Math.min(endTick, start + to - block.start),
      })
    }
  }
  return join(out.filter((s) => s.end > s.start))
}

function join(spans: readonly Span[]): Span[] {
  const out: Span[] = []
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const before = last(out)
    if (before !== undefined && span.start <= before.end)
      out[out.length - 1] = { start: before.start, end: Math.max(before.end, span.end) }
    else out.push(span)
  }
  return out
}
