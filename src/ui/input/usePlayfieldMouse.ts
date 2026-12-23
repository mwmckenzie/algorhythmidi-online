import { onBeforeUnmount, onMounted, type Ref } from 'vue'

import { mouseBinding, mouseInputOfButton, worksAnywhere } from '@/core/commands/mouseBindings'
import type { MouseInput } from '@/core/commands/MouseInput'
import { isBound } from '@/core/commands/shortcutBindings'
import { wheelInput, WheelNotches } from '@/core/commands/WheelNotches'

import { useSettingsStore } from '../stores/settingsStore'
import { layers } from './layers'
import { pressMouseInput } from './pressMouseInput'

/**
 * The wheel and the left, middle and right buttons over the playfield (brief decision 83): a
 * bound one does its command and nothing else there (no scrolling or zooming, no context menu).
 * Only on the canvas itself, so panels, menus and the HUD's controls keep theirs.
 */
export function usePlayfieldMouse(canvas: Readonly<Ref<HTMLCanvasElement | null>>): void {
  const settings = useSettingsStore()
  const notches = new WheelNotches()
  /** The press came from a mouse: a tap on a touch screen also sends mouse events. */
  let fromMouse = false
  /** The right press was a command's: the menu that follows its release isn't wanted. */
  let rightTaken = false
  /** The press only closes an open menu or popover. */
  let closesPopup = false

  const bound = (input: MouseInput, event: MouseEvent) =>
    isBound(settings.bindings, mouseBinding(input, event))

  function onWheel(event: WheelEvent): void {
    const input = wheelInput(event)
    if (input === null || !bound(input, event)) return
    event.preventDefault()
    const steps = notches.push(event, event.timeStamp)
    for (let i = 0; i < steps; i++) pressMouseInput(input, event)
  }

  function onPointerDown(event: PointerEvent): void {
    fromMouse = event.pointerType === 'mouse'
    closesPopup = layers.popupOpen()
  }

  function onMouseDown(event: MouseEvent): void {
    const input = mouseInputOfButton(event.button)
    if (input === null || worksAnywhere(input) || !fromMouse || !bound(input, event)) return
    if (input === 'right') rightTaken = true
    // The middle button's own scrolling; a left press still takes focus off a control.
    if (input !== 'left') event.preventDefault()
    if (!closesPopup) pressMouseInput(input, event)
  }

  /**
   * On the document: it comes with the button's release (Windows), when the command may have opened
   * a page over the playfield, or Shift may be up again.
   */
  function onContextMenu(event: MouseEvent): void {
    // The keyboard's menu key sends it too, without the right button.
    if (event.button !== 2 || !rightTaken) return
    rightTaken = false
    event.preventDefault()
  }

  const onAnyPress = (event: MouseEvent) => {
    if (event.button === 2) rightTaken = false
  }

  onMounted(() => {
    const el = canvas.value
    el?.addEventListener('wheel', onWheel, { passive: false })
    el?.addEventListener('pointerdown', onPointerDown)
    el?.addEventListener('mousedown', onMouseDown)
    document.addEventListener('mousedown', onAnyPress, true)
    document.addEventListener('contextmenu', onContextMenu, true)
    onBeforeUnmount(() => {
      el?.removeEventListener('wheel', onWheel)
      el?.removeEventListener('pointerdown', onPointerDown)
      el?.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('mousedown', onAnyPress, true)
      document.removeEventListener('contextmenu', onContextMenu, true)
    })
  })
}
