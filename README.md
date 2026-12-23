# Algorhythmidi

Learns how a song moves from note to note, and writes a new one from it. Pick a song (45 come with it, or drop in your own MIDI files), press **Generate**, and hear and see the result on a 3D note highway.

**Try it: <https://mwmckenzie.github.io/algorhythmidi-online/>**

It runs entirely in the browser: nothing is uploaded, and it works offline once loaded.

## How it writes a song

1. **The bars.** The time signatures come first. For a song that changes meter they are a Markov chain of their own, learned from the source.
2. **The lead part.** The lead (the right hand, unless you choose otherwise) is cut into steps, each a note or chord with its timing. A Markov chain of adjustable memory chooses the next step by what followed the last few in the source, fits it to the bars, and backs up when it runs into a dead end.
3. **The other part.** Each step brings an accompaniment that was played under it in the source.
4. **The finish.** Loudness and tempo are smoothed over the joins, and pedal is added.

The same song, settings and seed always make the same result. Songs on a single channel work too: the hands are detected, and can be corrected under **Edit hands**.

## Features

- Four styles to start from, and every setting of the generator open to change, with limits that keep it sensible
- Original and generated side by side, on the same highway
- Keep songs in the library with the settings and seed that made them, or save them as MIDI
- A library with tags, search, meter and hand corrections, and backup to a file
- Looks, camera, colours, keyboard shortcuts, and layouts for phones and tablets

## Development

```sh
npm ci
npm run dev          # development server
npm run check        # types, lint and unit tests
npm run build        # production build in dist/
npm run test:e2e     # browser checks of the production build
npm run notices      # rewrites THIRD_PARTY_NOTICES.md after a dependency or song changes
```

A push to `main` is checked and published to GitHub Pages.

The visuals, playback and library come from [PianoMeister Online](https://mwmckenzie.github.io/pianomeister-online/); the generator is a new implementation of the one in an earlier Unity project.

## Licence

© 2026 Matthew McKenzie, all rights reserved: see [LICENSE](LICENSE). The bundled songs, piano samples, font and packages keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
