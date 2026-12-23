import type { SettingKey } from '../settings/SettingKey'
import { defaultValue } from '../settings/settingValues'
import { BUILT_IN_LOOKS } from './BUILT_IN_LOOKS'
import { EMPTY_LOOKS } from './EMPTY_LOOKS'
import type { Look } from './Look'
import { LOOK_KEYS } from './LOOK_KEYS'
import type { LookEdits } from './LookEdits'
import type { LookPins } from './LookPins'
import type { LooksState } from './LooksState'
import { readLookValues } from './readLookValues'

const MAX_NAME = 60

/**
 * Looks as settings v6–v8 stored them in localStorage (milestone 9.1 moves saved looks to the
 * database). Values are first migrated from the stored version (`migrate`) and validated like
 * stored settings; those looks held appearance only, so every look key they lack is filled in
 * from today's defaults — the self-contained rule, decided once, at the move. Malformed entries
 * and duplicate or built-in ids are skipped. The active id is kept as stored: it may name a look
 * that's already in the database.
 */
export function readLooks(
  raw: unknown,
  migrate: (values: Record<string, unknown>) => Record<string, unknown> = (v) => v,
  now = new Date().toISOString(),
): LooksState {
  if (!isRecord(raw)) return EMPTY_LOOKS
  const ids = new Set(BUILT_IN_LOOKS.map((look) => look.id))
  const saved: Look[] = []
  const start = Date.parse(now)
  for (const entry of Array.isArray(raw.saved) ? raw.saved : []) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string') {
      continue
    }
    const name = entry.name.trim().slice(0, MAX_NAME)
    if (name === '' || ids.has(entry.id)) continue
    ids.add(entry.id)
    const stored = readLookValues(migrate(isRecord(entry.values) ? entry.values : {}))
    const values: Partial<Record<SettingKey, unknown>> = {}
    for (const key of LOOK_KEYS) values[key] = key in stored ? stored[key] : defaultValue(key)
    // A millisecond apart, so the database lists them in the order they were saved.
    const createdAt = new Date(start + saved.length).toISOString()
    saved.push({ id: entry.id, name, builtIn: false, createdAt, updatedAt: createdAt, values })
  }
  return {
    active: typeof raw.active === 'string' ? raw.active : null,
    saved,
    edits: readLookEdits(raw.edits),
    // "Set for all looks" (milestone 11.6) wrote overrides; from fix(m9) they're pins.
    pins: { ...pinsFromOverrides(readLookEdits(raw.overrides)), ...readLookPins(raw.pins) },
  }
}

/** Settings pinned for all looks (fix(m9)), each value validated like a look's. */
export function readLookPins(raw: unknown): LookPins {
  return isRecord(raw) ? readLookValues(raw) : {}
}

/**
 * Milestone 11.6's overrides as pins: "Set for all looks" gave every built-in the same value, so
 * each setting in them is pinned at it (the first built-in's, when a reset left them apart; the
 * screen's value is adopted once the state is read).
 */
function pinsFromOverrides(overrides: LookEdits): LookPins {
  const pins: Partial<Record<SettingKey, unknown>> = {}
  for (const look of BUILT_IN_LOOKS) {
    for (const [key, value] of Object.entries(overrides[look.id] ?? {})) {
      if (!(key in pins)) pins[key as SettingKey] = value
    }
  }
  return pins
}

/**
 * Changes to built-in looks (milestone 11.6's overrides, fix(m9)'s edits): only for built-in ids,
 * each value validated like a look's (unknown, stage and cost keys dropped, numbers clamped).
 */
export function readLookEdits(raw: unknown): LookEdits {
  if (!isRecord(raw)) return {}
  const builtIns = new Set(BUILT_IN_LOOKS.map((look) => look.id))
  const out: Record<string, Partial<Record<SettingKey, unknown>>> = {}
  for (const [id, values] of Object.entries(raw)) {
    if (!builtIns.has(id) || !isRecord(values)) continue
    const read = readLookValues(values)
    if (Object.keys(read).length > 0) out[id] = read
  }
  return out
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
