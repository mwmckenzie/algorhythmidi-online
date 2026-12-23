import { MM_PER_UNIT } from './formatSettingValue'
import type { AnySettingDefinition, NumberSetting, SettingUnit } from './SettingDefinition'

/** Shown units per stored unit, for the decimals shown. */
const SHOWN: Partial<Record<SettingUnit, number>> = { mm: MM_PER_UNIT, percent: 100 }

/** The largest 1-2-5 value (…, 0.1, 0.2, 0.5, 1, 2, 5, …) at most `limit`. */
function clean125(limit: number): number {
  const decade = 10 ** Math.floor(Math.log10(limit) + 1e-9)
  for (const m of [5, 2, 1])
    if (m * decade <= limit * (1 + 1e-9)) return Number((m * decade).toPrecision(6))
  return decade
}

/** Decimals that show every step apart: one for 0.235 mm, two for 0.047 mm, none for 2. */
function digitsFor(shownStep: number): number {
  let digits = 0
  while (10 ** -digits > shownStep * (1 + 1e-9)) digits++
  return digits
}

/**
 * A number setting with a step at least 5× finer, a clean 1-2-5 value: 0.05 → 0.01, 1 → 0.2,
 * 10 → 2 (milestone 11 Phase 1d, "Finer slider steps"). Clean in the stored unit, so every old
 * value and default stays on the grid (a 0.2 mm grid would miss 23.5 mm, one white key); mm
 * then shows a decimal for its 0.235 mm steps. The old step stays as `coarseStep`; `digits`
 * grows to show the new step. Whole-only settings keep theirs.
 */
function finer(def: NumberSetting): NumberSetting {
  if (def.whole === true) return def
  const step = clean125(def.step / 5)
  const shownDigits = digitsFor(step * (SHOWN[def.unit] ?? 1))
  return {
    ...def,
    coarseStep: def.step,
    step,
    // mm always counted its digits in mm; the others keep theirs if they show more.
    digits: def.unit === 'mm' ? shownDigits : Math.max(def.digits, shownDigits),
  }
}

/** The registry with every number setting's step made finer (see `finer`). */
export function withFineSteps<T extends { readonly [key: string]: AnySettingDefinition }>(
  registry: T,
): T {
  const out: Record<string, AnySettingDefinition> = {}
  for (const [key, def] of Object.entries(registry))
    out[key] = def.kind === 'number' ? finer(def) : def
  return out as T
}
