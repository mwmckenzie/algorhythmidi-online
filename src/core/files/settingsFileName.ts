/** Characters file systems refuse in a name (path separators and reserved ones). */
const UNSAFE = /[\\/:*?"<>|]/g

/**
 * A file name for a named set of settings: `<name>.<extension>.json`, with characters that
 * aren't allowed in file names (and control characters) replaced by "-"; `fallback` when
 * nothing is left. Looks are `.pmlook.json`, stages `.pmstage.json` (milestone 11.6).
 */
export function settingsFileName(name: string, fallback: string, extension: string): string {
  const printable = [...name].map((c) => (c.charCodeAt(0) < 32 ? '-' : c)).join('')
  const safe = printable.replace(UNSAFE, '-').trim()
  return `${safe === '' ? fallback : safe}.${extension}.json`
}
