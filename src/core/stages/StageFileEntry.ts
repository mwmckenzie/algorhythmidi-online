/** One stage in a `.pmstage.json` file (milestone 11.6). */
export interface StageFileEntry {
  readonly id: string
  readonly name: string
  /** ISO 8601. */
  readonly createdAt: string
  /** Stored-settings shape: `{ section: { field: value } }`. */
  readonly settings: Readonly<Record<string, Readonly<Record<string, unknown>>>>
}
