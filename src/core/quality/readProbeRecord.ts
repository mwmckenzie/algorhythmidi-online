import { QUALITY_LEVEL_ORDER } from '../settings/QUALITY_LEVELS'
import type { QualityLevel } from '../settings/QualityLevel'
import type { ProbeRecord } from './ProbeRecord'

const isLevel = (x: unknown): x is QualityLevel => QUALITY_LEVEL_ORDER.some((level) => level === x)

/** A stored probe record for this GPU, or null (none, damaged, or measured on another GPU). */
export function readProbeRecord(raw: unknown, gpu: string): ProbeRecord | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Partial<Record<keyof ProbeRecord, unknown>>
  if (r.version !== 1 || r.gpu !== gpu || !isLevel(r.level)) return null
  if (typeof r.at !== 'string' || typeof r.rule !== 'string' || !Array.isArray(r.measured)) {
    return null
  }
  return raw as ProbeRecord
}
