import type { Block } from './Block'
import type { GeneratorSettings } from './GeneratorSettings'
import { last } from './last'
import { pickWeighted } from './pickWeighted'

/** What follows a context: each different next block, with every place in the source it was. */
type Followers = ReadonlyMap<string, readonly Block[]>

/** How well a place in the source fits the place being written, 0–1. */
export type Fit = (block: Block) => number

interface Option {
  readonly key: string
  readonly places: readonly Block[]
  readonly weight: number
}

/** The source's lead part as a chain: what came after every run of up to `order` blocks. */
export class ChainModel {
  /** By order (from 1), then by the run's keys. */
  private readonly followers: ReadonlyMap<string, Map<string, Block[]>>[] = []

  constructor(
    readonly blocks: readonly Block[],
    order: number,
  ) {
    for (let length = 1; length <= order; length++) {
      const table = new Map<string, Map<string, Block[]>>()
      for (let i = length; i < blocks.length; i++) {
        const context = contextKey(blocks.slice(i - length, i))
        const next = blocks[i] as Block
        let options = table.get(context)
        if (options === undefined) table.set(context, (options = new Map()))
        const places = options.get(next.key)
        if (places === undefined) options.set(next.key, [next])
        else places.push(next)
      }
      this.followers.push(table)
    }
  }

  after(run: readonly Block[]): Followers {
    return this.followers[run.length - 1]?.get(contextKey(run)) ?? new Map()
  }
}

const contextKey = (blocks: readonly Block[]) => blocks.map((b) => b.key).join('\n')

type ChooserSettings = Pick<
  GeneratorSettings,
  | 'order'
  | 'weightPower'
  | 'fallbackWeightPower'
  | 'surprise'
  | 'mutation'
  | 'repeatDecay'
  | 'syncCheck'
>

/**
 * The ways on from one point of the new song. Each is given out once, the longest memory first,
 * so backing up to this point tries another way rather than the same one again.
 */
export class StepChooser {
  private readonly tried = new Set<string>()
  /** Memory lengths still to try, longest first. */
  private readonly orders: number[] = []
  private options: Option[] = []
  /** Ways on at the first memory length that had any: more than one is a real choice. */
  firstChoice = 0

  constructor(
    private readonly model: ChainModel,
    /** The last blocks written, at most `order` of them. */
    private readonly recent: readonly Block[],
    /** Ticks to the next bar line that mustn't be crossed. */
    private readonly room: number,
    private readonly fit: Fit,
    private readonly settings: ChooserSettings,
    private readonly random: () => number,
  ) {
    const surprised = settings.surprise > 0 && random() * 100 < settings.surprise
    for (let n = surprised ? 1 : recent.length; n >= 1; n--) this.orders.push(n)
  }

  next(): Block | null {
    while (this.options.length === 0) {
      const order = this.orders.shift()
      if (order === undefined) return null
      this.options = this.optionsAt(order)
      if (this.firstChoice === 0) this.firstChoice = this.options.length
    }
    const mutate = this.settings.mutation > 0 && this.random() * 100 < this.settings.mutation
    const weights = this.options.map((o) => (mutate ? 1 : o.weight))
    const [option] = this.options.splice(pickWeighted(weights, this.random), 1) as [Option]
    this.tried.add(option.key)
    return option.places[pickWeighted(option.places.map(this.fit), this.random)] as Block
  }

  private optionsAt(order: number): Option[] {
    const { settings } = this
    const full = order === settings.order
    const power = full ? settings.weightPower : settings.fallbackWeightPower
    const checked = settings.syncCheck === 'always' || (settings.syncCheck === 'fallback' && !full)
    const previous = last(this.recent)
    const out: Option[] = []
    for (const [key, all] of this.model.after(this.recent.slice(-order))) {
      if (this.tried.has(key)) continue
      const places = checked ? all.filter((b) => b.duration <= this.room) : all
      if (places.length === 0) continue
      const fit = places.reduce((sum, b) => sum + this.fit(b), 0) / places.length
      const decay = key === previous?.key ? settings.repeatDecay : 1
      out.push({ key, places, weight: places.length ** power * decay * fit })
    }
    return out
  }
}
