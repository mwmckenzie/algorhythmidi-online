import type { CagePlanInput } from '@/core/cages/rolling/CagePlanInput'
import { planSongCages } from '@/core/cages/rolling/planSongCages'
import type { RollingCages } from '@/core/cages/rolling/RollingCages'
import { spliceLoopPlan } from '@/core/cages/rolling/spliceLoopPlan'
import { BarMap } from '@/core/timing/BarMap'
import { packCageQuads } from '@/engine/model/packCageQuads'
import type { RollingCageBuild } from '@/engine/model/RollingCageBuild'
import { rollingCageQuads } from '@/engine/model/rollingCageQuads'

/** Song plans kept (a loop's build reuses its song's): a few songs and planner settings. */
const PLANS_KEPT = 4

/**
 * Builds rolling hand cages in the cages worker (milestone 15): the song's plan (kept by its
 * key, so a loop on the same song plans only the loop), the loop's spliced in, both hands'
 * quads, packed. Everything the main thread used to do in the plan reply's task.
 */
export class RollingCageBuilder {
  private readonly plans = new Map<string, RollingCages>()

  /** `plan`: the planner (tests count its calls). */
  constructor(private readonly plan: (input: CagePlanInput) => RollingCages = planSongCages) {}

  build(
    key: string,
    input: CagePlanInput,
    region: { readonly startTick: number; readonly endTick: number } | null,
  ): RollingCageBuild {
    const song = this.songPlan(key, input)
    const plan =
      region === null ? song : spliceLoopPlan(song, this.plan({ ...input, region }), region)
    const barMap = BarMap.fromSong(input, input.override)
    // Ticks a beat at a tick, from the song's own bar map: as the engine read it.
    const beat = (tick: number) =>
      barMap.ticksPerBeat(Math.max(barMap.firstBar, barMap.tickToPosition(tick).bar))
    return {
      cages: {
        right: packCageQuads(rollingCageQuads(plan, 'right', beat)),
        left: packCageQuads(rollingCageQuads(plan, 'left', beat)),
      },
      pedalHolds: plan.pedalHolds,
      loop: region,
    }
  }

  private songPlan(key: string, input: CagePlanInput): RollingCages {
    let plan = this.plans.get(key)
    if (plan === undefined) {
      plan = this.plan({ ...input, region: null })
      if (this.plans.size >= PLANS_KEPT) {
        const oldest = this.plans.keys().next().value
        if (oldest !== undefined) this.plans.delete(oldest)
      }
    } else this.plans.delete(key)
    // Most recent last.
    this.plans.set(key, plan)
    return plan
  }
}
