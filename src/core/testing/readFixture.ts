import { readFileSync } from 'node:fs'

export type FixtureName =
  'minuet-in-g.mid' | 'canon-in-d.mid' | 'invention-1.mid' | 'pedal-demo.mid' | 'meter-demo.mid'

/**
 * Canon in D is a bundled library song. The old Minuet and Invention 1 were bundled until
 * milestone 12 and stay as test files in test-fixtures/, with the synthetic ones.
 */
const FOLDERS: Record<FixtureName, string> = {
  'minuet-in-g.mid': 'test-fixtures/midi',
  'canon-in-d.mid': 'public/songs',
  'invention-1.mid': 'test-fixtures/midi',
  'pedal-demo.mid': 'test-fixtures/midi',
  'meter-demo.mid': 'test-fixtures/midi',
}

export function readFixture(name: FixtureName): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`../../../${FOLDERS[name]}/${name}`, import.meta.url)))
}
