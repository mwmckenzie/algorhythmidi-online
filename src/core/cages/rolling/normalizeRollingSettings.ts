import { MIN_CAGE_SPREAD } from '../MIN_CAGE_SPREAD'
import type { RollingSettings } from './RollingSettings'

/**
 * Settings the planner can use: whole semitones, the minimum width never below 5 (rule 1: no
 * setting makes a cage narrower), comfort at least the minimum width and the stretch at least
 * the comfort, the balance within 0–1.
 */
export function normalizeRollingSettings(s: RollingSettings): RollingSettings {
  const minWidth = Math.max(MIN_CAGE_SPREAD, Math.round(s.minWidth))
  const comfortSpan = Math.max(minWidth, Math.round(s.comfortSpan))
  const maxStretch = Math.max(comfortSpan, Math.round(s.maxStretch))
  const balance = Math.min(1, Math.max(0, Number.isFinite(s.balance) ? s.balance : 0.5))
  return { comfortSpan, maxStretch, balance, minWidth }
}
