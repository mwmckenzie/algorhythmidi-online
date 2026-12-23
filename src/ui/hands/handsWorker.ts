// Detection and splitting off the main thread: a long song's split takes about a second.
import { answerHandsRequest } from './answerHandsRequest'
import type { HandsReply, HandsRequest, HandsResult } from './HandsWorkerMessage'

/** A cage build's arrays (milestone 15): transferred, not copied. */
function transferOf(result: HandsResult): ArrayBuffer[] {
  if (result instanceof Uint8Array || !('cages' in result)) return []
  const { right, left } = result.cages
  return [right.data, right.ticks, left.data, left.ticks].map((a) => a.buffer as ArrayBuffer)
}

/**
 * A result's size in bytes (milestone 15's probe): a file's length, a cage build's arrays plus
 * the rest's JSON, else its JSON's.
 */
function sizeOf(result: HandsResult): number {
  if (result instanceof Uint8Array) return result.byteLength
  if ('cages' in result) {
    const arrays = transferOf(result).reduce((sum, b) => sum + b.byteLength, 0)
    return arrays + JSON.stringify(result.pedalHolds).length
  }
  return JSON.stringify(result)?.length ?? 0
}

onmessage = (
  event: MessageEvent<HandsRequest & { readonly id: number; readonly measure?: boolean }>,
) => {
  const { id, measure, ...request } = event.data
  const start = performance.now()
  let reply: HandsReply
  try {
    reply = { id, result: answerHandsRequest(request) }
  } catch (e) {
    reply = { id, error: e instanceof Error ? e.message : String(e) }
  }
  const workerMs = Number((performance.now() - start).toFixed(1))
  // Measured here, off the main thread, and only when the probe is on.
  const bytes = measure === true && 'result' in reply ? sizeOf(reply.result) : undefined
  postMessage(
    { ...reply, workerMs, ...(bytes === undefined ? {} : { bytes }) },
    { transfer: 'result' in reply ? transferOf(reply.result) : [] },
  )
}
