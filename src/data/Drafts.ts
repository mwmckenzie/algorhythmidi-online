import type { AlgorhythmidiDb } from './AlgorhythmidiDb'
import type { StoredDraft } from './StoredDraft'

/** The last generated song, kept over a reload until the next one replaces it. */
export class Drafts {
  constructor(private readonly db: AlgorhythmidiDb) {}

  async latest(): Promise<StoredDraft | null> {
    return (await this.db.drafts.get('latest')) ?? null
  }

  async save(draft: StoredDraft): Promise<void> {
    await this.db.drafts.put(draft)
  }
}
