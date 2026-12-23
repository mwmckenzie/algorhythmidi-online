import { GENERATOR_FIELDS } from './GENERATOR_FIELDS'
import type { GeneratorField } from './GeneratorField'
import type { GeneratorSettings } from './GeneratorSettings'

function readField(field: GeneratorField, value: unknown): number | boolean | string {
  switch (field.kind) {
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return field.default
      const stepped = Math.round((value - field.min) / field.step) * field.step + field.min
      // Steps such as 0.1 leave float dust.
      return Number(Math.min(field.max, Math.max(field.min, stepped)).toFixed(4))
    }
    case 'toggle':
      return typeof value === 'boolean' ? value : field.default
    case 'choice':
      return field.options.some((o) => o.value === value) ? (value as string) : field.default
  }
}

/**
 * Settings from anywhere (storage, a file, another version): every value within its limits, the
 * default where one is missing or makes no sense, and nothing unknown.
 */
export function readGeneratorSettings(raw: unknown): GeneratorSettings {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  return Object.fromEntries(
    Object.entries(GENERATOR_FIELDS).map(([key, field]) => [key, readField(field, from[key])]),
  ) as unknown as GeneratorSettings
}

export const DEFAULT_GENERATOR_SETTINGS: GeneratorSettings = readGeneratorSettings({})
