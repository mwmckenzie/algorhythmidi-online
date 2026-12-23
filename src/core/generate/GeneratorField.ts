export interface NumberField {
  readonly kind: 'number'
  readonly label: string
  readonly hint: string
  readonly min: number
  readonly max: number
  readonly step: number
  readonly default: number
  /** Written after the value: "%", " bars". */
  readonly unit?: string
  /** What the lowest value means, in words ("off", "no limit"). */
  readonly minText?: string
  /** The thumb moves per ratio: for ranges over several orders of magnitude. */
  readonly scale?: 'log'
}

export interface ChoiceField {
  readonly kind: 'choice'
  readonly label: string
  readonly hint: string
  readonly options: readonly { readonly value: string; readonly label: string }[]
  readonly default: string
}

export interface ToggleSetting {
  readonly kind: 'toggle'
  readonly label: string
  readonly hint: string
  readonly default: boolean
}

/** One knob of the generator: what it is called, what it may be, and what it starts at. */
export type GeneratorField = NumberField | ChoiceField | ToggleSetting
