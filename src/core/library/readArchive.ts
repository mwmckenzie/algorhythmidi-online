import { strFromU8, unzipSync } from 'fflate'

import { readColourSets } from '../color/readColourSets'
import type { LookFile } from '../looks/LookFile'
import { readLookEdits, readLookPins } from '../looks/readLooks'
import type { StageFile } from '../stages/StageFile'
import type { MeterOverride } from '../timing/MeterOverride'
import type { ArchiveContents } from './ArchiveContents'
import { LIBRARY_FORMAT } from './buildArchive'
import type { LibraryDocument } from './LibraryDocument'
import { readGeneratorSettings } from '../generate/readGeneratorSettings'
import { readHandRow } from './readHandRow'
import type { SongMetaEdit } from './SongMetaEdit'

const SUPPORTED_MAJOR = 1
/** PianoMeister's backups: the songs and what describes them are laid out the same way. */
const SISTER_FORMAT = 'pianomeister-library'

/**
 * Reads a library export. Throws with a user-facing reason when the file isn't one, or comes
 * from an incompatible version. Malformed individual entries are dropped, not fatal.
 */
export function readArchive(bytes: Uint8Array): ArchiveContents {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new Error('Not a zip file')
  }
  const json = files['library.json']
  if (json === undefined) throw new Error('Not an Algorhythmidi library export (no library.json)')
  let raw: unknown
  try {
    raw = JSON.parse(strFromU8(json))
  } catch {
    throw new Error('library.json is not valid JSON')
  }
  if (!isRecord(raw) || (raw.format !== LIBRARY_FORMAT && raw.format !== SISTER_FORMAT)) {
    throw new Error('Not an Algorhythmidi library export')
  }
  const major = typeof raw.version === 'string' ? Number.parseInt(raw.version, 10) : NaN
  if (major !== SUPPORTED_MAJOR) {
    throw new Error(`Unsupported library export version ${String(raw.version)}`)
  }

  const uploads: LibraryDocument['uploads'][number][] = []
  const contents: ArchiveContents['uploads'][number][] = []
  for (const u of Array.isArray(raw.uploads) ? raw.uploads : []) {
    if (!isRecord(u)) continue
    const { songId, fileName, addedAt, path } = u
    if (typeof songId !== 'string' || typeof fileName !== 'string') continue
    if (typeof addedAt !== 'number' || typeof path !== 'string') continue
    const file = files[path]
    if (file === undefined) continue
    uploads.push({ songId, fileName, addedAt, path })
    contents.push({
      fileName,
      addedAt,
      bytes: file,
      ...(typeof u.title === 'string' && u.title !== '' ? { title: u.title } : {}),
      ...(typeof u.composer === 'string' ? { composer: u.composer } : {}),
    })
  }

  const document: LibraryDocument = {
    format: raw.format,
    version: raw.version as string,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
    uploads,
    meta: pick(raw.meta, toMetaEdit),
    meterOverrides: pick(raw.meterOverrides, toMeterOverride),
    hands: readHands(raw),
    generations: readGenerations(raw.generations),
    // Looks are checked entry by entry when they're merged (readLookFile).
    ...(isRecord(raw.looks) && raw.looks.format === 'pianomeister-look'
      ? { looks: raw.looks as unknown as LookFile }
      : {}),
    ...(raw.noteColourSets === undefined
      ? {}
      : { noteColourSets: readColourSets(raw.noteColourSets) }),
    // Stages are checked entry by entry when they're merged (readStageFile), as looks.
    ...(isRecord(raw.stages) && raw.stages.format === 'pianomeister-stage'
      ? { stages: raw.stages as unknown as StageFile }
      : {}),
    ...(raw.lookOverrides === undefined ? {} : { lookOverrides: readLookEdits(raw.lookOverrides) }),
    ...(raw.lookPins === undefined ? {} : { lookPins: readLookPins(raw.lookPins) }),
  }
  return { document, uploads: contents }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The hands: a list of its own here, the first profile's among a PianoMeister backup's. */
function readHands(raw: Record<string, unknown>): LibraryDocument['hands'] {
  const practice = isRecord(raw.practice) ? raw.practice : {}
  const rows = raw.format === LIBRARY_FORMAT ? raw.hands : practice.handAssignments
  const bySong = new Map<string, LibraryDocument['hands'][number]>()
  for (const v of Array.isArray(rows) ? rows : []) {
    const row = readHandRow(v)
    if (row !== null && !bySong.has(row.songId)) bySong.set(row.songId, row)
  }
  return [...bySong.values()]
}

function readGenerations(value: unknown): LibraryDocument['generations'] {
  if (!Array.isArray(value)) return []
  return value.flatMap((v: unknown) => {
    if (!isRecord(v) || !isRecord(v.stats)) return []
    const { songId, sourceId, sourceTitle, seed, createdAt } = v
    if (typeof songId !== 'string' || typeof sourceId !== 'string') return []
    if (typeof sourceTitle !== 'string' || typeof seed !== 'number') return []
    return [
      {
        songId,
        sourceId,
        sourceTitle,
        seed,
        settings: readGeneratorSettings(v.settings),
        stats: v.stats as unknown as LibraryDocument['generations'][number]['stats'],
        createdAt: typeof createdAt === 'number' ? createdAt : 0,
      },
    ]
  })
}

function pick<T>(value: unknown, convert: (v: unknown) => T | null): Record<string, T> {
  const out: Record<string, T> = {}
  if (!isRecord(value)) return out
  for (const [key, v] of Object.entries(value)) {
    const converted = convert(v)
    if (converted !== null) out[key] = converted
  }
  return out
}

function toMetaEdit(value: unknown): SongMetaEdit | null {
  if (!isRecord(value)) return null
  const { title, composer, tags } = value
  const edit: { title?: string; composer?: string; tags?: string[] } = {}
  if (typeof title === 'string') edit.title = title
  if (typeof composer === 'string') edit.composer = composer
  if (Array.isArray(tags) && tags.every((t) => typeof t === 'string')) edit.tags = tags
  return Object.keys(edit).length > 0 ? edit : null
}

function toMeterOverride(value: unknown): MeterOverride | null {
  if (!isRecord(value) || !isRecord(value.timeSignature)) return null
  const { numerator, denominator } = value.timeSignature
  const { barOneStartTick } = value
  const valid =
    Number.isInteger(numerator) &&
    (numerator as number) >= 1 &&
    (numerator as number) <= 32 &&
    [1, 2, 4, 8, 16, 32].includes(denominator as number) &&
    Number.isInteger(barOneStartTick) &&
    (barOneStartTick as number) >= 0
  if (!valid) return null
  return {
    timeSignature: { numerator: numerator as number, denominator: denominator as number },
    barOneStartTick: barOneStartTick as number,
  }
}
