import type { TimeSignature } from '../timing/TimeSignature'
import type { GeneratorSettings } from './GeneratorSettings'
import { last } from './last'
import { pickWeighted } from './pickWeighted'

const sameMeter = (a: TimeSignature, b: TimeSignature) =>
  a.numerator === b.numerator && a.denominator === b.denominator

/**
 * The new song's bars, the layer written before its notes: each bar's time signature follows from
 * the bars before it (a chain of its own), or is the source's, or one meter throughout. It has a
 * random stream to itself, so the bars are the same however many the notes turn out to need.
 */
export class MeterPlan {
  private readonly meters: TimeSignature[] = []
  /** Each bar's start, and the end of the last. */
  private readonly starts: number[] = [0]
  private readonly source: readonly TimeSignature[]

  constructor(
    /** The time signature of each bar of the source. */
    source: readonly TimeSignature[],
    private readonly ppq: number,
    private readonly settings: Pick<
      GeneratorSettings,
      'meterMode' | 'meterOrder' | 'meterWeightPower' | 'meterBeats' | 'meterUnit' | 'start'
    >,
    private readonly random: () => number,
  ) {
    this.source = source.length > 0 ? source : [{ numerator: 4, denominator: 4 }]
  }

  /** The bar at `tick`, and where it starts and ends. */
  barAt(tick: number): { bar: number; start: number; end: number; meter: TimeSignature } {
    while ((last(this.starts) as number) <= tick) this.add()
    let low = 0
    let high = this.meters.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if ((this.starts[middle] as number) <= tick) low = middle
      else high = middle - 1
    }
    return {
      bar: low,
      start: this.starts[low] as number,
      end: this.starts[low + 1] as number,
      meter: this.meters[low] as TimeSignature,
    }
  }

  barStart(bar: number): number {
    while (this.meters.length < bar) this.add()
    return this.starts[bar] as number
  }

  /** The next bar line after `tick` that the notes must not cross. */
  nextSync(tick: number, everyBars: number): number {
    const { bar } = this.barAt(tick)
    return this.barStart((Math.floor(bar / everyBars) + 1) * everyBars)
  }

  /** The time signatures up to `endTick`, where they change. */
  changes(endTick: number): { tick: number; meter: TimeSignature }[] {
    this.barAt(Math.max(0, endTick - 1))
    const out: { tick: number; meter: TimeSignature }[] = []
    this.meters.forEach((meter, bar) => {
      const tick = this.starts[bar] as number
      const before = last(out)
      if (tick < Math.max(1, endTick) && (before === undefined || !sameMeter(before.meter, meter)))
        out.push({ tick, meter })
    })
    return out
  }

  private add(): void {
    const meter = this.next()
    this.meters.push(meter)
    const ticks = (this.ppq * 4 * meter.numerator) / meter.denominator
    this.starts.push((last(this.starts) as number) + ticks)
  }

  private next(): TimeSignature {
    const { source, meters, settings } = this
    if (settings.meterMode === 'fixed')
      return { numerator: settings.meterBeats, denominator: Number(settings.meterUnit) }
    if (settings.meterMode === 'main') return this.commonest()
    if (settings.meterMode === 'source')
      return source[meters.length % source.length] as TimeSignature
    if (meters.length === 0 && settings.start === 'opening') return source[0] as TimeSignature
    // The bars that followed the longest match for the last few; at worst, any bar.
    for (let order = Math.min(settings.meterOrder, meters.length); order >= 0; order--) {
      const recent = meters.slice(meters.length - order)
      const followers = source.filter((_, i) => {
        if (i < order) return false
        return recent.every((m, k) => sameMeter(m, source[i - order + k] as TimeSignature))
      })
      if (followers.length > 0) return this.choose(followers)
    }
    return source[0] as TimeSignature
  }

  private choose(meters: readonly TimeSignature[]): TimeSignature {
    const options = countMeters(meters)
    const weights = options.map((o) => o.count ** this.settings.meterWeightPower)
    return (options[pickWeighted(weights, this.random)] as (typeof options)[number]).meter
  }

  private commonest(): TimeSignature {
    const options = countMeters(this.source)
    return options.reduce((best, o) => (o.count > best.count ? o : best)).meter
  }
}

function countMeters(meters: readonly TimeSignature[]) {
  const out: { meter: TimeSignature; count: number }[] = []
  for (const meter of meters) {
    const known = out.find((o) => sameMeter(o.meter, meter))
    if (known === undefined) out.push({ meter, count: 1 })
    else known.count++
  }
  return out
}
