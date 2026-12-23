/**
 * Where a command's keys apply: the player (the studio); lists and tabs (the library and the
 * settings window); any dialog; or `app`, on every page while no dialog is open. Dialogs run on
 * top of everything and app keys work on all pages, so those two conflict with every scope.
 */
export type CommandScope = 'player' | 'lists' | 'tabs' | 'dialogs' | 'app'
