import {
  AdditiveBlending,
  DoubleSide,
  type InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three'

import { TIME_GLSL } from '../timeGlsl'
import { NOTE_FILL_GLSL } from './NOTE_FILL_GLSL'
import type { SustainLayer } from './SustainLayer'

/** How far the glow spreads past a note's footprint, in world units. */
const SPREAD = 0.6

const VERTEX = /* glsl */ `
${TIME_GLSL}
uniform float uLift;
uniform float uSpread;
attribute vec2 aLane;    // left x, width
attribute vec3 aTicks;   // start, end, head end
attribute vec3 aColor;
attribute float aVelocity;
attribute float aDeck;

varying vec2 vWorld;     // x, z on the highway
varying vec2 vLane;      // left x, right x
varying vec3 vSpan;      // z of the near end, of the head's far end, of the note's far end
varying vec3 vColor;
varying float vTick;
varying float vStart;
varying float vEnd;
varying float vVelocity;
varying float vBand;

void main() {
  vBand = bandStrength(aDeck, aTicks.x);
  // The whole visible note, head and tail, as the sustain layer draws it with flat heads.
  float lo = max(aTicks.x, uTick);
  float hi = max(lo, min(min(aTicks.y, uTick + 1.5 * uLookAheadTicks), uClipHi));
  hi = mix(lo, hi, step(uClipLo, aTicks.x));
  float headHi = clamp(aTicks.z, lo, hi);
  float zNear = tickToZ(lo);
  float zFar = tickToZ(hi);
  float shown = step(1e-4, zNear - zFar);
  vSpan = vec3(zNear, tickToZ(headHi), zFar);
  vLane = vec2(aLane.x, aLane.x + aLane.y);
  // The sustain quad's corners (position: x -0.5..0.5 across, y 0..1 along), grown by the spread.
  float x = mix(vLane.x - uSpread, vLane.y + uSpread, position.x + 0.5);
  float z = mix(zNear + uSpread, zFar - uSpread, position.y);
  vWorld = vec2(x, z) * shown + vec2(vLane.x, zNear) * (1.0 - shown);
  vColor = aColor;
  vTick = zToTick(vWorld.y);
  vStart = aTicks.x;
  vEnd = aTicks.y;
  vVelocity = aVelocity;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld.x, uLift + 0.002, vWorld.y, 1.0);
}
`

const FRAGMENT = /* glsl */ `
${TIME_GLSL}
${NOTE_FILL_GLSL}
uniform float uSpread;
uniform float uStrength;
uniform float uTail;      // how strongly a Neon tail glows (its sustain opacity)
varying vec2 vWorld;
varying vec2 vLane;
varying vec3 vSpan;
varying vec3 vColor;
varying float vTick;
varying float vStart;
varying float vEnd;
varying float vVelocity;
varying float vBand;

bool neon(float style) {
  return isFill(style, FILL_NEON) || isFill(style, FILL_NEON_FLAT);
}

/** Distance from a rectangle on the highway: the lane across, [zFar, zNear] along. */
float outside(float zNear, float zFar) {
  vec2 c = vec2(0.5 * (vLane.x + vLane.y), 0.5 * (zNear + zFar));
  vec2 h = vec2(0.5 * (vLane.y - vLane.x), 0.5 * abs(zNear - zFar));
  return length(max(abs(vWorld - c) - h, 0.0));
}

void main() {
  // What bloom would spread: from the head its rim, a Neon head, sounding and the pulse; from
  // the tail a Neon sustain's tube.
  float head = uEdgeOn * uEdgeIntensity + (neon(uHeadFill) ? 0.9 : 0.0)
    + noteSounding(vStart, vEnd) + notePulse(vStart, vVelocity);
  float tail = neon(uSustainFill) ? 0.8 * uTail : 0.0;
  if (head + tail <= 0.0) discard;
  float sigma = uSpread * 0.5;
  float fromHead = exp(-pow(outside(vSpan.x, vSpan.y) / sigma, 2.0));
  float fromTail = vSpan.y > vSpan.z + 1e-4 ? exp(-pow(outside(vSpan.y, vSpan.z) / sigma, 2.0)) : 0.0;
  float glow = max(fromHead * head, fromTail * tail);
  float a = glow * uStrength * hazeAlpha(vTick) * (1.0 - loopDim(vTick)) * vBand;
  if (a <= 0.002) discard;
  gl_FragColor = vec4(fullBright(vColor) * a, 1.0);
}
`

/**
 * Lite's glow (milestone 11 Phase 3): instead of the bloom passes, one soft additive quad per
 * glowing note, around its head and, for a Neon sustain, along its tail. Drawn in one call per
 * lane colour from the sustain layer's own instance buffers (it follows that layer's window), so
 * 3D and flat heads alike glow. Heads drawn before it and writing depth hide its middle.
 */
export class FakeGlow {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>

  constructor(notes: SustainLayer, renderOrder: number) {
    const u = notes.mesh.material.uniforms
    this.mesh = new Mesh(
      notes.mesh.geometry,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        // The note layer's uniforms (time, style, lift) by reference, plus its own.
        uniforms: {
          ...u,
          uSpread: { value: SPREAD },
          uStrength: { value: 1 },
          uTail: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: AdditiveBlending,
        // A flat quad seen from above; its winding doesn't matter.
        side: DoubleSide,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = renderOrder
    this.mesh.visible = false
    notes.window.follow(this.mesh)
  }

  /** On at Lite; strength from the look's bloom strength, a Neon tail's from its opacity. */
  set(on: boolean, strength: number, tail: number): void {
    this.mesh.visible = on
    const u = this.mesh.material.uniforms
    if (u.uStrength) u.uStrength.value = strength
    if (u.uTail) u.uTail.value = tail
  }

  dispose(): void {
    // The geometry belongs to the note layer.
    this.mesh.material.dispose()
  }
}
