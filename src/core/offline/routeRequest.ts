/**
 * Where the service worker answers a request from (milestone 16), by its path. Pure.
 * - `shell`: a navigation within the app's scope: the precached `index.html`, whatever the hash
 *   (deep links) or query.
 * - `precache`: a file of the build or a bundled song.
 * - `sample`: a piano sample: cached as it's fetched.
 * - `network`: anything else, untouched.
 */
export function routeRequest(request: {
  readonly path: string
  readonly navigate: boolean
  readonly scope: string
  readonly precached: ReadonlySet<string>
}): 'shell' | 'precache' | 'sample' | 'network' {
  const { path, scope } = request
  if (!path.startsWith(scope)) return 'network'
  if (request.navigate) {
    const rest = path.slice(scope.length)
    return rest === '' || rest === 'index.html' ? 'shell' : 'network'
  }
  if (request.precached.has(path)) return 'precache'
  if (path.startsWith(`${scope}samples/`)) return 'sample'
  return 'network'
}
