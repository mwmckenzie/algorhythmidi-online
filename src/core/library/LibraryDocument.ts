import type { NoteColourSets } from '../color/NoteColourSets'
import type { Generation } from '../generate/Generation'
import type { LookEdits } from '../looks/LookEdits'
import type { LookFile } from '../looks/LookFile'
import type { LookPins } from '../looks/LookPins'
import type { StageFile } from '../stages/StageFile'
import type { MeterOverride } from '../timing/MeterOverride'
import type { SongHandsRow } from './SongHandsRow'
import type { SongMetaEdit } from './SongMetaEdit'

/** library.json inside a library export zip. */
export interface LibraryDocument {
  /** PianoMeister's own backups can be read too (songs, details, hands, meters and looks). */
  readonly format: 'algorhythmidi-library' | 'pianomeister-library'
  /** "major.minor"; readers reject other major versions. */
  readonly version: string
  /** ISO timestamp. */
  readonly exportedAt: string
  readonly uploads: readonly {
    readonly songId: string
    readonly fileName: string
    readonly addedAt: number
    /** As stored with the upload; PianoMeister's backups leave them to be guessed again. */
    readonly title?: string
    readonly composer?: string
    /** Path of the MIDI file inside the zip. */
    readonly path: string
  }[]
  /** Metadata edits for any song, bundled or uploaded, by songId. */
  readonly meta: Readonly<Record<string, SongMetaEdit>>
  readonly meterOverrides: Readonly<Record<string, MeterOverride>>
  readonly hands: readonly SongHandsRow[]
  /** How the generated songs were made. */
  readonly generations: readonly (Generation & { readonly songId: string })[]
  /** The saved looks (never the built-ins) and stages, as their own file formats. */
  readonly looks?: LookFile
  readonly stages?: StageFile
  readonly noteColourSets?: NoteColourSets
  /** Changes to the built-in looks, and settings pinned for all looks. */
  readonly lookOverrides?: LookEdits
  readonly lookPins?: LookPins
}
