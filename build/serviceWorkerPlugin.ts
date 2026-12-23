// Milestone 16: the service worker, written into the production build. After the build is
// written, every file but the samples (and sw.js itself) is hashed into the precache list, and
// src/sw/serviceWorker.ts is bundled into sw.js with it. Never in the dev server.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build, type Plugin } from 'vite'

import { contentHash } from '../src/core/offline/contentHash.ts'
import type { PrecacheEntry } from '../src/core/offline/PrecacheEntry.ts'

const root = fileURLToPath(new URL('..', import.meta.url))

/** Every file under `dir`, as paths relative to it with forward slashes. */
function filesUnder(dir: string): string[] {
  const out: string[] = []
  const walk = (at: string) => {
    for (const name of readdirSync(at)) {
      const path = join(at, name)
      if (statSync(path).isDirectory()) walk(path)
      else out.push(relative(dir, path).split('\\').join('/'))
    }
  }
  walk(dir)
  return out
}

/** The precache list of a written build: its files under `base`, each with its content hash. */
export async function precacheList(outDir: string, base: string): Promise<PrecacheEntry[]> {
  const files = filesUnder(outDir).filter(
    (f) => !f.startsWith('samples/') && f !== 'sw.js' && !f.endsWith('.map'),
  )
  const entries = await Promise.all(
    files.map(async (f) => ({
      url: base + f,
      hash: await contentHash(readFileSync(join(outDir, f))),
    })),
  )
  return entries.sort((a, b) => a.url.localeCompare(b.url))
}

/**
 * Writes `sw.js` into a written build (the plugin's last step; tests call it again after
 * changing a file of a build). Its id is the hash of the list, so the worker changes exactly
 * when a file does.
 */
export async function writeServiceWorker(outDir: string, base: string): Promise<string> {
  const entries = await precacheList(outDir, base)
  const id = await contentHash(new TextEncoder().encode(JSON.stringify(entries)))
  await build({
    configFile: false,
    root,
    logLevel: 'warn',
    publicDir: false,
    resolve: { alias: { '@': resolve(root, 'src') } },
    define: {
      __PRECACHE__: JSON.stringify(entries),
      __BUILD__: JSON.stringify(id),
      __SCOPE__: JSON.stringify(base),
    },
    build: {
      outDir,
      emptyOutDir: false,
      copyPublicDir: false,
      minify: true,
      lib: {
        entry: resolve(root, 'src/sw/serviceWorker.ts'),
        formats: ['iife'],
        name: 'algorhythmidiServiceWorker',
        fileName: () => 'sw.js',
      },
    },
  })
  return id
}

/**
 * What the dev server answers for sw.js: a worker that removes itself. A worker a production
 * preview left on the same origin serves its own build even to the dev server, so the page's
 * own cleanup would never run; the browser's update check fetches this instead, which deletes
 * the app's caches, unregisters, and reloads each window from the dev server.
 */
export const DEV_KILL_SWITCH = `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('algo-')) await caches.delete(key)
  await self.registration.unregister()
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
})()))
`

/** The production build's service worker (milestone 16); the dev server's kill switch. */
export function serviceWorkerPlugin(): Plugin {
  let outDir = ''
  let base = '/'
  let building = false
  return {
    name: 'algorhythmidi-service-worker',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      base = config.base
      building = config.command === 'build'
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== `${base}sw.js`) {
          next()
          return
        }
        response.setHeader('content-type', 'text/javascript')
        response.setHeader('cache-control', 'no-store')
        response.end(DEV_KILL_SWITCH)
      })
    },
    async closeBundle() {
      if (building) await writeServiceWorker(outDir, base)
    },
  }
}
