/**
 * Open menus, lists and dialogs (the player's docked panels are part of the player), and the
 * overview's notes and bookmark lane, whose arrows select bars and bookmarks (decisions 104, 105).
 */
const OWN_KEYS =
  '[role="menu"], [role="listbox"], [role="alertdialog"], [role="dialog"]:not([data-docked-panel]), [data-keeps-keys]'

/** Whether focus is somewhere that keeps its keys on the player too (brief decision 80). */
export function keepsOwnKeys(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(OWN_KEYS) !== null
}
