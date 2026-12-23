/**
 * Where the piano's loading is (milestone 14): the first pass loading (nothing plays yet), the
 * first pass playing while the rest loads (or stays, after a failure), or the
 * full piano.
 */
export type SampleStage = 'loading' | 'basic' | 'full'
