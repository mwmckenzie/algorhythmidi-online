import type { Binding } from '@/core/commands/Binding'
import { bindingFromEvent } from '@/core/commands/keyBindings'
import { mouseBinding, mouseInputOfButton } from '@/core/commands/mouseBindings'
import { wheelInput } from '@/core/commands/WheelNotches'

/** What the recorded input may still send once it's recorded: its release, its repeats. */
const SETTLE_MS = 400

const EVENTS = [
  'keydown',
  'keypress',
  'keyup',
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'wheel',
] as const

const NEW_INPUT: ReadonlySet<string> = new Set(['keydown', 'pointerdown', 'wheel'])

/**
 * Takes the next key press, mouse button or wheel turn for a shortcut (brief decision 84). Until
 * it has one, every input stops here, before the page or the browser acts on it: no scrolling, no
 * focus moves, no buttons pressed, no Back or Forward, no context menu. What the recorded input
 * sends after that (the key's release, the click after the press, the next notches of a dial)
 * stops here too, until it has been quiet for a moment. Escape cancels, and so does a tap on a touch screen, which is no mouse input.
 */
export class InputRecorder {
  private recording = false
  /** What was recorded, while its last events may still come. */
  private settling: 'wheel' | { readonly key: string } | { readonly button: number } | null = null
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly on: {
      readonly input: (binding: Binding) => void
      readonly cancel: () => void
      /** The Cancel button: a left click on it is a click. */
      readonly isCancel: (target: EventTarget | null) => boolean
    },
  ) {}

  start(): void {
    this.listen(false)
    this.recording = true
    this.settling = null
    this.listen(true)
  }

  /** Stops at once; `start` can follow. */
  stop(): void {
    this.recording = false
    if (this.settling === null) this.listen(false)
  }

  private listen(on: boolean): void {
    clearTimeout(this.timer)
    for (const type of EVENTS) {
      if (on) window.addEventListener(type, this.handle, { capture: true, passive: false })
      else window.removeEventListener(type, this.handle, { capture: true })
    }
  }

  private settle(what: NonNullable<InputRecorder['settling']>): void {
    this.recording = false
    this.settling = what
    this.settleSoon()
  }

  /** Over when the input has been quiet for a moment. */
  private settleSoon(): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.settling = null
      if (!this.recording) this.listen(false)
    }, SETTLE_MS)
  }

  private readonly handle = (event: Event): void => {
    // The app's own events (a mouse shortcut travelling as a key) aren't input.
    if (!event.isTrusted) return
    if (!this.recording) {
      if (this.isRest(event)) {
        swallow(event)
        this.settleSoon()
      } else if (NEW_INPUT.has(event.type)) {
        // Something else: the recorded input is over.
        this.settling = null
        this.listen(false)
      }
      return
    }
    if (
      event instanceof PointerEvent &&
      event.type === 'pointerdown' &&
      event.pointerType !== 'mouse'
    ) {
      this.stop()
      this.on.cancel()
      return
    }
    if (
      event instanceof MouseEvent &&
      !(event instanceof WheelEvent) &&
      event.button === 0 &&
      this.on.isCancel(event.target)
    ) {
      // Focus stays on the chip until the click itself cancels.
      if (event.type === 'mousedown') event.preventDefault()
      return
    }
    swallow(event)
    if (event instanceof KeyboardEvent) this.onKey(event)
    else if (event instanceof WheelEvent) this.onWheel(event)
    else if (event instanceof MouseEvent && event.type === 'mousedown') this.onButton(event)
  }

  private onKey(event: KeyboardEvent): void {
    // A key held since before the recording repeats, and isn't a press.
    if (event.type !== 'keydown' || event.repeat) return
    if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      this.settle({ key: event.code })
      this.on.cancel()
      return
    }
    const binding = bindingFromEvent(event)
    // A modifier on its own: keep waiting.
    if (binding === null) return
    this.settle({ key: event.code })
    this.on.input(binding)
  }

  private onWheel(event: WheelEvent): void {
    const input = wheelInput(event)
    if (input === null) return
    this.settle('wheel')
    this.on.input(mouseBinding(input, event))
  }

  private onButton(event: MouseEvent): void {
    const input = mouseInputOfButton(event.button)
    if (input === null) return
    this.settle({ button: event.button })
    this.on.input(mouseBinding(input, event))
  }

  /** Whether this event still belongs to the input just recorded. */
  private isRest(event: Event): boolean {
    const what = this.settling
    if (what === null) return false
    if (what === 'wheel') return event instanceof WheelEvent
    if ('key' in what) return event instanceof KeyboardEvent && event.code === what.key
    if (!(event instanceof MouseEvent) || event instanceof WheelEvent) return false
    // A new left press is for the page: a Replace button, say.
    if (event.type === 'pointerdown' && event.button === 0) return false
    return event.button === what.button
  }
}

function swallow(event: Event): void {
  // Cancelling a pointerdown would drop the mousedown after it, which is what we record.
  if (event.type !== 'pointerdown') event.preventDefault()
  event.stopImmediatePropagation()
}
