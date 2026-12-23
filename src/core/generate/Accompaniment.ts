import type { Block } from './Block'
import type { GeneratorSettings } from './GeneratorSettings'
import { pickWeighted } from './pickWeighted'
import type { SourceNote } from './SourceNote'

/** What the other parts played under one lead block: a list of notes per part, maybe empty. */
type Under = readonly (readonly SourceNote[])[]

type AccompanimentSettings = Pick<
  GeneratorSettings,
  'accompaniment' | 'accompanimentWeightPower' | 'accompanimentDensity'
>

/** What each lead block had under it in the source, and the choice of what to put there now. */
export class Accompaniment {
  /** By lead block index. */
  private readonly under: readonly Under[]
  private readonly sameStep = new Map<string, Block[]>()

  constructor(
    private readonly blocks: readonly Block[],
    parts: readonly (readonly SourceNote[])[],
    private readonly settings: AccompanimentSettings,
    private readonly random: () => number,
  ) {
    this.under = blocks.map((block, i) => {
      // Whatever starts after the last block's end still belongs to it.
      const end = i === blocks.length - 1 ? Infinity : block.start + block.duration
      return parts.map((notes) => notes.filter((n) => n.start >= block.start && n.start < end))
    })
    for (const block of blocks) {
      const same = this.sameStep.get(block.key)
      if (same === undefined) this.sameStep.set(block.key, [block])
      else same.push(block)
    }
  }

  /** The notes to play under a block, with the source tick they are counted from. */
  choose(block: Block): { readonly notes: readonly SourceNote[]; readonly from: number }[] {
    const { settings } = this
    const own = this.under[block.index] ?? []
    const places = this.sameStep.get(block.key) ?? [block]
    const together = settings.accompaniment === 'together' ? this.pick(places, (u) => u) : block
    return own.flatMap((_, part) => {
      const from =
        settings.accompaniment === 'independent'
          ? this.pick(places, (u) => [u[part] ?? []])
          : together
      const played =
        settings.accompanimentDensity >= 100 || this.random() * 100 < settings.accompanimentDensity
      const notes = this.under[from.index]?.[part] ?? []
      return played && notes.length > 0 ? [{ notes, from: from.start }] : []
    })
  }

  /** One of the places, those that sounded alike weighted by how many they are. */
  private pick(places: readonly Block[], heard: (under: Under) => Under): Block {
    const groups = new Map<string, { block: Block; count: number }>()
    for (const block of places) {
      const key = heard(this.under[block.index] ?? [])
        .map((notes) => notes.map((n) => `${n.start - block.start}:${n.midi}:${n.length}`).join())
        .join('|')
      const group = groups.get(key)
      if (group === undefined) groups.set(key, { block, count: 1 })
      else group.count++
    }
    const options = [...groups.values()]
    const weights = options.map((o) => o.count ** this.settings.accompanimentWeightPower)
    return (options[pickWeighted(weights, this.random)] as (typeof options)[number]).block
  }
}
