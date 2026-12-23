import type { SmplrPreset } from 'smplr'

/** What the passes need of an instrument: to be re-pointed at another preset, in place. */
export interface PianoInstrument<B> {
  repoint(preset: SmplrPreset, buffers: ReadonlyMap<string, B>): Promise<void>
}
