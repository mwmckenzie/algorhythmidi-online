import { OFFLINE_CACHES } from '@/core/offline/OFFLINE_CACHES'

/**
 * The dev server never runs a service worker (milestone 16): a worker left on this origin by a
 * production preview, and its caches, are removed, with one line in the console saying so.
 */
export async function clearDevWorkers(): Promise<void> {
  const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
  const registrations = container === undefined ? [] : await container.getRegistrations()
  for (const registration of registrations) await registration.unregister()
  const ours = ((await globalThis.caches?.keys()) ?? []).filter(
    (k) =>
      k.startsWith(OFFLINE_CACHES.precachePrefix) || k.startsWith(OFFLINE_CACHES.samplesPrefix),
  )
  for (const name of ours) await caches.delete(name)
  if (registrations.length > 0 || ours.length > 0) {
    console.info(
      `Dev server: removed ${registrations.length} service worker(s) and ${ours.length} cache(s) a production build left on this origin.`,
    )
  }
}
