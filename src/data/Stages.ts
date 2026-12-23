import type { Look } from '@/core/looks/Look'
import type { Stage } from '@/core/stages/Stage'

import type { AlgorhythmidiDb } from './AlgorhythmidiDb'
import { writeAtOnce } from './writeAtOnce'

/** The appState key set once saved looks have given up their stages (milestone 11.6). */
export const STAGES_FROM_LOOKS_KEY = 'stagesFromLooks'

/** Saved stages (milestone 11.6, brief decision 134), device-wide in the database. */
export class Stages {
  constructor(private readonly db: AlgorhythmidiDb) {}

  /** In the order they were saved (the stage select lists them so, newest last). */
  async list(): Promise<Stage[]> {
    return this.db.stages.orderBy('createdAt').toArray()
  }

  async put(stage: Stage): Promise<void> {
    // At once: the settings show an edited stage before it's written.
    await writeAtOnce(this.db, [{ table: this.db.stages, put: stage }])
  }

  async delete(id: string): Promise<void> {
    await writeAtOnce(this.db, [{ table: this.db.stages, delete: id }])
  }

  /**
   * Once per database: saved looks give up their stage keys, and stages are made of them
   * (`split`, migrateLooksToStages with the settings on screen). All in one transaction with
   * the mark, so an interrupted run simply runs again. True when it ran now.
   */
  async adoptFromLooks(
    split: (looks: readonly Look[]) => {
      readonly looks: readonly Look[]
      readonly stages: readonly Stage[]
    },
  ): Promise<boolean> {
    return this.db.transaction(
      'rw',
      [this.db.looks, this.db.stages, this.db.appState],
      async () => {
        if ((await this.db.appState.get(STAGES_FROM_LOOKS_KEY)) !== undefined) return false
        const { looks, stages } = split(await this.db.looks.toArray())
        await this.db.looks.bulkPut(looks.map((look) => ({ ...look, builtIn: false })))
        await this.db.stages.bulkAdd([...stages])
        await this.db.appState.put({ key: STAGES_FROM_LOOKS_KEY, value: '1' })
        return true
      },
    )
  }
}
