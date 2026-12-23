import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three'

import type { KeyBody } from './model/KeyBody'
import { KEYBOARD } from './model/KEYBOARD'
import { PLAYFIELD_ORDER } from './PLAYFIELD_ORDER'
import { srgb } from './srgb'

/**
 * World units (a white key is 1 wide): how far the glow reaches past the key top, at most half a
 * key so it stays off the neighbours; the lit line and the dark line inside it.
 */
const HALO = 0.5
/** The glow's width while a key is held, and how much wider a press makes it. */
const GLOW = 0.1575
const ATTACK_WIDER = 0.5
/** A press: the glow flares and the line brightens, for this long. */
const ATTACK_SEC = 0.15
/** A released key the pedal still holds: a thinner, fainter line, without glow. */
const SUSTAINED = { strength: 0.75, line: 0.6, dark: 0.6 } as const
const LINE = { white: 0.12, black: 0.1 } as const
const KEYLINE = 0.07
/** A right note (optional, off by default): how much wider the line gets, and for how long. */
const RIGHT_WIDER = 0.9
const RIGHT_SEC = 0.25
/** The fades fall faster at first: half of it is gone by 100 ms, as in the approved frames. */
const FADE = 1.36
/** A wrong key (optional, off by default): grey, as red is what a C looks like coming up. */
const WRONG = { color: '#4A5160', white: 0.32, black: 0.5 } as const
/** Over the key top, clear of its labels and light cones. */
const LIFT = 0.006
const KEY_COUNT = KEYBOARD.highest - KEYBOARD.lowest + 1

const VERTEX = /* glsl */ `
attribute float aLevel; // 1 held, less under the pedal alone, 0 none
attribute float aAttack; // a press, 1 fading to 0
attribute vec2 aFeedback; // right, 1 fading to 0; wrong, 0 or 1
varying float vLevel;
varying float vAttack;
varying vec2 vFeedback;
varying vec2 vLocal;
void main() {
  vFeedback = aFeedback;
  vLevel = aLevel;
  vAttack = aAttack;
  vLocal = position.xz;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`

const FRAGMENT = /* glsl */ `
uniform vec2 uHalf; // the key top's half width and half length
uniform vec3 uColor;
uniform float uLine;
uniform vec4 uWrong; // the tint of a wrong key, its strength
varying float vLevel;
varying float vAttack;
varying vec2 vFeedback;
varying vec2 vLocal;
void main() {
  if (vLevel <= 0.0) discard;
  bool held = vLevel > 0.99;
  // Distance to the key top's edge, negative inside.
  vec2 q = abs(vLocal) - uHalf;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float aa = fwidth(d);
  // A right note: the line widens inwards, the dark line before it.
  float wide = uLine * (held ? 1.0 : ${SUSTAINED.line.toFixed(2)}) * (1.0 + ${RIGHT_WIDER.toFixed(2)} * vFeedback.x);
  float inner = -wide - ${KEYLINE.toFixed(3)};
  float line = smoothstep(-wide - aa, -wide + aa, d) * (1.0 - smoothstep(-aa, aa, d));
  // The dark line sets the colour off from a key lit in nearly the same one.
  float dark = smoothstep(inner - aa, inner + aa, d) * (1.0 - smoothstep(-wide - aa, -wide + aa, d)) * 0.75;
  line *= vLevel;
  dark *= held ? 1.0 : vLevel * ${SUSTAINED.dark.toFixed(2)};
  // The glow outside the key, gone before half a key's width; a press flares it.
  float glow = ${GLOW.toFixed(4)} * (1.0 + ${ATTACK_WIDER.toFixed(2)} * vAttack);
  // It starts under the line's own soft edge: from the edge itself, a seam showed between them.
  float beyond = max(d, 0.0);
  float halo = held && d > -2.0 * aa
    ? exp(-pow(beyond / glow, 2.0)) * mix(0.55, 1.0, vAttack) * (1.0 - smoothstep(0.35, ${HALO.toFixed(2)}, beyond))
    : 0.0;
  float a = max(line, max(dark, halo));
  vec3 color = mix(uColor, vec3(0.02, 0.03, 0.06), dark / max(line + dark + halo, 1e-3));
  // A wrong key: a tint on the key top, under the border.
  float tint = vFeedback.y * uWrong.a * (1.0 - smoothstep(-aa, aa, d));
  color = mix(uWrong.rgb, color, a / max(a + tint * (1.0 - a), 1e-3));
  a += tint * (1.0 - a);
  // A right note's white core, in the middle of the widened line.
  float core = 1.0 - smoothstep(wide * 0.16, wide * 0.36, abs(d + wide * 0.5));
  color = mix(color, vec3(1.0), vFeedback.x * core);
  color = mix(color, vec3(1.0), 0.45 * vAttack * line);
  if (a <= 0.004) discard;
  gl_FragColor = vec4(color, a);
}
`

const DEPTH_VERTEX = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`

/** Takes `by` off every level, and drops those that are done. */
function fade(levels: Map<number, number>, by: number): void {
  for (const [index, level] of levels) {
    if (level > by) levels.set(index, level - by)
    else levels.delete(index)
  }
}

/**
 * The lit border of each key pressed on the player's MIDI keyboard (milestone 17, brief decision
 * 132). It's drawn in the overlay pass, over the finished frame, so bloom can't wash it out on a
 * key the song has lit. That pass starts with no depth, so the keys are drawn into the depth alone
 * first: black keys then stay in front of a white key's border. Borders share the keys' instance
 * matrices, so they go down with the key. A press flares the glow, the border is steady while the
 * key is held, and fainter while only the pedal holds it. Nothing is drawn while no key is either.
 */
export class InputBorders {
  readonly group = new Group()
  private readonly color = { value: new Color() }
  private readonly pressed = new Set<number>()
  /** Released keys the player's pedal still holds. */
  private readonly sustained = new Set<number>()
  private pedalDown = false
  /** Presses still flaring: 1 fading to 0. */
  private readonly attack = new Map<number, number>()
  /** Right notes still brightening their border: 1 fading to 0. */
  private readonly right = new Map<number, number>()
  private readonly wrong = new Set<number>()
  /** Every mark so far, for tests. */
  readonly marks = { right: 0, wrong: 0 }
  private readonly depth = new ShaderMaterial({
    vertexShader: DEPTH_VERTEX,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
    colorWrite: false,
  })
  private sets: {
    readonly keys: readonly number[]
    readonly borders: InstancedMesh<BufferGeometry, ShaderMaterial>
  }[] = []

  constructor() {
    this.group.visible = false
  }

  get any(): boolean {
    return this.pressed.size > 0 || this.sustained.size > 0
  }

  /** The player's finger is on it: the pedal alone doesn't keep a key down. */
  has(index: number): boolean {
    return this.pressed.has(index)
  }

  setColor(hex: string): void {
    this.color.value.copy(srgb(hex))
  }

  /** `index` in the 88 keys; false if nothing changed or there's no such key. */
  set(index: number, down: boolean): boolean {
    if (index < 0 || index >= KEY_COUNT || this.pressed.has(index) === down) return false
    if (down) {
      this.pressed.add(index)
      this.sustained.delete(index)
      this.attack.set(index, 1)
    } else {
      this.pressed.delete(index)
      this.attack.delete(index)
      if (this.pedalDown) this.sustained.add(index)
      this.right.delete(index)
      this.wrong.delete(index)
    }
    this.write()
    return true
  }

  /** The player's sustain pedal; false if no border changed. */
  setPedal(down: boolean): boolean {
    this.pedalDown = down
    if (down || this.sustained.size === 0) return false
    this.sustained.clear()
    this.write()
    return true
  }

  /** What each key shows, for tests: held, or only the pedal holds it. */
  get shown(): { readonly held: readonly number[]; readonly sustained: readonly number[] } {
    return { held: [...this.pressed], sustained: [...this.sustained] }
  }

  /**
   * What a press was to the song, for the two optional effects. It may come just before the key
   * itself; letting the key go ends either.
   */
  mark(index: number, verdict: 'right' | 'wrong'): void {
    this.marks[verdict]++
    if (verdict === 'right') this.right.set(index, 1)
    else this.wrong.add(index)
    this.write()
  }

  /** Time passes for the presses' flare and the right notes' brightening; true while one fades. */
  update(dt: number): boolean {
    if (this.right.size === 0 && this.attack.size === 0) return false
    fade(this.right, dt / RIGHT_SEC)
    fade(this.attack, dt / ATTACK_SEC)
    this.write()
    return true
  }

  /** One set of keys (the white or the black ones), over the meshes that draw them. */
  add(mesh: InstancedMesh, body: KeyBody, keys: readonly number[]): void {
    const depth = new InstancedMesh(mesh.geometry, this.depth, keys.length)
    depth.instanceMatrix = mesh.instanceMatrix
    depth.frustumCulled = false
    depth.renderOrder = PLAYFIELD_ORDER.inputKeyDepth

    const geometry = new PlaneGeometry(body.width + 2 * HALO, body.length + 2 * HALO)
    geometry.rotateX(-Math.PI / 2)
    geometry.translate(0, body.thickness / 2 + LIFT, 0)
    geometry.setAttribute('aLevel', new InstancedBufferAttribute(new Float32Array(keys.length), 1))
    geometry.setAttribute('aAttack', new InstancedBufferAttribute(new Float32Array(keys.length), 1))
    geometry.setAttribute(
      'aFeedback',
      new InstancedBufferAttribute(new Float32Array(keys.length * 2), 2),
    )
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uHalf: { value: [body.width / 2, body.length / 2] },
        uColor: this.color,
        uLine: { value: body.isBlack ? LINE.black : LINE.white },
        uWrong: {
          value: [...srgb(WRONG.color).toArray(), body.isBlack ? WRONG.black : WRONG.white],
        },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
    const borders = new InstancedMesh<BufferGeometry, ShaderMaterial>(
      geometry,
      material,
      keys.length,
    )
    borders.instanceMatrix = mesh.instanceMatrix
    borders.frustumCulled = false
    borders.renderOrder = PLAYFIELD_ORDER.inputBorders
    this.sets.push({ keys, borders })
    this.group.add(depth, borders)
    this.write()
  }

  /** The keys' meshes are going (a rebuild): their geometry is theirs to dispose. */
  clear(): void {
    this.group.clear()
    for (const { borders } of this.sets) {
      borders.geometry.dispose()
      borders.material.dispose()
    }
    this.sets = []
  }

  dispose(): void {
    this.clear()
    this.depth.dispose()
  }

  private write(): void {
    this.group.visible = this.any
    for (const { keys, borders } of this.sets) {
      const level = borders.geometry.getAttribute('aLevel') as BufferAttribute
      const under = (key: number) => (this.sustained.has(key) ? SUSTAINED.strength : 0)
      keys.forEach((key, i) => level.setX(i, this.pressed.has(key) ? 1 : under(key)))
      level.needsUpdate = true
      const attack = borders.geometry.getAttribute('aAttack') as BufferAttribute
      keys.forEach((key, i) => attack.setX(i, (this.attack.get(key) ?? 0) ** FADE))
      attack.needsUpdate = true
      const feedback = borders.geometry.getAttribute('aFeedback') as BufferAttribute
      keys.forEach((key, i) =>
        feedback.setXY(i, (this.right.get(key) ?? 0) ** FADE, this.wrong.has(key) ? 1 : 0),
      )
      feedback.needsUpdate = true
    }
  }
}
