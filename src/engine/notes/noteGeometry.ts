import { BufferAttribute, InstancedBufferGeometry, type InterleavedBufferAttribute } from 'three'

import type { NoteInstance } from '../model/NoteInstance'
import type { LetGo } from './LetGo'
import { NoteColors } from '../NoteColors'
import { packInstances } from './packInstances'

/**
 * A note's let-go tick when its hand never lets go of it: past any song (float precision is
 * plenty for a comparison).
 */
export const NEVER_LET_GO = 1e9

/** For geometry whose colour nothing reads (the contact shadow). */
const DEFAULT_COLORS = new NoteColors()

/** Unit strip: x across the lane (−0.5..0.5), y along time (0 = start, 1 = end). */
const STRIP = {
  position: new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]),
  index: [0, 1, 2, 0, 2, 3],
}

/**
 * Instanced geometry for notes: per-instance lane (left x, width), ticks (start, end, head end)
 * pitch colour and velocity. With no `shape`, each instance is a unit strip; a shape supplies its own
 * per-vertex attributes (e.g. a bevel template for 3D heads).
 */
export function noteGeometry(
  notes: readonly NoteInstance[],
  shape?: Readonly<Record<string, BufferAttribute>>,
  colors: NoteColors = DEFAULT_COLORS,
): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry()
  if (shape === undefined) {
    geometry.setAttribute('position', new BufferAttribute(STRIP.position.slice(), 3))
    geometry.setIndex(STRIP.index)
  } else {
    for (const [name, attribute] of Object.entries(shape)) geometry.setAttribute(name, attribute)
  }
  const lane = new Float32Array(notes.length * 2)
  const ticks = new Float32Array(notes.length * 3)
  const velocity = new Float32Array(notes.length)
  const deck = new Float32Array(notes.length)
  const letGo = new Float32Array(notes.length).fill(NEVER_LET_GO)
  notes.forEach((n, i) => {
    lane.set([n.x, n.width], i * 2)
    ticks.set([n.startTick, n.endTick, n.headEndTick], i * 3)
    velocity[i] = n.velocity
    deck[i] = n.deck
  })
  packInstances(geometry, notes.length, {
    aLane: [lane, 2],
    aTicks: [ticks, 3],
    aColor: [colorData(notes, colors), 3],
    aVelocity: [velocity, 1],
    aDeck: [deck, 1],
    aLetGo: [letGo, 1],
  })
  geometry.instanceCount = notes.length
  return geometry
}

/** Each note's colour (r, g, b) from the palette. */
function colorData(notes: readonly NoteInstance[], colors: NoteColors): Float32Array {
  const data = new Float32Array(notes.length * 3)
  notes.forEach((n, i) => {
    const c = colors.at(n.colorIndex)
    data.set([c.r, c.g, c.b], i * 3)
  })
  return data
}

/**
 * Where each note's hand lets go of it and the pedal holds the rest (milestone 11.5, round 2's
 * decision 8, rolling cages' pedal holds by note id): the tail drawn from then on is the pedal's.
 * Notes it says nothing of are held to their end. Same order as built. Whether any changed:
 * only then touch(), since a touch uploads the song's whole buffer again and refills every
 * window, and every Rolling plan that arrives sets it twice (review round 8).
 */
export function setLetGo(
  geometry: InstancedBufferGeometry,
  notes: readonly NoteInstance[],
  letGo: LetGo,
): boolean {
  const attribute = geometry.getAttribute('aLetGo') as InterleavedBufferAttribute
  let changed = false
  notes.forEach((n, i) => {
    const value = Math.fround(letGo(n) ?? NEVER_LET_GO)
    if (attribute.getX(i) === value) return
    attribute.setX(i, value)
    changed = true
  })
  return changed
}

/** Rewrites the notes' colours after a palette change (same order as built; then touch()). */
export function recolorNotes(
  geometry: InstancedBufferGeometry,
  notes: readonly NoteInstance[],
  colors: NoteColors,
): void {
  const attribute = geometry.getAttribute('aColor') as InterleavedBufferAttribute
  notes.forEach((n, i) => {
    const c = colors.at(n.colorIndex)
    attribute.setXYZ(i, c.r, c.g, c.b)
  })
}
