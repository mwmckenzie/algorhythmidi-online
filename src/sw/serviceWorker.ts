// The app's service worker (milestone 16): the build and the bundled songs precached, every
// file checked against its content hash; samples cached as they're fetched; a new version
// waits until the page asks it to take over (Reload) or every window has closed. Built by
// build/serviceWorkerPlugin.ts into sw.js, production only.
import { cachesToDelete } from '@/core/offline/cachesToDelete'
import { contentHash } from '@/core/offline/contentHash'
import { isCompleteSample } from '@/core/offline/isCompleteSample'
import { OFFLINE_CACHES } from '@/core/offline/OFFLINE_CACHES'
import type { OfflineStatus } from '@/core/offline/OfflineStatus'
import { planPrecache, type PrecacheIndex } from '@/core/offline/planPrecache'
import type { PrecacheEntry } from '@/core/offline/PrecacheEntry'
import { routeRequest } from '@/core/offline/routeRequest'

declare const self: ServiceWorkerGlobalScope
/** Written by the build: this build's files and their hashes, its id and its base path. */
declare const __PRECACHE__: readonly PrecacheEntry[]
declare const __BUILD__: string
declare const __SCOPE__: string

// Read once: the build writes the list in wherever it's named.
const LIST: readonly PrecacheEntry[] = __PRECACHE__
const PRECACHE = OFFLINE_CACHES.precachePrefix + __BUILD__
const SAMPLES = OFFLINE_CACHES.samplesPrefix + OFFLINE_CACHES.sampleSet
const INDEX_URL = __SCOPE__ + OFFLINE_CACHES.indexPath
const SHELL_URL = `${__SCOPE__}index.html`
const PRECACHED = new Set(LIST.map((e) => e.url))
/** Files fetched at once during an install. */
const PARALLEL = 6
/** Pages opened with ?sw=off (the bench's network runs): their requests pass straight through. */
const bypassed = new Set<string>()
/** Pages known not to be: no need to look them up again. */
const served = new Set<string>()

const absolute = (path: string) => new URL(path, self.location.origin).href

/** A precache is complete only with its index, written last. */
async function readIndex(name: string): Promise<PrecacheIndex | null> {
  const cache = await caches.open(name)
  const index = await cache.match(absolute(INDEX_URL))
  if (index === undefined) return null
  return { cache: name, files: (await index.json()) as Record<string, string> }
}

/** Runs `work` on every item, `PARALLEL` at a time; the first failure fails it all. */
async function inParallel<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const lane = async () => {
    while (next < items.length) await work(items[next++] as T)
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, lane))
}

/**
 * The install: all or nothing. Every file goes into this build's cache, copied from an older
 * precache with the same hash or fetched past the HTTP cache and checked against its hash; the
 * index goes in last. Any failure deletes the half-filled cache and fails the install, which the
 * browser tries again at the next start.
 */
async function install(): Promise<void> {
  const done = await readIndex(PRECACHE)
  if (done !== null) return
  // A cache of this name without its index is a cut-off install: start again.
  await caches.delete(PRECACHE)
  try {
    const older = (await caches.keys()).filter(
      (k) => k.startsWith(OFFLINE_CACHES.precachePrefix) && k !== PRECACHE,
    )
    const indexes = (await Promise.all(older.map(readIndex))).filter((i) => i !== null)
    const plan = planPrecache(LIST, indexes)
    const cache = await caches.open(PRECACHE)
    await inParallel(plan.copy, async ({ url, from }) => {
      const kept = await (await caches.open(from)).match(absolute(url))
      if (kept === undefined) throw new Error(`${url} missing from ${from}`)
      await cache.put(absolute(url), kept)
    })
    await inParallel(plan.fetch, async ({ url, hash }) => {
      const response = await fetch(absolute(url), { cache: 'reload' })
      if (response.status !== 200) throw new Error(`${url}: HTTP ${response.status}`)
      const body = await response.arrayBuffer()
      // A CDN may still serve the last deploy's file for a few minutes: never mix two builds.
      if ((await contentHash(body)) !== hash) throw new Error(`${url}: not this build's file`)
      await cache.put(absolute(url), new Response(body, { headers: response.headers }))
    })
    const files = Object.fromEntries(LIST.map((e) => [e.url, e.hash]))
    await cache.put(
      absolute(INDEX_URL),
      new Response(JSON.stringify(files), { headers: { 'content-type': 'application/json' } }),
    )
  } catch (error) {
    await caches.delete(PRECACHE)
    throw error
  }
}

self.addEventListener('install', (event) => event.waitUntil(install()))

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of cachesToDelete(await caches.keys(), PRECACHE)) await caches.delete(name)
      // The first worker takes the page that registered it (the same build), so the piano it
      // goes on to load is cached; an update only activates on Reload or a fresh start.
      await self.clients.claim()
    })(),
  )
})

/** A sample from the cache, or fetched and kept if it came whole. */
async function sample(request: Request): Promise<Response> {
  const cache = await caches.open(SAMPLES)
  const kept = await cache.match(request)
  if (kept !== undefined) return kept
  const response = await fetch(request)
  if (response.status !== 200) return response
  // Read whole here: a body cut off mid-download throws, and nothing is kept.
  const body = await response.arrayBuffer()
  const whole = isCompleteSample({
    status: response.status,
    contentLength: response.headers.get('content-length'),
    contentEncoding: response.headers.get('content-encoding'),
    received: body.byteLength,
  })
  if (whole) {
    const headers = new Headers(response.headers)
    headers.set(OFFLINE_CACHES.cachedHeader, '1')
    await cache.put(request, new Response(body, { headers }))
  }
  return new Response(body, { status: response.status, headers: response.headers })
}

async function precached(path: string, request: Request): Promise<Response> {
  const kept = await (await caches.open(PRECACHE)).match(absolute(path))
  return kept ?? fetch(request)
}

/** Whether the page asking is one opened with ?sw=off (or the request is its navigation). */
async function bypass(event: FetchEvent): Promise<boolean> {
  if (bypassed.has(event.clientId)) return true
  if (event.clientId === '' || served.has(event.clientId)) return false
  const client = await self.clients.get(event.clientId)
  const off = client !== undefined && new URL(client.url).searchParams.get('sw') === 'off'
  ;(off ? bypassed : served).add(event.clientId)
  return off
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  const navigate = request.mode === 'navigate'
  if (navigate && url.searchParams.get('sw') === 'off') {
    if (event.resultingClientId !== '') bypassed.add(event.resultingClientId)
    return
  }
  if (bypassed.has(event.clientId)) return
  const route = routeRequest({
    path: url.pathname,
    navigate,
    scope: __SCOPE__,
    precached: PRECACHED,
  })
  if (route === 'network') return
  event.respondWith(
    (async () => {
      if (!navigate && (await bypass(event))) return fetch(request)
      if (route === 'shell') return precached(SHELL_URL, request)
      if (route === 'precache') return precached(url.pathname, request)
      return sample(request)
    })(),
  )
})

/** How many of `urls` the sample cache holds. */
async function cachedCount(urls: readonly string[]): Promise<number> {
  const cache = await caches.open(SAMPLES)
  const found = await Promise.all(urls.map((u) => cache.match(absolute(u))))
  return found.filter((r) => r !== undefined).length
}

/** The samples a page used that the cache misses (fetched before this worker took the page). */
async function fill(urls: readonly string[]): Promise<void> {
  const cache = await caches.open(SAMPLES)
  const missing: string[] = []
  for (const url of urls) if ((await cache.match(absolute(url))) === undefined) missing.push(url)
  await inParallel(missing, async (url) => {
    try {
      await sample(new Request(absolute(url)))
    } catch {
      // Offline or cut off: fetched from the network next time.
    }
  })
}

type Message =
  | { readonly type: 'skip-waiting' }
  | { readonly type: 'status'; readonly samples: readonly string[] }
  | { readonly type: 'fill-samples'; readonly samples: readonly string[] }

self.addEventListener('message', (event) => {
  const message = event.data as Message
  const reply = event.ports[0]
  switch (message.type) {
    case 'skip-waiting':
      void self.skipWaiting()
      return
    case 'status':
      event.waitUntil(
        (async () => {
          const status: OfflineStatus = {
            build: __BUILD__,
            precached: (await readIndex(PRECACHE)) !== null,
            samples: { cached: await cachedCount(message.samples), total: message.samples.length },
          }
          reply?.postMessage(status)
        })(),
      )
      return
    case 'fill-samples':
      event.waitUntil(fill(message.samples).then(() => reply?.postMessage('done')))
  }
})
