// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { importMidi } from '../song/importMidi'
import { BUNDLED_LICENCES } from './BUNDLED_LICENCES'
import { BUNDLED_TAGS } from './BUNDLED_TAGS'
import { creditsLine } from './creditsLine'
import { computeSongFacts } from './computeSongFacts'
import { FACTS_VERSION } from './FACTS_VERSION'
import type { SongManifest } from './SongManifest'

const songsDir = new URL('../../../public/songs/', import.meta.url)
const manifest = JSON.parse(
  readFileSync(new URL('manifest.json', songsDir), 'utf8'),
) as SongManifest
const files = readdirSync(songsDir).filter((f) => /\.midi?$/i.test(f))

/** Each problem names the fix, so a failing diff says what to do. */
const stale = (what: string) => `${what}: run \`npm run songs:manifest\``

describe('bundled song manifest', () => {
  it('is up to date with the files in public/songs', async () => {
    const problems: string[] = []
    const listed = new Set(manifest.songs.map((s) => s.fileName))
    for (const f of files) if (!listed.has(f)) problems.push(stale(`${f} is missing`))
    for (const entry of manifest.songs) {
      if (!files.includes(entry.fileName)) {
        problems.push(stale(`${entry.fileName} has no file`))
        continue
      }
      const bytes = new Uint8Array(readFileSync(new URL(entry.fileName, songsDir)))
      const imported = await importMidi(bytes, { fileName: entry.fileName })
      const song =
        entry.barOneStartTick === undefined
          ? imported
          : { ...imported, barOneStartTick: entry.barOneStartTick }
      if (entry.id !== song.id) problems.push(stale(`${entry.fileName} has a stale hash`))
      if (JSON.stringify(entry.facts) !== JSON.stringify(computeSongFacts(song))) {
        problems.push(stale(`${entry.fileName} has stale facts`))
      }
    }
    expect(problems).toEqual([])
  })

  it("stores every bundled song's facts at the current FACTS_VERSION", () => {
    const outdated = manifest.songs
      .filter((s) => s.facts.factsVersion !== FACTS_VERSION)
      .map((s) => stale(`${s.fileName} has facts version ${s.facts.factsVersion ?? 'missing'}`))
    expect(outdated).toEqual([])
  })

  it('has a title for every song and starts with the Minuet (the first-run default)', () => {
    expect(manifest.songs.every((s) => s.title.trim() !== '')).toBe(true)
    expect(manifest.songs[0]?.title).toBe('Minuet in G')
  })

  it('gives every song a source, with a known licence and links that work', () => {
    const problems: string[] = []
    for (const { fileName, source } of manifest.songs) {
      if (source === undefined) {
        problems.push(`${fileName}: no source (spec rule 4)`)
        continue
      }
      if (!(source.licence in BUNDLED_LICENCES))
        problems.push(`${fileName}: licence ${source.licence}`)
      if (!source.licenceUrl.startsWith('https://')) problems.push(`${fileName}: licenceUrl`)
      // piano-midi.de serves its pages over http only.
      if (source.from !== 'ours' && !/^https?:\/\//.test(source.url))
        problems.push(`${fileName}: url`)
      if (source.from === 'ours' && source.licence !== 'CC0-1.0')
        problems.push(`${fileName}: ours is CC0`)
    }
    expect(problems).toEqual([])
  })

  it('puts bar 1 inside the song wherever a first-bar offset is set', () => {
    const bad = manifest.songs
      .filter(
        ({ barOneStartTick: t, facts }) => t !== undefined && (t <= 0 || t >= facts.durationTicks),
      )
      .map((s) => s.fileName)
    expect(bad).toEqual([])
  })

  it('tags every song with exactly one difficulty, and only known tags', () => {
    const difficulty: readonly string[] = BUNDLED_TAGS.difficulty
    const known: readonly string[] = [...BUNDLED_TAGS.difficulty, ...BUNDLED_TAGS.genre]
    const problems = manifest.songs.flatMap(({ fileName, tags }) => [
      ...(tags.filter((t) => difficulty.includes(t)).length === 1
        ? []
        : [`${fileName}: one difficulty`]),
      ...tags.filter((t) => !known.includes(t)).map((t) => `${fileName}: unknown tag "${t}"`),
    ])
    expect(problems).toEqual([])
  })

  it('lists every song in THIRD_PARTY_NOTICES.md too (scripts/third-party-notices.mjs)', () => {
    const notices = readFileSync(
      new URL('../../../THIRD_PARTY_NOTICES.md', import.meta.url),
      'utf8',
    )
    const lines = new Set(notices.split(/\r?\n/))
    const missing = manifest.songs
      .filter((s) => s.source !== undefined && !lines.has(creditsLine({ ...s, source: s.source })))
      .map((s) => `${s.fileName}: run node scripts/third-party-notices.mjs`)
    expect(missing).toEqual([])
  })
})
