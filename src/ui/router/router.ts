import { createRouter, createWebHashHistory } from 'vue-router'

import StudioView from '../views/StudioView.vue'

// Hash history: GitHub Pages can't rewrite deep links to index.html.
export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'player', component: StudioView },
    // Lazy: the library UI isn't needed to play.
    { path: '/library', name: 'library', component: () => import('../views/LibraryView.vue') },
    // Lazy: reached from the studio's "Edit hands" and a song's details in the library.
    {
      path: '/hands/:songId',
      name: 'hands',
      component: () => import('../views/ReviewHandsView.vue'),
    },
    { path: '/:rest(.*)', redirect: { name: 'player' } },
  ],
})
