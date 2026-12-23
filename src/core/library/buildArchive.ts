import { strToU8, zipSync, type Zippable } from 'fflate'

import { EMPTY_COLOUR_SETS } from '../color/EMPTY_COLOUR_SETS'
import type { NoteColourSets } from '../color/NoteColourSets'
import type { LookFile } from '../looks/LookFile'
import type { LookEdits } from '../looks/LookEdits'
import type { LookPins } from '../looks/LookPins'
import type { StageFile } from '../stages/StageFile'
import type { MeterOverride } from '../timing/MeterOverride'
import type { LibraryDocument } from './LibraryDocument'
import type { SongHandsRow } from './SongHandsRow'
import type { SongMetaEdit } from './SongMetaEdit'

export const LIBRARY_FORMAT = 'algorhythmidi-library'
export const LIBRARY_VERSION = '1.0'

/**
 * Zips all uploads plus library.json: song details, meters, hands, how generated songs were made,
 * and the looks. MIDI is already compact, so files are stored, not deflated.
 */
export function buildArchive(input: {
  readonly uploads: readonly {
    readonly songId: string
    readonly fileName: string
    readonly addedAt: number
    readonly title?: string
    readonly composer?: string
    readonly bytes: Uint8Array
  }[]
  readonly meta: ReadonlyMap<string, SongMetaEdit>
  readonly overrides: ReadonlyMap<string, MeterOverride>
  readonly hands: readonly SongHandsRow[]
  readonly generations: LibraryDocument['generations']
  readonly looks: LookFile
  readonly noteColourSets?: NoteColourSets
  readonly stages?: StageFile
  readonly lookOverrides?: LookEdits
  readonly lookPins?: LookPins
  readonly exportedAt: Date
}): Uint8Array {
  const files: Zippable = {}
  const used = new Set<string>()
  const uploads = input.uploads.map((u) => {
    const path = uniquePath(u.fileName, used)
    files[path] = [u.bytes, { level: 0 }]
    const { songId, fileName, addedAt, title, composer } = u
    return {
      songId,
      fileName,
      addedAt,
      path,
      ...(title === undefined ? {} : { title }),
      ...(composer === undefined ? {} : { composer }),
    }
  })
  const document: LibraryDocument = {
    format: LIBRARY_FORMAT,
    version: LIBRARY_VERSION,
    exportedAt: input.exportedAt.toISOString(),
    uploads,
    meta: Object.fromEntries(input.meta),
    meterOverrides: Object.fromEntries(input.overrides),
    hands: input.hands,
    generations: input.generations,
    looks: input.looks,
    noteColourSets: input.noteColourSets ?? EMPTY_COLOUR_SETS,
    ...(input.stages !== undefined ? { stages: input.stages } : {}),
    lookOverrides: input.lookOverrides ?? {},
    lookPins: input.lookPins ?? {},
  }
  files['library.json'] = strToU8(JSON.stringify(document, null, 2))
  return zipSync(files)
}

/** uploads/<name>, with -2, -3… before the extension when two uploads share a file name. */
function uniquePath(fileName: string, used: Set<string>): string {
  const safe = fileName.replace(/[/\\]/g, '_')
  const dot = safe.lastIndexOf('.')
  const stem = dot > 0 ? safe.slice(0, dot) : safe
  const ext = dot > 0 ? safe.slice(dot) : ''
  let path = `uploads/${safe}`
  for (let n = 2; used.has(path.toLowerCase()); n++) path = `uploads/${stem}-${n}${ext}`
  used.add(path.toLowerCase())
  return path
}
