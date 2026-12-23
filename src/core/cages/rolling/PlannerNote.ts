/** What the planner reads of a note (milestone 11.5): its key and written span, and its id. */
export interface PlannerNote {
  readonly midi: number
  readonly startTick: number
  readonly endTick: number
  /** The song's note id, for the notes reported as likely in the wrong hand. */
  readonly id?: string
}
