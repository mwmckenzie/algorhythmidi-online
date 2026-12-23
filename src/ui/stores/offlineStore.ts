import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { describeOffline } from '@/core/offline/describeOffline'
import type { OfflineStatus } from '@/core/offline/OfflineStatus'
import { browserStorage } from '@/data/browserStorage'

import { askWorker } from '../offline/askWorker'

/** How often a running app asks for a new version, at most (when it comes back into view). */
const CHECK_EVERY_MS = 60 * 60 * 1000

/**
 * The service worker from the page's side (milestone 16): registering it (production only),
 * a new version waiting (the update line on Welcome and in About), Reload, and whether the app
 * is ready offline. Nothing here ever reloads on its own.
 */
export const useOfflineStore = defineStore('offline', () => {
  /** A new version is installed and waiting for Reload or the next start. */
  const updateReady = ref(false)
  /** New versions whose install failed (a file not matching its hash, the network): tests. */
  const failedInstalls = ref(0)
  const status = ref<OfflineStatus | null>(null)
  /** Bytes the browser stores for the app, caches included (null: unknown). */
  const storedBytes = ref<number | null>(null)
  /** Opened with ?sw=off (the bench's network runs): the worker passes everything through. */
  const bypassed = new URLSearchParams(location.search).get('sw') === 'off'
  let registration: ServiceWorkerRegistration | null = null
  let samples: readonly string[] = []
  let lastCheck = 0
  let reloading = false

  const described = computed(() => describeOffline(status.value))

  function watchInstall(worker: ServiceWorker): void {
    let installed = false
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') installed = true
      // An update (a worker already serves the page): it waits; a first install takes over.
      if (worker.state === 'installed' && navigator.serviceWorker.controller !== null) {
        updateReady.value = true
      }
      if (worker.state === 'redundant' && !installed) failedInstalls.value++
      if (worker.state === 'activated') void refresh()
    })
  }

  /** Registers the worker; once, from main.ts, in the production build only. */
  async function start(scope: string): Promise<void> {
    if (bypassed || !('serviceWorker' in navigator)) return
    try {
      // Blocked (Playwright resolves it with nothing) or unavailable: the app runs online only.
      const registered = (await navigator.serviceWorker.register(`${scope}sw.js`, { scope })) as
        ServiceWorkerRegistration | undefined
      if (registered === undefined) return
      registration = registered
    } catch {
      return
    }
    lastCheck = Date.now()
    if (registration.waiting !== null && navigator.serviceWorker.controller !== null) {
      updateReady.value = true
    }
    if (registration.installing !== null) watchInstall(registration.installing)
    registration.addEventListener('updatefound', () => {
      const worker = registration?.installing
      if (worker) watchInstall(worker)
    })
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) location.reload()
      else void refresh()
    })
    // An installed app is rarely navigated: a new version is looked for when it comes back.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > CHECK_EVERY_MS) {
        void checkForUpdate()
      }
    })
  }

  /** Looks for a new version now (also a test seam). */
  async function checkForUpdate(): Promise<void> {
    lastCheck = Date.now()
    try {
      await registration?.update()
    } catch {
      // Offline, or the install failed: tried again later.
    }
  }

  /** The new version takes over, then the page reloads once: only on the player's tap. */
  function reload(): void {
    const waiting = registration?.waiting ?? null
    if (waiting === null) {
      location.reload()
      return
    }
    reloading = true
    waiting.postMessage({ type: 'skip-waiting' })
  }

  /** This browser's samples, all of them: what Ready offline counts. */
  function setSamples(urls: readonly string[]): void {
    samples = urls
  }

  /**
   * The full piano has loaded online: the samples the page fetched before the worker took it
   * are added to its cache, and persistent storage is asked for (the 20–24 MB of samples).
   */
  async function pianoLoaded(urls: readonly string[]): Promise<void> {
    samples = urls
    void browserStorage.requestPersistence()
    // Not before the page is controlled: a first visit's worker takes it once it has installed.
    if (registration === null) return
    const ready = await navigator.serviceWorker.ready
    if (ready.active !== null)
      await askWorker(ready.active, { type: 'fill-samples', samples }, 300_000)
    await refresh()
  }

  /** Asks the worker what it holds, and the browser what it stores. */
  async function refresh(): Promise<void> {
    storedBytes.value = (await browserStorage.status()).usage
    const worker = navigator.serviceWorker?.controller ?? null
    if (worker === null) {
      status.value = null
      return
    }
    status.value = await askWorker<OfflineStatus>(worker, { type: 'status', samples })
  }

  return {
    updateReady,
    failedInstalls,
    status,
    storedBytes,
    described,
    bypassed,
    start,
    checkForUpdate,
    reload,
    setSamples,
    pianoLoaded,
    refresh,
  }
})
