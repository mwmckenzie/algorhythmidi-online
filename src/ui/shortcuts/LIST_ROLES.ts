/** Which list each list key drives: the main list is the one you choose from, the side one filters. */
export const LIST_ROLES: readonly {
  readonly page: string
  readonly main: string
  readonly side: string
  readonly open: string
}[] = [{ page: 'Library', main: 'Songs', side: 'Filters (All songs, sources, tags)', open: 'Open' }]
