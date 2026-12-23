/** The last item, or undefined (Array.at isn't in the browsers the app still supports). */
export function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1]
}
