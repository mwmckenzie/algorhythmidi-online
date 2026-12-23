import type { Hand } from '../hands/Hand'
import type { YouPlay } from './YouPlay'

export function playsHand(youPlay: YouPlay, hand: Hand): boolean {
  return youPlay === 'both' || youPlay === hand
}
