// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { applyShortcutEdit } from './applyShortcutEdit'
import { formatBinding } from './formatBinding'
import { charKey, sameBinding } from './keyBindings'
import { mouseBinding, mouseCode, mouseInputOfButton, scopeRefusal } from './mouseBindings'
import { readShortcutOverrides } from './readShortcutOverrides'
import { reservedReason } from './reservedKeys'
import { commandForEvent, effectiveBindings, findConflicts, isBound } from './shortcutBindings'

const NONE = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }
const as = (input: Parameters<typeof mouseCode>[0], mods = {}) => ({
  key: mouseCode(input),
  code: mouseCode(input),
  ...NONE,
  ...mods,
})

describe('mouse bindings', () => {
  it('are written readably, modifiers first', () => {
    expect(formatBinding(mouseBinding('back'))).toBe('Mouse Back')
    expect(formatBinding(mouseBinding('wheelUp'))).toBe('Wheel up')
    expect(formatBinding(mouseBinding('wheelDown', { shiftKey: true }))).toBe('Shift + Wheel down')
    expect(formatBinding(mouseBinding('right', { ctrlKey: true, altKey: true }))).toBe(
      'Ctrl + Alt + Right click',
    )
  })

  it('know the five buttons', () => {
    expect([0, 1, 2, 3, 4, 5].map(mouseInputOfButton)).toEqual([
      'left',
      'middle',
      'right',
      'back',
      'forward',
      null,
    ])
  })

  it('run their command with exactly their modifiers', () => {
    const bindings = effectiveBindings({
      tempoUp: [mouseBinding('wheelUp')],
      nextBar: [mouseBinding('wheelUp', { shiftKey: true })],
    })
    expect(commandForEvent(bindings, 'player', as('wheelUp'))).toBe('tempoUp')
    expect(commandForEvent(bindings, 'player', as('wheelUp', { shiftKey: true }))).toBe('nextBar')
    expect(commandForEvent(bindings, 'player', as('wheelUp', { altKey: true }))).toBeNull()
    expect(commandForEvent(bindings, 'player', as('wheelDown'))).toBeNull()
    expect(isBound(bindings, mouseBinding('wheelUp'))).toBe(true)
    expect(isBound(bindings, mouseBinding('wheelDown'))).toBe(false)
  })

  it('conflict with the same input only, and never with a key', () => {
    const bindings = effectiveBindings({ tempoUp: [mouseBinding('back')] })
    expect(findConflicts(bindings, mouseBinding('back'), 'player', 'stop')).toEqual(['tempoUp'])
    expect(findConflicts(bindings, mouseBinding('forward'), 'player', 'stop')).toEqual([])
    expect(sameBinding(mouseBinding('back'), charKey('b'))).toBe(false)
    expect(sameBinding(charKey('b'), mouseBinding('back'))).toBe(false)
  })

  it('are refused, with the reason, where there is no playfield; side buttons never', () => {
    for (const scope of ['lists', 'tabs', 'app', 'dialogs'] as const) {
      expect(scopeRefusal(mouseBinding('wheelUp'), scope)).toBe(
        'Wheel up works over the playfield only: not for this command',
      )
      expect(scopeRefusal(mouseBinding('left'), scope)).not.toBeNull()
      expect(scopeRefusal(mouseBinding('back'), scope)).toBeNull()
      expect(scopeRefusal(charKey('b'), scope)).toBeNull()
    }
    expect(scopeRefusal(mouseBinding('wheelUp'), 'player')).toBeNull()
    expect(reservedReason(mouseBinding('back'))).toBeNull()
  })

  it('are stored and read back; unknown and misplaced ones are dropped', () => {
    const { overrides } = applyShortcutEdit(
      {},
      { type: 'set', id: 'tempoUp', index: 1, binding: mouseBinding('wheelUp', { altKey: true }) },
    )
    expect(readShortcutOverrides(JSON.parse(JSON.stringify(overrides)))).toEqual(overrides)
    expect(
      readShortcutOverrides({
        tempoUp: [{ kind: 'mouse', input: 'toString' }, { kind: 'mouse' }],
        listNext: [mouseBinding('wheelDown'), mouseBinding('forward')],
      }),
    ).toEqual({ tempoUp: [], listNext: [mouseBinding('forward')] })
  })
})
