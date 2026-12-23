import { createApp } from 'vue'
import { createPinia } from 'pinia'

import './ui/theme/fonts.css'
import './ui/theme/tokens.css'
import './ui/theme/base.css'

import { probe } from './core/probe/probe'
import App from './ui/App.vue'
import { sampleOptions } from './ui/playback/sampleOptions'
import { sharedSession } from './ui/playback/sharedSession'
import { router } from './ui/router/router'
import { clearDevWorkers } from './ui/offline/clearDevWorkers'
import { useOfflineStore } from './ui/stores/offlineStore'

// ?stats=1 (milestone 15): the task probe on from the start, read with algorhythmidiProbe.take().
if (sampleOptions().countStarts) {
  probe.enable(true)
  Object.assign(window, { algorhythmidiProbe: { take: () => probe.take() } })
}

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

// The piano's first pass from the start (milestone 14, brief decision 141): it is ready right
// after the song opens, which costs the song itself 0.05–0.2 s but makes it playable sooner.
// The second pass waits for a song to open.
const session = sharedSession()

// Offline (milestone 16): the service worker in the production build only; the dev server
// removes any a preview left behind. Once the full piano is in, its samples are kept.
const offline = useOfflineStore()
offline.setSamples(session.output.sampleUrls)
if (import.meta.env.PROD) void offline.start(import.meta.env.BASE_URL)
else void clearDevWorkers()
void session.full.then((full) => {
  if (full) void offline.pianoLoaded(session.output.sampleUrls)
})
if (sampleOptions().countStarts) {
  // ?stats=1: the offline state for tests.
  Object.assign(window, {
    algorhythmidiOffline: {
      state: () => ({
        updateReady: offline.updateReady,
        failedInstalls: offline.failedInstalls,
        status: offline.status,
        ready: offline.described.ready,
        sources: { ...session.output.sources },
      }),
      refresh: () => offline.refresh(),
      checkForUpdate: () => offline.checkForUpdate(),
    },
  })
}
