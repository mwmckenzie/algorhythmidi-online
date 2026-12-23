import type { QualityLevel } from '../settings/QualityLevel'
import type { ProbeMeasure } from './ProbeMeasure'

/**
 * The probe's pick (milestone 11 Phase 3b): the first level, best first, whose p90 fits its
 * whole budget. The dense moment it draws is already the margin; the governor handles worse.
 * When none fits, the last one tried; with nothing measured, Minimal.
 */
export function probeVerdict(measured: readonly ProbeMeasure[]): QualityLevel {
  const fits = measured.find((m) => m.p90 <= m.budgetMs)
  return fits?.level ?? measured[measured.length - 1]?.level ?? 'minimal'
}
