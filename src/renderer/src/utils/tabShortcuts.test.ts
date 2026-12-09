import { describe, expect, it } from 'vitest'
import { tabShortcutOf } from './tabShortcuts'

const key = (
  name: string,
  modifiers: { ctrl?: boolean; shift?: boolean; alt?: boolean; meta?: boolean } = {}
): Parameters<typeof tabShortcutOf>[0] => ({
  key: name,
  ctrlKey: modifiers.ctrl ?? false,
  shiftKey: modifiers.shift ?? false,
  altKey: modifiers.alt ?? false,
  metaKey: modifiers.meta ?? false
})

describe('tabShortcutOf', () => {
  it('closes the active tab with Ctrl+W', () => {
    expect(tabShortcutOf(key('w', { ctrl: true }))).toBe('closeTab')
    // Caps Lock on
    expect(tabShortcutOf(key('W', { ctrl: true }))).toBe('closeTab')
  })

  it('restores a closed tab with Ctrl+Shift+T', () => {
    expect(tabShortcutOf(key('T', { ctrl: true, shift: true }))).toBe('restoreClosedTab')
    expect(tabShortcutOf(key('t', { ctrl: true, shift: true }))).toBe('restoreClosedTab')
  })

  it('leaves the keys alone without Ctrl', () => {
    expect(tabShortcutOf(key('w'))).toBeNull()
    expect(tabShortcutOf(key('T', { shift: true }))).toBeNull()
  })

  it('leaves other combinations alone', () => {
    expect(tabShortcutOf(key('W', { ctrl: true, shift: true }))).toBeNull()
    expect(tabShortcutOf(key('t', { ctrl: true }))).toBeNull()
    expect(tabShortcutOf(key('w', { ctrl: true, alt: true }))).toBeNull()
    expect(tabShortcutOf(key('w', { ctrl: true, meta: true }))).toBeNull()
    expect(tabShortcutOf(key('r', { ctrl: true }))).toBeNull()
  })
})
