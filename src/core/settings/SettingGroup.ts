import type { SettingsTabId, SidebarSectionId, SidebarTabId, WindowSectionId } from './SettingHome'

/**
 * What a reset or a "changed" count covers: one section, one settings tab, one of the playfield
 * sidebar's tabs (Stage, Look, Device; milestone 11.6), or the whole sidebar.
 */
export type SettingGroup =
  | { readonly kind: 'section'; readonly id: SidebarSectionId | WindowSectionId }
  | { readonly kind: 'tab'; readonly id: SettingsTabId }
  | { readonly kind: 'sidebarTab'; readonly id: SidebarTabId }
  /** A subheading's rows inside a section (the registry's `group`, e.g. Bloom in Effects). */
  | {
      readonly kind: 'group'
      readonly section: SidebarSectionId | WindowSectionId
      readonly title: string
    }
  | { readonly kind: 'sidebar' }
