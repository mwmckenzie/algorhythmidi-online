/**
 * Our own 24×24 line icons (no icon library). `d` is drawn with a 1.6 px round stroke; `fill`
 * paths are filled instead.
 */
export const ICONS = {
  list: { d: 'M5 7h14M5 12h14M5 17h14' },
  /** Generate: a spark. */
  spark: {
    d: 'M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8zM18.5 15v5M16 17.5h5',
  },
  minus: { d: 'M5 12h14' },
  song: { d: 'M9 18V5l11-2v13M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0' },
  library: { d: 'M5 4v16M10 4v16M15 5l4 15' },
  home: { d: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5' },
  stats: { d: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  flame: { d: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 2 0-2 0-3 0-5z' },
  settings: {
    d: 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8',
  },
  tempo: { d: 'M4 15a8 8 0 1 1 16 0M12 15l4-5M10.8 15a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0' },
  prevBar: { d: 'M6.5 5.5v13', fill: 'M18 6.2v11.6L9.2 12z' },
  nextBar: { d: 'M17.5 5.5v13', fill: 'M6 6.2v11.6l8.8-5.8z' },
  play: { fill: 'M9 6.3v11.4c0 .6.7 1 1.2.7l8.9-5.7c.5-.3.5-1 0-1.3l-8.9-5.8c-.5-.3-1.2 0-1.2.7z' },
  pause: { d: 'M9 6v12M15 6v12' },
  /** The loop editor: a piano-roll strip with a selected section (not the loop arrows). */
  loopEditor: {
    d: 'M4.5 6.5h15A1.5 1.5 0 0 1 21 8v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16V8a1.5 1.5 0 0 1 1.5-1.5zM5.5 10h2M6 14h1.5M17 10.5h1.5M16.5 14h2',
    fill: 'M9.5 5h5v14h-5z',
  },
  loop: {
    d: 'M5 11V9.5A3.5 3.5 0 0 1 8.5 6H18m-2.5-2.5L18 6l-2.5 2.5M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H6m2.5 2.5L6 18l2.5-2.5',
  },
  sliders: {
    d: 'M5 7.5h8M17 7.5h2M5 16.5h3M12 16.5h7M15 5.5v4M10 14.5v4',
  },
  /** Playback options (milestone 11 Phase 1d): a play triangle over a slider bar, unlike `sliders`. */
  playbackOptions: { d: 'M9 3.5v10l8-5zM4 19.5h16M8 17v5' },
  /** Pre-roll: three count-in beats leading into a bar line, unlike the metronome. */
  countIn: {
    d: 'M19 5v14',
    fill: 'M3.6 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M8.6 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M13.6 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
  },
  /** You play (milestone 17): the player's own hand. */
  hand: {
    d: 'M8 12.5V6.7a1.35 1.35 0 0 1 2.7 0V11M10.7 11V4.9a1.35 1.35 0 0 1 2.7 0V11M13.4 11V5.9a1.35 1.35 0 0 1 2.7 0V12M16.1 12V8.4a1.35 1.35 0 0 1 2.7 0v5.8a6.3 6.3 0 0 1-6.3 6.3h-.6a6 6 0 0 1-4.8-2.4L4.3 14.3a1.45 1.45 0 0 1 2.2-1.9L8 14',
  },
  close: { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' },
  reset: { d: 'M5.5 12a6.5 6.5 0 1 0 1.9-4.6M5.5 4.5v3.2h3.2' },
  /** "Set for all looks" (milestone 11.6): stacked layers. */
  layers: { d: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5' },
  chevronRight: { d: 'M10 6.5l5.5 5.5-5.5 5.5' },
  chevronLeft: { d: 'M14 6.5L8.5 12l5.5 5.5' },
  chevronDown: { d: 'M6.5 10l5.5 5.5 5.5-5.5' },
  chevronUp: { d: 'M6.5 14l5.5-5.5 5.5 5.5' },
  search: { d: 'M10.5 5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM15 15l4 4' },
  bookmark: { d: 'M7.5 4.5h9v15l-4.5-3.5-4.5 3.5z' },
  bookmarkAdd: { d: 'M7.5 4.5h9v15l-4.5-3.5-4.5 3.5zM12 7.5v5.5M9.25 10.25h5.5' },
  metronome: { d: 'M9.6 4h4.8l3.6 15.5H6zM12 14.5l4-7.5M7.3 15h9.4' },
  keyboard: {
    d: 'M3.5 7h17v10h-17zM6.5 10h1M9.5 10h1M12.5 10h1M15.5 10h1M8 14h8',
  },
  more: {
    fill: 'M5 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0M10.3 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0M15.6 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0',
  },
  stop: { fill: 'M8 7h8a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z' },
  lock: {
    d: 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3',
  },
  plus: { d: 'M12 5v14M5 12h14' },
  arrowDown: { d: 'M12 5v14M7 14l5 5 5-5' },
  arrowUp: { d: 'M12 19V5M7 10l5-5 5 5' },
  /** iOS's Share (a box with an arrow up), for Home's install card (milestone 13). */
  share: { d: 'M12 15V3M8 7l4-4 4 4M8 11H6v10h12V11h-2' },
  check: { d: 'M5.5 12.5l4 4 9-9' },
  toStart: { d: 'M6.5 5.5v13M18 6.5L10 12l8 5.5' },
  /** Listening mode and playlists (milestone 9.5). */
  headphones: {
    d: 'M4 16v-3a8 8 0 0 1 16 0v3M4 16a2 2 0 0 1 2-2h1v6H6a2 2 0 0 1-2-2zM20 16a2 2 0 0 0-2-2h-1v6h1a2 2 0 0 0 2-2z',
  },
  volume: { d: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11' },
  mute: { d: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 10l4 4M20 10l-4 4' },
  shuffle: {
    d: 'M4 7h3.5c4.5 0 4.5 10 9 10H20M17.5 14.5L20 17l-2.5 2.5M4 17h3.5c1.6 0 2.6-1.3 3.4-3M13.1 10c.8-1.7 1.8-3 3.4-3H20M17.5 4.5L20 7l-2.5 2.5',
  },
  repeat: {
    d: 'M5 11V9.5A3.5 3.5 0 0 1 8.5 6H18m-2.5-2.5L18 6l-2.5 2.5M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H6m2.5 2.5L6 18l2.5-2.5',
  },
  repeatOne: {
    d: 'M5 11V9.5A3.5 3.5 0 0 1 8.5 6H18m-2.5-2.5L18 6l-2.5 2.5M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H6m2.5 2.5L6 18l2.5-2.5M11.2 10.6l1.3-.8v4.4',
  },
  playlist: {
    d: 'M4 6h11M4 11h11M4 16h7M17 18V9l4-1M14.5 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  },
  /** Me in the phone's app drawer (milestone 13): a head and shoulders. */
  person: { d: 'M8.5 7.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6' },
  /** The overview strip in the phone's tools drawer (milestone 13): the strip, its start marked. */
  overview: {
    d: 'M4.5 8h15A1.5 1.5 0 0 1 21 9.5v5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 14.5v-5A1.5 1.5 0 0 1 4.5 8zM8 8v8',
  },
  drag: {
    fill: 'M7.8 6.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0zM13.8 6.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0zM7.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0zM13.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0zM7.8 17.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0zM13.8 17.5a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z',
  },
} as const satisfies Record<string, { readonly d?: string; readonly fill?: string }>
