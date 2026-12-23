import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'

import type { AutoStatus } from '@/core/quality/AutoStatus'
import { autoRender } from '@/core/quality/autoRender'
import { budgetMs } from '@/core/quality/budgetMs'
import {
  type GovernorChange,
  type GovernorEvent,
  initialGovernor,
  stepGovernor,
} from '@/core/quality/governor'
import type { ProbeRecord } from '@/core/quality/ProbeRecord'
import { probeStart } from '@/core/quality/probeStart'
import { readProbeRecord } from '@/core/quality/readProbeRecord'
import type { PlayerSettings } from '@/core/settings/PlayerSettings'
import { QUALITY_LEVELS, type QualityCost } from '@/core/settings/QUALITY_LEVELS'
import type { QualityLevel } from '@/core/settings/QualityLevel'

import { useSettingsStore } from './settingsStore'

/** The probe's result on this device: local storage, never in a backup (milestone 11 Phase 3b). */
const PROBE_KEY = 'algorhythmidi.qualityProbe'

function readStored(gpu: string): ProbeRecord | null {
  try {
    return readProbeRecord(JSON.parse(localStorage.getItem(PROBE_KEY) ?? 'null'), gpu)
  } catch {
    return null
  }
}

/** Every detail exactly High's: the default (or a fresh choice of Auto), not yet on the probed level. */
const atHighDefaults = (render: PlayerSettings['render']) =>
  (Object.keys(QUALITY_LEVELS.high.cost) as (keyof QualityCost)[]).every(
    (key) => render[key] === QUALITY_LEVELS.high.cost[key],
  )

/**
 * Auto (milestone 11 Phase 3b): the probe's pick for this device, the level drawn now, and the
 * governor that steps between them. The stored settings hold the probed level's details; what
 * the engine draws is `engineSettings()`.
 */
export const useQualityStore = defineStore('quality', () => {
  const settingsStore = useSettingsStore()
  /** The renderer string, once an engine has drawn (null: not known yet, or hidden). */
  const gpu = ref<string | null>(null)
  const record = shallowRef<ProbeRecord | null>(null)
  const start = computed(() => probeStart(gpu.value))
  const probed = computed<QualityLevel>(() => record.value?.level ?? start.value.level)
  const current = ref<QualityLevel>('high')
  const checking = ref(false)
  /** "Effects reduced for smooth playback" was shown this session. */
  const noted = ref(false)
  /** The governor's changes this session, for the benchmark and tests. */
  const changes = shallowRef<readonly (GovernorChange & { readonly at: number })[]>([])
  /** "Run the check again": each request asks for a probe at the next stopped, idle second. */
  const probeRequests = ref(0)
  let governor = initialGovernor('high')

  const auto = computed(() => settingsStore.settings.render.quality === 'auto')
  /** The probe has something to do here: Auto, a GPU worth probing, no result for it yet. */
  const needsProbe = computed(
    () =>
      auto.value && gpu.value !== null && record.value === null && start.value.levels.length > 0,
  )
  const status = computed<AutoStatus>(() => ({
    probed: probed.value,
    current: current.value,
    checking: checking.value,
  }))

  function resetGovernor(): void {
    governor = initialGovernor(probed.value)
    current.value = probed.value
  }

  /** The engine has drawn: its GPU decides where Auto starts and which stored result counts. */
  function setGpu(renderer: string | null): void {
    if (gpu.value === renderer && gpu.value !== null) return
    gpu.value = renderer ?? ''
    record.value = readStored(gpu.value)
    resetGovernor()
  }

  function saveRecord(next: ProbeRecord): void {
    try {
      localStorage.setItem(PROBE_KEY, JSON.stringify(next))
    } catch {
      // Private mode or full storage: this session keeps it.
    }
    record.value = next
    resetGovernor()
  }

  // The stored details follow the probed level: a fresh Auto (High's details) or a new probe
  // result moves every detail still at the old level's value to the new one's; a hand change
  // stays (Auto never touches it).
  watch(
    [probed, () => settingsStore.settings.render],
    ([level, render], [previous]) => {
      if (render.quality !== 'auto') return
      const from = atHighDefaults(render) ? 'high' : previous
      if (from === undefined || from === level) return
      const next = { ...autoRender(render, from, level), quality: 'auto' as const }
      settingsStore.replace({ ...settingsStore.settings, render: next })
    },
    { immediate: true },
  )

  /** The governor hears a frame or a playback event; returns its change, if any. */
  function feed(event: GovernorEvent): GovernorChange | null {
    const render = settingsStore.settings.render
    if (render.quality !== 'auto' || !render.autoStepDown) return null
    const result = stepGovernor(governor, event, (level) => budgetMs(level, render.frameRate))
    governor = result.state
    if (result.change === null) return null
    current.value = result.state.level
    changes.value = [...changes.value, { ...result.change, at: performance.now() }]
    return result.change
  }

  // "Changed" and reset in the Device tab read the details against the probed level.
  watch(probed, (level) => (settingsStore.autoBase = level), { immediate: true })

  // Turning Auto or its stepping off goes back to the probed level.
  watch(
    () => [auto.value, settingsStore.settings.render.autoStepDown],
    () => resetGovernor(),
  )

  /** What the engine draws: under Auto, the stored details at the level Auto is at now. */
  function engineSettings(settings: PlayerSettings): PlayerSettings {
    if (settings.render.quality !== 'auto') return settings
    return { ...settings, render: autoRender(settings.render, probed.value, current.value) }
  }

  function recheck(): void {
    probeRequests.value++
  }

  return {
    gpu,
    probeRequests,
    recheck,
    record,
    start,
    probed,
    current,
    checking,
    noted,
    changes,
    needsProbe,
    status,
    setGpu,
    saveRecord,
    resetGovernor,
    feed,
    engineSettings,
  }
})
