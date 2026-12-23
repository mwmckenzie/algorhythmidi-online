// Writing a song off the main thread: a long search takes seconds, and the player keeps playing.
import { generateSong } from '@/core/generate/generateSong'

import type { GeneratorReply, GeneratorRequest } from './GeneratorWorkerMessage'

onmessage = (event: MessageEvent<GeneratorRequest>) => {
  const { source, settings, seed } = event.data
  let reply: GeneratorReply
  try {
    reply = { song: generateSong(source, settings, seed) }
  } catch (e) {
    reply = { error: e instanceof Error ? e.message : String(e) }
  }
  postMessage(reply)
}
