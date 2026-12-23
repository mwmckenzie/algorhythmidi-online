# Algorhythmidi

A browser app that writes new piano songs from existing ones (Markov chains) and plays them on a 3D note highway. Vue 3, TypeScript, Pinia, Three.js, Dexie, smplr. Published to GitHub Pages by a push to `main`.

## Layout

- `src/core/`: plain TypeScript; no Vue, Three.js, DOM or Web Audio. The generator is `core/generate/`.
- `src/audio/`: Web Audio. The audio clock is the master clock.
- `src/engine/`: the Three.js scene, not reactive.
- `src/data/`: the library over IndexedDB.
- `src/ui/`: Vue. `views/StudioView.vue` is the main screen, `generate/` the generator's panel, worker and helpers.

## Rules

- **Storage is apart from PianoMeister's.** Both apps are served from the same origin (`mwmckenzie.github.io`), so every localStorage key starts with `algorhythmidi`, the database is `algorhythmidi`, and caches start with `algo-`. `e2e/studio.spec.ts` checks it.
- **A generator setting is one entry** in `GENERATOR_FIELDS.ts` (label, hint, limits, default), its type in `GeneratorSettings.ts`, and its place in `GENERATOR_GROUPS.ts`. The panel, storage and backups follow from those.
- **The same source, settings and seed must give the same song.** All chance goes through `createRandom`; never `Math.random` in `core/generate`.
- Look and stage files keep the formats `pianomeister-look` and `pianomeister-stage`, so both apps can read them. Settings only PianoMeister uses stay declared but hidden (`UNUSED_SETTINGS.ts`, and sections missing from `SETTINGS_LAYOUT.ts`).
- Database changes add a new `version()`; never edit a published one.
- One export per file, named as the file. No `any`. Specs sit beside the code. Comments say why.
- Much of the code was brought over from PianoMeister Online; its comments mention that project's milestones and decision numbers.

## Checks

`npm run check` (types, lint, unit tests), `npm run build`, `npm run test:e2e` (production build, by hand). Run `npm run notices` when a dependency or bundled song changes.
