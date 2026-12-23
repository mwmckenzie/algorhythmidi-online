/** A message to a service worker and its one reply (milestone 16), or null after `timeoutMs`. */
export function askWorker<T>(
  worker: ServiceWorker,
  message: unknown,
  timeoutMs = 10_000,
): Promise<T | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timer = window.setTimeout(() => resolve(null), timeoutMs)
    channel.port1.onmessage = (event: MessageEvent<T>) => {
      window.clearTimeout(timer)
      resolve(event.data)
    }
    worker.postMessage(message, [channel.port2])
  })
}
