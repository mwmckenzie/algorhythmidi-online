import { computed } from 'vue'

import { readStageFile } from '@/core/stages/readStageFile'
import type { Stage } from '@/core/stages/Stage'
import { applyStage, isStageModified } from '@/core/stages/stageValues'
import { toStageFile } from '@/core/stages/toStageFile'

import { useSettingsStore } from '../stores/settingsStore'
import { useToastStore } from '../stores/toastStore'

const ERRORS = {
  notStageFile: "That isn't a Algorhythmidi stage file",
  newer: 'That stage file is from a newer version of Algorhythmidi',
  empty: 'That stage file has no stages in it',
} as const

/**
 * Stage actions shared by the Stage picker and the playfield panel's drop zone (milestone 11.6,
 * brief decision 134): apply a stage with Undo, import stages (file, drop) and export them.
 */
export function useStages() {
  const settings = useSettingsStore()
  const toasts = useToastStore()

  const active = computed(
    () => settings.stages.saved.find((s) => s.id === settings.stages.active) ?? null,
  )
  const modified = computed(() =>
    active.value === null
      ? false
      : isStageModified(settings.settings, active.value, settings.deviceClass),
  )

  /** Applies a stage (camera, look-ahead, keyboard; never a look or device key), with Undo. */
  function apply(id: string): void {
    const stage = settings.stages.saved.find((s) => s.id === id)
    if (stage === undefined) return
    const before = settings.stages
    const { settings: next, previous } = applyStage(settings.settings, stage, settings.deviceClass)
    settings.replace(next)
    settings.setStages({ ...settings.stages, active: stage.id })
    toasts.showUndo(`Stage "${stage.name}" applied`, () => {
      settings.restore(previous)
      settings.setStages(before)
    })
  }

  /**
   * Adds the stages in a `.pmstage.json` text, never applying one; the toast offers Apply when
   * it was exactly one. Anything unreadable changes nothing and says why.
   */
  function importText(text: string): void {
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      toasts.show(ERRORS.notStageFile, 'error')
      return
    }
    const result = readStageFile(raw, settings.stages.saved, () => crypto.randomUUID())
    if (!result.ok) {
      toasts.show(ERRORS[result.error], 'error')
      return
    }
    settings.setStages({ ...settings.stages, saved: [...settings.stages.saved, ...result.stages] })
    const [only] = result.stages
    if (result.stages.length === 1 && only !== undefined) {
      toasts.showActions(`Imported stage "${only.name}"`, [
        { label: 'Apply', run: () => apply(only.id) },
      ])
    } else {
      toasts.show(`Imported ${result.stages.length} stages`)
    }
  }

  async function importFile(file: File): Promise<void> {
    importText(await file.text())
  }

  /** Downloads stages as one `.pmstage.json` file. */
  function exportStages(stages: readonly Stage[], fileName: string): void {
    const text = JSON.stringify(toStageFile(stages), null, 2)
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return { active, modified, apply, importText, importFile, exportStages }
}
