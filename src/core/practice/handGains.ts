import type { YouPlay } from '../play/YouPlay'
import { playsHand } from '../play/playsHand'
import type { HandMix } from './HandMix'

/**
 * Effective gain per hand: volume × mute/solo. If any hand is soloed, only soloed hands sound. The
 * hands the player plays themselves (You play, milestone 17) are silent whatever their own mute and
 * solo say, which stay as they are.
 */
export function handGains(
  mix: HandMix,
  youPlay: YouPlay = 'none',
): { readonly right: number; readonly left: number } {
  const anySolo = mix.right.audio === 'solo' || mix.left.audio === 'solo'
  const gain = (hand: HandMix['right']): number => {
    if (hand.audio === 'muted') return 0
    if (anySolo && hand.audio !== 'solo') return 0
    return Math.min(1, Math.max(0, hand.volume))
  }
  return {
    right: playsHand(youPlay, 'right') ? 0 : gain(mix.right),
    left: playsHand(youPlay, 'left') ? 0 : gain(mix.left),
  }
}
