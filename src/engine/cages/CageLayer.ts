import {
  BufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  KeepStencilOp,
  Mesh,
  NotEqualStencilFunc,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three'

import { GlowTwin } from '../GlowTwin'
import { InstanceWindow } from '../notes/InstanceWindow'
import { type CageQuad, cageQuads } from '../model/cageQuads'
import type { CageRegion } from '../model/CageRegion'
import { CAGE_PACKING } from '../model/CAGE_PACKING'
import { packCageQuads } from '../model/packCageQuads'
import type { PackedCages } from '../model/PackedCages'
import { FILL_ID } from '../notes/noteStyle'
import { NOTE_FILL_GLSL } from '../notes/NOTE_FILL_GLSL'
import { NOTE_STENCIL } from '../notes/NoteMask'
import type { NoteStyleUniforms } from '../notes/NoteStyleUniforms'
import { EMISSIVE_FILLS } from '../notes/noteStyle'
import { writeStripes } from '../notes/writeStripes'
import { srgb } from '../srgb'
import { TIME_GLSL } from '../timeGlsl'
import type { TimeUniforms } from '../TimeUniforms'
import type { CageStyle } from './CageStyle'

/** Beyond any x on the highway: an end's gap from -BIG to BIG is all of it. */
const BIG = 1e4
/** A gap reaching past this either way covers the whole end. */
const OPEN = (BIG / 2).toFixed(1)

const VERTEX = /* glsl */ `
${TIME_GLSL}
uniform float uY;
uniform float uBorderOn;
uniform float uBorderWidth;
attribute vec4 aRect;    // x0, x1 at the start; start tick, end tick
attribute vec2 aRectEnd; // x0, x1 at the end (sloped sides: rolling outlines, ribbons)
attribute vec4 aInner;   // the comfortable position's x0, x1 at the start, then at the end
attribute vec4 aEdges;   // per end, the x range with no border: start lo, hi; end lo, hi
attribute vec4 aInset;   // borders inset onto the cage's side: left, right, start, end (0/1)
attribute vec2 aSpan;    // the region's start and end ticks (pieces of one region share it)
attribute vec3 aKind;    // carried (0/1), deck, kind (0 cage, 1 move ribbon, 2 shared keys)
varying float vX;
varying float vWidth;
varying float vCosL;
varying float vCosR;
varying float vInLo;
varying float vInHi;
varying float vKind;
varying float vTick;
varying float vStart;
varying float vEnd;
varying float vStartEdge;
varying float vEndEdge;
varying float vCarried;
varying float vDeck;
varying float vXWorld;
varying float vFromStart;
varying float vToEnd;
varying vec4 vEdges;
varying vec4 vInset;
void main() {
  // The border is centred on the outline (milestone 11 Phase 1d fix): the quad reaches half its
  // width beyond every closed edge, so the outer half has somewhere to draw.
  float pad = 0.5 * uBorderWidth * uBorderOn;
  float padTicks = pad / max(uUnitsPerTick, 1e-6);
  // An end has a border unless its gap covers all of it (BIG either way: none).
  float startOn = 1.0 - step(aEdges.x, -${OPEN}) * step(${OPEN}, aEdges.y);
  float endOn = 1.0 - step(aEdges.z, -${OPEN}) * step(${OPEN}, aEdges.w);
  float lo = max(max(aRect.z - padTicks * startOn, uTick), uClipLo);
  float hi = max(lo, min(min(aRect.w + padTicks * endOn, uTick + 1.5 * uLookAheadTicks), uClipHi));
  float tick = mix(lo, hi, position.y);
  // The sides at this tick, linear along the piece (beyond its ends too, for the border's pad),
  // and how much a slope narrows the horizontal distance to them, so borders keep their width.
  float f = (tick - aRect.z) / max(aRect.w - aRect.z, 1e-6);
  float zLength = max((aRect.w - aRect.z) * uUnitsPerTick, 1e-6);
  float slopeL = (aRectEnd.x - aRect.x) / zLength;
  float slopeR = (aRectEnd.y - aRect.y) / zLength;
  // Floored: a near-flat side (a step drawn as a slope a tick long) would otherwise pad the
  // quad across the whole highway (review round 6, point 3b; the planner draws those as steps).
  vCosL = max(inversesqrt(1.0 + slopeL * slopeL), 0.05);
  vCosR = max(inversesqrt(1.0 + slopeR * slopeR), 0.05);
  float left = mix(aRect.x, aRectEnd.x, f);
  float right = mix(aRect.y, aRectEnd.y, f);
  float x = mix(left - pad / vCosL, right + pad / vCosR, position.x);
  vX = x - left;
  vWidth = right - left;
  vInLo = x - mix(aInner.x, aInner.z, f);
  vInHi = mix(aInner.y, aInner.w, f) - x;
  vKind = aKind.z;
  vTick = tick;
  vStart = aSpan.x;
  vEnd = aSpan.y;
  vCarried = aKind.x;
  vDeck = aKind.y;
  // No border where the cage is cut at the now line or joins the next region.
  vStartEdge = startOn * step(uTick, aRect.z);
  vEndEdge = endOn;
  vXWorld = x;
  vFromStart = (tick - aRect.z) * uUnitsPerTick;
  vToEnd = (aRect.w - tick) * uUnitsPerTick;
  vEdges = aEdges;
  vInset = aInset;
  gl_Position = projectionMatrix * viewMatrix * vec4(x, uY, tickToZ(tick), 1.0);
}
`

const FRAGMENT = /* glsl */ `
${TIME_GLSL}
${NOTE_FILL_GLSL}
uniform float uCageFill;
uniform vec3 uFillColor;
uniform float uFillOpacity;
uniform float uBorderOn;
uniform vec3 uBorderColor;
uniform float uBorderWidth;
uniform float uBorderGlow;
uniform float uRadius;
uniform vec4 uStripeA;
uniform vec4 uStripeB;
uniform vec2 uStripeOpacity;
uniform vec4 uStripeShape;
uniform float uCarried;
uniform float uReached;
uniform float uMoveOpacity;
uniform float uShowMoves;
uniform float uShowOverlaps;
uniform float uAppear;
varying float vX;
varying float vWidth;
varying float vCosL;
varying float vCosR;
varying float vInLo;
varying float vInHi;
varying float vKind;
varying float vTick;
varying float vStart;
varying float vEnd;
varying float vStartEdge;
varying float vEndEdge;
varying float vCarried;
varying float vDeck;
varying float vXWorld;
varying float vFromStart;
varying float vToEnd;
varying vec4 vEdges;
varying vec4 vInset;
void main() {
  bool ribbon = vKind > 0.5 && vKind < 1.5;
  bool shared = vKind > 1.5;
  if ((ribbon && uShowMoves < 0.5) || (shared && uShowOverlaps < 0.5)) discard;
  // Rest bars at the "Carried bars" strength; the ending song fades through a playlist crossfade.
  float strength = mix(1.0, uCarried, vCarried) * bandStrength(vDeck, vTick);
  // uAppear: Rolling's cages fade in when their plan arrives (milestone 15).
  float haze = hazeAlpha(vTick) * (1.0 - loopDim(vTick)) * strength * uAppear;
  float along = (vTick - vStart) * uUnitsPerTick;
  float len = (vEnd - vStart) * uUnitsPerTick;
  float halfWidth = 0.5 * uBorderWidth * uBorderOn;
  // Signed distance inside the cage's outline (world units; negative outside), rounded at the
  // corners. An end's border runs only outside its gap (a step, a join: milestone 11.5), a
  // half width into it so it meets the side it turns into.
  // Where the hands' cages touch (milestone 11.5, review round 6), a side's or a step's border
  // is inset onto the cage's own side: measured half a border width further in.
  float dx = min(vX * vCosL - vInset.x * halfWidth, (vWidth - vX) * vCosR - vInset.y * halfWidth);
  float startHere = vStartEdge * max(step(vXWorld, vEdges.x + halfWidth), step(vEdges.y - halfWidth, vXWorld));
  float endHere = vEndEdge * max(step(vXWorld, vEdges.z + halfWidth), step(vEdges.w - halfWidth, vXWorld));
  float dz = min(
    mix(1e3, vFromStart - vInset.z * halfWidth, startHere),
    mix(1e3, vToEnd - vInset.w * halfWidth, endHere)
  );
  float inside = min(dx, dz);
  if (uRadius > 0.0 && dx < uRadius && dz < uRadius) {
    inside = uRadius - length(vec2(uRadius - dx, uRadius - dz));
  }
  // The fill stops at every end with a border anywhere on it (the quad reaches past it).
  float cut = min(mix(1e3, vFromStart, vStartEdge), mix(1e3, vToEnd, vEndEdge));
  float pixel = max(fwidth(inside), 1e-5);
  // The border is centred on the outline: half outside, half inside, so notes over the cage
  // can't hide it. The shape ends at its outer edge; the fill at the outline.
  float shape = smoothstep(-halfWidth - pixel, -halfWidth + pixel, inside);
  float within = smoothstep(-pixel, pixel, min(inside, cut));
  float border = 0.0;
  if (uBorderOn > 0.5) {
    border = 1.0 - smoothstep(halfWidth - pixel, halfWidth + pixel, abs(inside));
  }
  float u = vX / max(vWidth, 1e-4) * 2.0 - 1.0;
  Stripes st = Stripes(uStripeA, uStripeB, uStripeOpacity, uStripeShape);
  Fill f = noteFill(uCageFill, uFillColor, u, 0.5 * vWidth, along, len, 0.0, max(inside, 0.0), st);
  // A rolling outline (milestone 11.5): its comfortable position at the full fill, the reached
  // rest lighter, through a soft edge (no line of its own); ribbons at the move opacity, with a
  // dashed border.
  float comfort = smoothstep(-0.6, 0.6, min(vInLo, vInHi));
  float share = ribbon ? uMoveOpacity : mix(uReached, 1.0, comfort);
  if (ribbon) border *= uMoveOpacity * step(0.45, fract(along / 0.5));
  float fillAlpha = mix(uFillOpacity * share, 1.0, f.keep) * f.alpha * within;
  if (shared) {
    // Keys both hands share: a neutral hatch over both cages, never a glow.
#ifdef GLOW_PASS
    discard;
#else
    float hatch = step(0.55, fract((vX + along) / 0.35));
    float a = 0.45 * hatch * within * haze;
    if (a <= 0.002) discard;
    gl_FragColor = vec4(vec3(0.78, 0.81, 0.86), a);
    return;
#endif
  }
#ifdef GLOW_PASS
  float glow = (border * uBorderGlow + f.emission * fillAlpha) * shape * haze;
  if (glow <= 0.002) discard;
  gl_FragColor = vec4(mix(glowColor(f), uBorderColor, border) * glow, 1.0);
#else
  vec3 color = mix(f.color, uBorderColor, border);
  float alpha = max(fillAlpha, border) * shape;
  alpha *= haze;
  if (alpha <= 0.002) discard;
  gl_FragColor = vec4(color, alpha);
#endif
}
`

/**
 * Regions on the highway with a border and a fill (brief decision 115), drawn just above the
 * surface and under the lines and notes: the pedal cage now, milestone 10's hand cages later
 * (one layer per hand, regions replaced per song or setting with setRegions).
 */
export class CageLayer {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  readonly twin: GlowTwin<InstancedBufferGeometry>
  /** Culling (milestone 11, extended to cages in 11.5): only the regions in view are drawn. */
  readonly window: InstanceWindow

  constructor(
    regions: readonly CageRegion[],
    time: TimeUniforms,
    style: NoteStyleUniforms,
    options: { readonly y: number; readonly renderOrder: number },
  ) {
    const packed = packCageQuads(cageQuads(regions))
    this.mesh = new Mesh(
      geometry(packed),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          ...time,
          ...style,
          uY: { value: options.y },
          uCageFill: { value: 0 },
          uFillColor: { value: srgb('#4A5468') },
          uFillOpacity: { value: 0.22 },
          uBorderOn: { value: 0 },
          uBorderColor: { value: srgb('#FFFFFF') },
          uBorderWidth: { value: 0.06 },
          uBorderGlow: { value: 0 },
          uRadius: { value: 0 },
          uStripeA: { value: new Vector4(1, 1, 1, 2) },
          uStripeB: { value: new Vector4(0, 0, 0, 2) },
          uStripeOpacity: { value: new Vector2(1, 1) },
          uStripeShape: { value: new Vector4(1, 0.5, Math.PI / 4, 0) },
          uCarried: { value: 0.5 },
          uReached: { value: 0.5 },
          uMoveOpacity: { value: 0.5 },
          uShowMoves: { value: 1 },
          uShowOverlaps: { value: 1 },
          uAppear: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        // Never under a note (NoteMask): notes show the highway through them, not the cage.
        stencilWrite: true,
        stencilWriteMask: 0,
        stencilRef: NOTE_STENCIL,
        stencilFunc: NotEqualStencilFunc,
        stencilFail: KeepStencilOp,
        stencilZFail: KeepStencilOp,
        stencilZPass: KeepStencilOp,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = options.renderOrder
    this.twin = new GlowTwin(this.mesh, 'emitter')
    this.window = new InstanceWindow(
      this.mesh.geometry,
      spansOf(packed),
      false,
      [this.mesh, this.twin.mesh],
      'static',
    )
  }

  /** All the layer's regions, in view or not. */
  get count(): number {
    return this.window.song.instanceCount
  }

  /** Replaces the regions (cheap: one instance buffer). */
  setRegions(regions: readonly CageRegion[]): void {
    this.setQuads(cageQuads(regions))
  }

  /**
   * Replaces the instances with ready quads (rolling cages, milestone 11.5): the culling window
   * takes them, and the engine presizes its buffers again.
   */
  setQuads(quads: readonly CageQuad[]): void {
    this.setPacked(packCageQuads(quads))
  }

  /**
   * Replaces the instances with packed ones (milestone 15: Rolling's arrive packed from the
   * cages worker): wrapped in a geometry as they are, nothing built here.
   */
  setPacked(packed: PackedCages): void {
    this.window.reset(geometry(packed), spansOf(packed))
  }

  /** Rolling cages' move ribbons and shared keys (milestone 11.5): uniforms, never a rebuild. */
  setRolling(options: {
    readonly showMoves: boolean
    readonly moveOpacity: number
    readonly showOverlaps: boolean
  }): void {
    const u = this.mesh.material.uniforms
    if (u.uShowMoves) u.uShowMoves.value = options.showMoves ? 1 : 0
    if (u.uMoveOpacity) u.uMoveOpacity.value = options.moveOpacity
    if (u.uShowOverlaps) u.uShowOverlaps.value = options.showOverlaps ? 1 : 0
  }

  /**
   * Kept off the notes by the stencil (NoteMask), or, at Minimal (milestone 11 Phase 3), plain
   * quads behind the notes: no stencil test, so translucent notes may take the cage's tint.
   */
  setStencil(on: boolean): void {
    this.mesh.material.stencilWrite = on
  }

  /** How far in its fade-in the layer is, 0–1 (milestone 15: Rolling's cages arriving). */
  get appear(): number {
    const value: unknown = this.mesh.material.uniforms.uAppear?.value
    return typeof value === 'number' ? value : 1
  }

  setAppear(amount: number): void {
    const u = this.mesh.material.uniforms.uAppear
    if (u) u.value = amount
  }

  /** Strength of carried (rest) bars, 0–1: a uniform, so the setting never rebuilds. */
  setCarried(strength: number): void {
    const u = this.mesh.material.uniforms.uCarried
    if (u) u.value = strength
  }

  setStyle(style: CageStyle): void {
    const u = this.mesh.material.uniforms
    const set = (name: string, value: unknown) => {
      const uniform = u[name]
      if (uniform) uniform.value = value
    }
    set('uCageFill', FILL_ID[style.fill])
    set('uFillColor', srgb(style.fillColor))
    set('uFillOpacity', style.fillOpacity)
    set('uBorderOn', style.border ? 1 : 0)
    set('uBorderColor', srgb(style.borderColor))
    set('uBorderWidth', style.borderWidth)
    set('uBorderGlow', style.borderGlow)
    set('uRadius', style.cornerRadius)
    writeStripes(u, 'uStripe', style.stripes)
    this.twin.enabled = (style.border && style.borderGlow > 0) || EMISSIVE_FILLS.has(style.fill)
  }

  dispose(): void {
    this.window.dispose()
    this.mesh.material.dispose()
    this.twin.dispose()
  }
}

/** A packed layer's instance buffer as a geometry: the array is wrapped, never copied. */
function geometry(packed: PackedCages): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3),
  )
  g.setIndex([0, 1, 2, 0, 2, 3])
  // One array, so a window of them is one block to copy (milestone 11 culling).
  const buffer = new InstancedInterleavedBuffer(packed.data, CAGE_PACKING.stride)
  for (const { name, size, offset } of CAGE_PACKING.attributes) {
    g.setAttribute(name, new InterleavedBufferAttribute(buffer, size, offset))
  }
  g.instanceCount = packed.count
  return g
}

/** Where culling finds a packed layer's instances. */
const spansOf = (packed: PackedCages) => ({
  ticks: packed.ticks,
  stride: CAGE_PACKING.tickStride,
})
