// @vitest-environment node
// Runs in Node: the scheduler only talks to the AudioOutput interface, not Web Audio.
import { describe, expect, it } from 'vitest'

import { EventBus } from '@/core/events/EventBus'
import type { HandNote } from '@/core/hands/HandNote'
import type { HandAudio } from '@/core/practice/HandAudio'
import { FakeClock } from '@/core/testing/FakeClock'
import { BarMap } from '@/core/timing/BarMap'
import { TempoMap } from '@/core/timing/TempoMap'
import { Transport } from '@/core/transport/Transport'
import type { TransportEvents } from '@/core/transport/TransportEvents'

import { AudioScheduler } from './AudioScheduler'
import { type AudioSettings, DEFAULT_AUDIO_SETTINGS } from './AudioSettings'
import type { MetronomeMode } from './MetronomeMode'
import { ManualTicker } from './testing/ManualTicker'
import { RecordingOutput } from './testing/RecordingOutput'

// 480 ppq, 4/4, 120 BPM: a beat is 0.5 s and a bar is 2 s. The clock starts at 100 s.
const PPQ = 480
const BAR = 1920
const T0 = 100

const note = (
  midi: number,
  startTick: number,
  endTick: number,
  hand: 'right' | 'left' = 'right',
  soundEndTick = endTick,
): HandNote => ({
  id: 'n',
  track: 0,
  midi,
  channel: hand === 'right' ? 0 : 1,
  startTick,
  endTick,
  soundEndTick,
  velocity: 100,
  hand,
})

/** Bar 1: right C5 on beat 1, left C3 on beat 3. Bars 2–4: one right-hand note on beat 1. */
const NOTES: HandNote[] = [
  note(72, 0, 480),
  note(48, 960, 1440, 'left'),
  note(74, BAR, BAR + 480),
  note(76, 2 * BAR, 2 * BAR + 480),
  note(77, 3 * BAR, 4 * BAR),
]

/** `lookaheadSec`: the scheduler's own default when left out (600 ms since milestone 11 Phase 4). */
function setup(notes: HandNote[] = NOTES, lookaheadSec?: number) {
  const clock = new FakeClock(T0)
  const bus = new EventBus<TransportEvents>()
  const transport = new Transport({ clock, bus })
  const endTick = notes.reduce((max, n) => Math.max(max, n.endTick), 0)
  transport.setSong({
    notes,
    tempoMap: new TempoMap(PPQ, []),
    barMap: BarMap.fromSong({ ppq: PPQ, durationTicks: endTick, timeSignatureEvents: [] }, null),
    endTick,
  })
  const output = new RecordingOutput(clock)
  const ticker = new ManualTicker()
  const scheduler = new AudioScheduler({
    transport,
    bus,
    clock,
    output,
    ticker,
    ...(lookaheadSec === undefined ? {} : { lookaheadSec }),
  })
  scheduler.start()
  output.releaseCount = 0
  output.log.length = 0
  /** Advances the clock in ticker-sized steps, ticking like the browser's 25 ms worker. */
  const run = (seconds: number, step = 0.025) => {
    for (let t = 0; t < seconds - 1e-9; t += step) {
      clock.advance(Math.min(step, seconds - t))
      ticker.tick()
    }
  }
  return { clock, bus, transport, output, ticker, scheduler, run }
}

/** `midi@time` (time relative to T0, 3 decimals) for compact, order-sensitive assertions. */
const plan = (output: RecordingOutput) =>
  output.audible.map((n) => `${n.midi}@${(n.time - T0).toFixed(3)}`)

const last = (output: RecordingOutput) => output.audible[output.audible.length - 1]

const settings = (patch: Partial<AudioSettings>): AudioSettings => ({
  ...DEFAULT_AUDIO_SETTINGS,
  ...patch,
})

describe('AudioScheduler — timing', () => {
  it('schedules notes ahead at exact audio times at 100% tempo', () => {
    const { transport, output, run } = setup()
    transport.play()
    run(2.1)
    expect(plan(output)).toEqual(['72@0.000', '48@1.000', '74@2.000'])
    expect(output.audible.map((n) => n.duration)).toEqual([0.5, 0.5, 0.5])
    expect(output.audible.map((n) => n.hand)).toEqual(['right', 'left', 'right'])
  })

  it('stretches onsets and durations at 50% tempo', () => {
    const { transport, output, run } = setup()
    transport.setTempoPercent(50)
    transport.play()
    run(4.1)
    expect(plan(output)).toEqual(['72@0.000', '48@2.000', '74@4.000'])
    expect(output.audible[0]?.duration).toBe(1)
  })

  it('schedules each note exactly once, whatever the tick size', () => {
    const { transport, output, run } = setup()
    transport.play()
    run(8.5, 0.037)
    expect(plan(output)).toEqual(['72@0.000', '48@1.000', '74@2.000', '76@4.000', '77@6.000'])
  })

  it('uses the pedal-extended sounding length for duration', () => {
    const { transport, output, run } = setup([note(60, 0, 480, 'right', 1920)])
    transport.play()
    run(0.1)
    expect(output.audible[0]?.duration).toBe(2)
  })

  it('sends integer velocities in 1–127', () => {
    const quiet = { ...note(60, 0, 480), velocity: 0 }
    const { transport, output, run } = setup([quiet])
    transport.play()
    run(0.1)
    expect(output.audible[0]?.velocity).toBe(1)
  })
})

describe('AudioScheduler — loops', () => {
  it('plays the loop start on time at every wrap, with no gap or duplicate', () => {
    const { transport, output, run } = setup()
    transport.setLoop({ startBar: 1, endBar: 1 })
    transport.play()
    run(6.05, 0.037)
    expect(plan(output)).toEqual([
      '72@0.000',
      '48@1.000',
      '72@2.000',
      '48@3.000',
      '72@4.000',
      '48@5.000',
      '72@6.000',
    ])
    // The wrap is scheduled ahead, so it never needs to release anything.
    expect(output.releaseCount).toBe(0)
  })

  it('re-applies pre-roll at each wrap and flags those notes', () => {
    const { transport, output, run } = setup()
    transport.setPreRoll({ beats: 4, mode: 'quiet' })
    transport.setLoop({ startBar: 2, endBar: 2 })
    transport.seekToBar(2)
    transport.play() // pre-roll covers bar 1 (song 0–2 s), loop is bar 2 (2–4 s)
    run(8.05)
    expect(
      output.audible.map((n) => `${n.midi}@${(n.time - T0).toFixed(3)}${n.preRoll ? ' pre' : ''}`),
    ).toEqual([
      '72@0.000 pre',
      '48@1.000 pre',
      '74@2.000',
      '72@4.000 pre',
      '48@5.000 pre',
      '74@6.000',
      '72@8.000 pre',
    ])
  })

  it('clips sound at the loop end so the release starts there', () => {
    const { transport, output, run } = setup([note(60, 0, 480, 'right', 4 * BAR)])
    transport.setLoop({ startBar: 1, endBar: 1 })
    transport.play()
    run(0.1)
    expect(output.audible[0]?.duration).toBe(2)
  })
})

describe('AudioScheduler — resets', () => {
  it('releases and drops pending notes on seek, then schedules from the target', () => {
    const { transport, output, run } = setup()
    transport.play()
    run(1.95) // 74 at 2.0 s is now scheduled but not yet started
    expect(plan(output)).toContain('74@2.000')
    transport.seekToBar(3)
    expect(output.log).toEqual(['releaseAll'])
    expect(output.cancelled.map((n) => n.midi)).toEqual([74])
    expect(plan(output)).toEqual(['72@0.000', '48@1.000', '76@1.950'])
  })

  it('releases on pause and resumes scheduling from the paused position', () => {
    const { clock, transport, output, run } = setup()
    transport.play()
    run(0.9)
    transport.pause()
    expect(output.releaseCount).toBe(1)
    clock.advance(10)
    run(1)
    expect(plan(output)).toEqual(['72@0.000'])
    transport.play() // resumes at song 0.9 s; 48 (1.0 s) is 0.1 s later
    expect(last(output)?.midi).toBe(48)
    expect((last(output)?.time ?? NaN) - clock.now()).toBeCloseTo(0.1, 9)
  })

  it('releases on a tempo change and reschedules at the new rate', () => {
    const { clock, transport, output, run } = setup()
    transport.play()
    run(0.95)
    transport.setTempoPercent(50)
    expect(output.releaseCount).toBe(1)
    expect(output.cancelled.map((n) => n.midi)).toEqual([48])
    run(0.2)
    // 48 is 0.05 song-seconds away at 50% speed: 0.1 s after the change.
    expect(last(output)?.midi).toBe(48)
    expect(last(output)?.time ?? NaN).toBeCloseTo(T0 + 1.05, 9)
    expect(clock.now()).toBeCloseTo(T0 + 1.15, 9)
  })

  it('only re-plans pending notes when the loop changes during playback', () => {
    const { transport, output, run } = setup()
    transport.play()
    run(1.95)
    transport.setLoop({ startBar: 1, endBar: 1 })
    expect(output.releaseCount).toBe(0)
    expect(output.log).toHaveLength(1)
    expect(output.log[0]).toMatch(/^cancelPending /)
    run(0.1)
    // The pending bar-2 note became a wrap back to bar 1.
    expect(plan(output)).toEqual(['72@0.000', '48@1.000', '72@2.000'])
  })

  it('lets the last notes ring at the song end instead of releasing them', () => {
    const { transport, output, run } = setup()
    transport.seekToBar(4)
    transport.play()
    output.releaseCount = 0 // the seek itself released (harmlessly, nothing was sounding)
    run(2.5)
    expect(transport.state).toBe('stopped')
    expect(output.releaseCount).toBe(0)
    expect(output.audible.map((n) => [n.midi, n.duration])).toEqual([[77, 2]])
  })

  it('drops notes that are already stale after a late tick', () => {
    const { clock, transport, output, ticker } = setup()
    transport.play()
    clock.advance(1.2) // no ticks for 1.2 s; 48 at 1.0 s is 0.2 s late
    ticker.tick()
    expect(plan(output)).toEqual(['72@0.000'])
  })

  it('counts the notes a late tick drops, and only those', () => {
    const { clock, transport, run, ticker, scheduler } = setup(NOTES, 0.1)
    transport.play()
    run(0.5)
    expect(scheduler.droppedNotes).toBe(0)
    clock.advance(1.5) // no ticks until 2.0 s: 48 (1.0 s) is dropped; 74 (2.0 s) is on time
    ticker.tick()
    expect(scheduler.droppedNotes).toBe(1)
    run(2)
    expect(scheduler.droppedNotes).toBe(1)
  })

  it('stops ticking and silences on dispose', () => {
    const { transport, output, ticker, scheduler } = setup()
    transport.play()
    scheduler.dispose()
    expect(ticker.running).toBe(false)
    expect(output.releaseCount).toBe(1)
  })
})

describe('AudioScheduler — gains', () => {
  it('sends each note to its own hand, whatever its channel', () => {
    const same = [
      { ...note(72, 0, 480), channel: 3 },
      { ...note(48, 0, 480, 'left'), channel: 3 },
    ]
    const { transport, output, run } = setup(same)
    transport.play()
    run(0.1)
    expect(output.notes.map((n) => [n.midi, n.hand])).toEqual([
      [72, 'right'],
      [48, 'left'],
    ])
  })

  const hands = (right: HandAudio, left: HandAudio, rv = 1, lv = 1) => ({
    right: { volume: rv, audio: right },
    left: { volume: lv, audio: left },
  })

  it('applies master and per-hand volume with mute and solo', () => {
    const { output, scheduler } = setup()
    scheduler.setSettings(settings({ master: 0.5, hands: hands('on', 'on', 0.7, 0.4) }))
    expect(output.gains).toMatchObject({ master: 0.5, right: 0.7, left: 0.4 })
    scheduler.setSettings(settings({ hands: hands('on', 'muted') }))
    expect(output.gains).toMatchObject({ right: 1, left: 0 })
    scheduler.setSettings(settings({ hands: hands('on', 'solo', 0.5, 0.9) }))
    expect(output.gains).toMatchObject({ right: 0, left: 0.9 })
  })

  it('sets the pre-roll gain from the transport mode: 0 when muted, the quiet level when quiet', () => {
    const { transport, output, scheduler } = setup()
    expect(output.gains?.preRoll).toBe(0)
    transport.setPreRoll({ beats: 2, mode: 'quiet' })
    expect(output.gains?.preRoll).toBe(0.25)
    scheduler.setSettings(settings({ quietLevel: 0.4 }))
    expect(output.gains?.preRoll).toBe(0.4)
    transport.setPreRoll({ beats: 2, mode: 'muted' })
    expect(output.gains?.preRoll).toBe(0)
  })
})

describe('AudioScheduler — metronome', () => {
  const clicksFor = (mode: MetronomeMode) => {
    const { transport, output, scheduler, run } = setup(NOTES, 0.1)
    scheduler.setSettings(settings({ metronome: { mode, volume: 0.5 } }))
    transport.setPreRoll({ beats: 2, mode: 'muted' })
    transport.seekToBar(2)
    transport.play() // pre-roll beats at 0 and 0.5 s (bar 1 beats 3–4), bar 2 from 1 s
    run(2.05)
    return output.clicks.map((c) => `${(c.time - T0).toFixed(2)}${c.accent ? '!' : ''}`)
  }

  it('is silent when off', () => {
    expect(clicksFor('off')).toEqual([])
  })

  it('clicks only during the pre-roll in preRoll mode', () => {
    expect(clicksFor('preRoll')).toEqual(['0.00', '0.50'])
  })

  it('clicks every beat in always mode, accenting downbeats', () => {
    expect(clicksFor('always')).toEqual(['0.00', '0.50', '1.00!', '1.50', '2.00'])
  })

  it('sets the metronome gain from its own volume', () => {
    const { output, scheduler } = setup()
    scheduler.setSettings(settings({ metronome: { mode: 'always', volume: 0.3 } }))
    expect(output.gains?.metronome).toBe(0.3)
  })
})

/** Sixteenths (0.125 s apart) on alternate hands over 8 bars: dense enough to see drops. */
const SIXTEENTHS: HandNote[] = Array.from({ length: 128 }, (_, i) =>
  note(60 + (i % 12), i * 120, i * 120 + 100, i % 2 === 0 ? 'right' : 'left'),
)

describe.each([0.1, 0.6])(
  'AudioScheduler — controls at a look-ahead of %s s (milestone 11 Phase 4)',
  (lookahead) => {
    /** Sound queued before `act` and due after it that `act` left queued. */
    const leftOver = (output: RecordingOutput, now: number, act: () => void) => {
      const before = new Set([...output.notes, ...output.clicks])
      act()
      return [...output.notes, ...output.clicks].filter((n) => before.has(n) && n.time >= now)
        .length
    }
    const playing = () => {
      const s = setup(SIXTEENTHS, lookahead)
      s.scheduler.setSettings(settings({ metronome: { mode: 'always', volume: 0.5 } }))
      s.transport.play()
      s.run(1.05)
      return s
    }

    it.each([
      ['seek', (t: Transport) => t.seekToBar(3)],
      ['pause', (t: Transport) => t.pause()],
      ['stop', (t: Transport) => t.stop()],
      ['tempo', (t: Transport) => t.setTempoPercent(80)],
      ['loop set', (t: Transport) => t.setLoop({ startBar: 1, endBar: 1 })],
      ['pre-roll', (t: Transport) => t.setPreRoll({ beats: 2, mode: 'quiet' })],
    ])('%s leaves nothing from before it queued', (_, act) => {
      const { transport, output, clock } = playing()
      expect(output.notes.filter((n) => n.time >= clock.now()).length).toBeGreaterThan(0)
      expect(leftOver(output, clock.now(), () => act(transport))).toBe(0)
    })

    it('a metronome change re-plans the clicks at once', () => {
      const { output, scheduler, clock } = playing()
      expect(
        leftOver(output, clock.now(), () =>
          scheduler.setSettings(settings({ metronome: { mode: 'off', volume: 0.5 } })),
        ),
      ).toBe(0)
      expect(output.clicks.filter((c) => c.time >= clock.now())).toEqual([])
    })

    it('mute, solo and volume change the gains at once, whatever is queued', () => {
      const { output, scheduler } = playing()
      scheduler.setSettings(
        settings({
          master: 0.5,
          hands: { right: { volume: 1, audio: 'muted' }, left: { volume: 1, audio: 'on' } },
        }),
      )
      expect(output.gains).toMatchObject({ master: 0.5, right: 0 })
    })

    it('queues the first note after a seek or play in the same call', () => {
      const { transport, output, clock } = playing()
      transport.seekToBar(2)
      expect(output.notes.some((n) => Math.abs(n.time - clock.now()) < 1e-9)).toBe(true)
      transport.pause()
      transport.play()
      expect(output.notes.filter((n) => n.time >= clock.now()).length).toBeGreaterThan(0)
    })

    it('plays every note exactly once across re-plans (loop, metronome, a looped wrap)', () => {
      const { transport, output, scheduler, run } = playing()
      transport.setLoop({ startBar: 1, endBar: 2 })
      run(0.5)
      scheduler.setSettings(settings({ metronome: { mode: 'off', volume: 0.5 } }))
      run(0.5)
      transport.setLoop(null)
      run(6)
      const times = output.audible.map((n) => `${n.midi}@${n.time.toFixed(6)}`)
      expect(new Set(times).size).toBe(times.length)
      // Song order with no gaps: the sixteenths, plus bars 1-2's repeat while looping.
      const span = output.audible.map((n) => n.time)
      for (let i = 1; i < span.length; i++) {
        expect((span[i] ?? 0) - (span[i - 1] ?? 0)).toBeLessThan(0.125 + 1e-9)
      }
    })

    it(`a 200 ms stall finds its notes queued ${lookahead >= 0.3 ? '(none dropped or late)' : '(some dropped: the old look-ahead)'}`, () => {
      const { clock, transport, output, ticker, scheduler, run } = setup(SIXTEENTHS, lookahead)
      transport.play()
      run(1)
      const handed: { time: number; at: number }[] = []
      const playNote = output.playNote.bind(output)
      output.playNote = (n) => {
        handed.push({ time: n.time, at: clock.now() })
        playNote(n)
      }
      clock.advance(0.2)
      ticker.tick()
      run(1)
      const late = handed.filter((h) => h.at > h.time + 0.005).length
      // At 100 ms the queue ends at 1.1 s and the stale line is 1.15 s: the 1.125 s note is lost.
      expect({ dropped: scheduler.droppedNotes, late }).toEqual(
        lookahead >= 0.3 ? { dropped: 0, late: 0 } : { dropped: 1, late: 0 },
      )
    })

    it('a stall across a loop wrap drops the right notes and plays on from the loop start', () => {
      const { clock, transport, output, ticker, scheduler, run } = setup(SIXTEENTHS, lookahead)
      transport.setLoop({ startBar: 1, endBar: 1 }) // 0–2 s, sixteenths 0.125 s apart
      transport.play()
      run(1)
      const queued = output.notes.length
      clock.advance(1.1 - (lookahead - 0.6)) // the queue runs out before the wrap at 2 s
      ticker.tick() // update() wraps at 2 s, then the queue is planned from where it stopped
      const stale = clock.now() - 0.05 - T0
      const queueEnd = 1 + lookahead
      // Dropped: the loop pass's last notes after the queue's end, and the next pass's up to the
      // stale line; never notes from before the loop start.
      const ended = Math.floor((2 - 1e-9) / 0.125) - Math.ceil(queueEnd / 0.125 - 1e-9) + 1
      const next = Math.floor((stale - 2) / 0.125 - 1e-9) + 1
      expect(scheduler.droppedNotes).toBe(ended + next)
      const after = output.notes.slice(queued).sort((x, y) => x.time - y.time)
      expect(after[0]?.midi).toBe(60 + next)
      expect((after[0]?.time ?? 0) - T0).toBeCloseTo(2 + next * 0.125, 9)
    })

    it('a stall longer than the look-ahead drops only the overdue notes, and plays on', () => {
      const { clock, transport, output, ticker, scheduler, run } = setup(SIXTEENTHS, lookahead)
      transport.play()
      run(1)
      // Queued up to 1 s + the look-ahead. A stall 0.3 s longer puts the stale line 0.25 s past
      // that: the two sixteenths in between are dropped, nothing else.
      clock.advance(lookahead + 0.3)
      ticker.tick()
      expect(scheduler.droppedNotes).toBe(2)
      run(0.5)
      expect(scheduler.droppedNotes).toBe(2)
      expect(output.notes.some((n) => n.time > clock.now())).toBe(true)
    })
  },
)
