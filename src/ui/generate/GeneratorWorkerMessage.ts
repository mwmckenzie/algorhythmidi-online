import type { GeneratedSong } from '@/core/generate/GeneratedSong'
import type { GeneratorSettings } from '@/core/generate/GeneratorSettings'
import type { GeneratorSource } from '@/core/generate/GeneratorSource'

export interface GeneratorRequest {
  readonly source: GeneratorSource
  readonly settings: GeneratorSettings
  readonly seed: number
}

export type GeneratorReply = { readonly song: GeneratedSong } | { readonly error: string }
