import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

import type { NoteColourSetId } from '@/core/settings/NoteColourSetId'
import type { SidebarTabId } from '@/core/settings/SettingHome'

const STORAGE_KEY = 'algorhythmidi.ui'

interface UiState {
  /** The generator beside the highway; one panel at a time. */
  generateOpen: boolean
  /** The generator's open section, or none. */
  generateSection: string | null
  sidebarOpen: boolean
  /** The playfield sidebar's open tab (milestone 11.6). */
  sidebarTab: SidebarTabId
  /** The playfield sidebar's open section (one at a time), or none. */
  sidebarSection: string | null
}

const DEFAULTS: UiState = {
  generateOpen: true,
  generateSection: null,
  sidebarOpen: false,
  sidebarTab: 'look',
  sidebarSection: null,
}

/** The open section; state stored before the one-open accordion kept a list: its first. */
function readSection(section: unknown, oldList: unknown): string | null {
  if (typeof section === 'string') return section
  if (section === null) return null
  if (Array.isArray(oldList)) return oldList.find((s): s is string => typeof s === 'string') ?? null
  return DEFAULTS.sidebarSection
}

function readTab(tab: unknown): SidebarTabId {
  return tab === 'stage' || tab === 'look' || tab === 'device' ? tab : DEFAULTS.sidebarTab
}

function read(): UiState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return { ...DEFAULTS }
    const r = raw as Partial<Record<keyof UiState | 'sidebarSections', unknown>>
    return {
      generateOpen: typeof r.generateOpen === 'boolean' ? r.generateOpen : DEFAULTS.generateOpen,
      generateSection: typeof r.generateSection === 'string' ? r.generateSection : null,
      sidebarOpen: typeof r.sidebarOpen === 'boolean' ? r.sidebarOpen : DEFAULTS.sidebarOpen,
      sidebarTab: readTab(r.sidebarTab),
      sidebarSection: readSection(r.sidebarSection, r.sidebarSections),
    }
  } catch {
    return { ...DEFAULTS }
  }
}

/**
 * UI state that should survive a reload but isn't a setting (no reset):
 * which panel is open beside the highway, and which of its sections is expanded.
 */
export const useUiStateStore = defineStore('uiState', () => {
  const initial = read()
  const generateOpen = ref(initial.generateOpen)
  const generateSection = ref(initial.generateSection)
  const sidebarOpen = ref(initial.sidebarOpen && !initial.generateOpen)
  const sidebarTab = ref<SidebarTabId>(initial.sidebarTab)
  const sidebarSection = ref<string | null>(initial.sidebarSection)
  // One panel at a time.
  watch(generateOpen, (open) => {
    if (open) sidebarOpen.value = false
  })
  watch(sidebarOpen, (open) => {
    if (open) generateOpen.value = false
  })

  watch(
    [generateOpen, generateSection, sidebarOpen, sidebarTab, sidebarSection],
    () => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            generateOpen: generateOpen.value,
            generateSection: generateSection.value,
            sidebarOpen: sidebarOpen.value,
            sidebarTab: sidebarTab.value,
            sidebarSection: sidebarSection.value,
          }),
        )
      } catch {
        // Storage blocked: the state still applies for this session.
      }
    },
    { deep: true },
  )

  /** The keyboard shortcuts cheat sheet (decision 89); not kept across reloads. */
  const shortcutsOpen = ref(false)
  /** A settings tab to open when the player next can (e.g. "Change shortcuts…" elsewhere). */
  const settingsTabRequest = ref<string | null>(null)
  /** A section of the requested tab to scroll to (the Device tab's "Motion settings…"). */
  const settingsSectionRequest = ref<string | null>(null)
  /** The colour set to edit when Settings opens on Appearance ("Edit colours…"). */
  const colourSetRequest = ref<NoteColourSetId | null>(null)
  /**
   * Full pages open now (`AppPage`: Settings, the song picker, the shortcuts sheet), by name.
   * The player freezes its scene under them, as under the loop editor (milestone 11 Phase 1d).
   */
  const openPages = ref<ReadonlySet<string>>(new Set())
  function setPageOpen(name: string, on: boolean): void {
    if (openPages.value.has(name) === on) return
    const next = new Set(openPages.value)
    if (on) next.add(name)
    else next.delete(name)
    openPages.value = next
  }

  return {
    generateOpen,
    generateSection,
    sidebarOpen,
    sidebarTab,
    sidebarSection,
    shortcutsOpen,
    settingsTabRequest,
    settingsSectionRequest,
    colourSetRequest,
    openPages,
    setPageOpen,
  }
})
