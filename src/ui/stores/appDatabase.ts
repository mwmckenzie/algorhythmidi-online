import { AlgorhythmidiDb } from '@/data/AlgorhythmidiDb'

let db: AlgorhythmidiDb | null = null

/** The app's one database, shared by the stores (created on first use). */
export function appDatabase(): AlgorhythmidiDb {
  db ??= new AlgorhythmidiDb()
  return db
}
