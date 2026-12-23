import type { PlayerSettings } from './PlayerSettings'
import type { QualityLevel } from './QualityLevel'

type Render = PlayerSettings['render']

/**
 * The device settings a level puts in place when it's picked (DETAIL and RESOLUTION): changing
 * one by hand afterwards shows "⟨Level⟩ · modified".
 */
export type QualityCost = Pick<
  Render,
  | 'bloomResolution'
  | 'particleBudget'
  | 'shaderDetail'
  | 'maxPixelRatio'
  | 'scaleAuto'
  | 'scale'
  | 'antialias'
>

/** What a level draws, beyond its settings: never adjustable on its own. */
export interface QualityDraw {
  /**
   * Fills: every one, the four heavy ones (Smoke, Liquid, Crystal, Bubbles) by their fallback,
   * every fill by its fallback, or Solid and Gradient only.
   */
  readonly fills: 'all' | 'heavyFallback' | 'fallback' | 'basic'
  /** Head shape: bevel segments, or a box with the bevel in the shader. */
  readonly heads: 2 | 1 | 'box'
  /** Hand and pedal cages: kept off the notes by the stencil, or plain quads behind them. */
  readonly cages: 'stencil' | 'plain'
  /** Glow: the bloom passes, soft quads per glowing head, or none. */
  readonly glow: 'bloom' | 'fake' | 'none'
  /** The frame rate "Auto" means: the display's, or 30. */
  readonly frameRate: 'display' | 30
}

/**
 * The quality levels (milestone 11 Phase 3, brief decision 136; plan
 * `docs/milestones/m11-phase3-plan.md` §2 and §11). Each level adds to the cuts of the one above
 * it; the values are pinned by the benchmark in the report.
 */
export const QUALITY_LEVELS: {
  readonly [L in QualityLevel]: { readonly cost: QualityCost; readonly draw: QualityDraw }
} = {
  ultra: {
    cost: {
      bloomResolution: 'full',
      particleBudget: 4096,
      shaderDetail: 'high',
      maxPixelRatio: 4,
      scaleAuto: true,
      scale: 1,
      antialias: 'msaa',
    },
    draw: { fills: 'all', heads: 2, cages: 'stencil', glow: 'bloom', frameRate: 'display' },
  },
  high: {
    cost: {
      bloomResolution: 'half',
      particleBudget: 2048,
      shaderDetail: 'medium',
      maxPixelRatio: 1.5,
      scaleAuto: true,
      scale: 1,
      antialias: 'msaa',
    },
    draw: { fills: 'all', heads: 2, cages: 'stencil', glow: 'bloom', frameRate: 'display' },
  },
  balanced: {
    cost: {
      bloomResolution: 'quarter',
      particleBudget: 1024,
      shaderDetail: 'low',
      maxPixelRatio: 1.25,
      scaleAuto: true,
      scale: 1,
      antialias: 'msaa',
    },
    draw: {
      fills: 'heavyFallback',
      heads: 2,
      cages: 'stencil',
      glow: 'bloom',
      frameRate: 'display',
    },
  },
  lite: {
    cost: {
      bloomResolution: 'off',
      particleBudget: 512,
      shaderDetail: 'minimal',
      maxPixelRatio: 1,
      scaleAuto: true,
      scale: 1,
      antialias: 'msaa',
    },
    draw: { fills: 'fallback', heads: 1, cages: 'stencil', glow: 'fake', frameRate: 30 },
  },
  minimal: {
    cost: {
      bloomResolution: 'off',
      particleBudget: 256,
      shaderDetail: 'minimal',
      maxPixelRatio: 1,
      scaleAuto: false,
      scale: 0.75,
      antialias: 'off',
    },
    draw: { fills: 'basic', heads: 'box', cages: 'plain', glow: 'none', frameRate: 30 },
  },
}

/** The levels, from the most to the least. */
export const QUALITY_LEVEL_ORDER: readonly QualityLevel[] = [
  'ultra',
  'high',
  'balanced',
  'lite',
  'minimal',
]
