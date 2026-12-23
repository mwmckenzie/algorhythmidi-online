/** Ticks per beat and per bar at a tick (the bar map's), for the planner's beat and bar rules. */
export interface HandTime {
  readonly beat: (tick: number) => number
  readonly bar: (tick: number) => number
}
