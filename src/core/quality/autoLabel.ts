import type { AutoStatus } from './AutoStatus'

const name = (level: string) => level.charAt(0).toUpperCase() + level.slice(1)

/**
 * What the Quality select shows after "Auto · " (mockup QGQuality): "Balanced on this device";
 * after a step down "Lite for now"; while the probe runs "checking this device…".
 */
export function autoLabel(auto: AutoStatus): string {
  if (auto.checking) return 'checking this device…'
  return auto.current === auto.probed
    ? `${name(auto.current)} on this device`
    : `${name(auto.current)} for now`
}
