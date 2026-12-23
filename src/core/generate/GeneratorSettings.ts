import type { GENERATOR_FIELDS } from './GENERATOR_FIELDS'

type Fields = typeof GENERATOR_FIELDS

/** The generator's settings: one value for each of GENERATOR_FIELDS. */
export type GeneratorSettings = {
  readonly [K in keyof Fields]: Fields[K] extends { readonly kind: 'number' }
    ? number
    : Fields[K] extends { readonly kind: 'toggle' }
      ? boolean
      : Fields[K] extends { readonly options: readonly { readonly value: infer V }[] }
        ? V
        : never
}

export type GeneratorKey = keyof GeneratorSettings
