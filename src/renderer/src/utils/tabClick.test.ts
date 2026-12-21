import { describe, expect, it } from 'vitest'
import { tabClickOf } from './tabClick'

describe('tabClickOf', () => {
  it('shows the tab, toggles it with Ctrl and selects a range with Shift', () => {
    expect(tabClickOf({ ctrlKey: false, shiftKey: false })).toBe('select')
    expect(tabClickOf({ ctrlKey: true, shiftKey: false })).toBe('toggleSelected')
    expect(tabClickOf({ ctrlKey: false, shiftKey: true })).toBe('selectRange')
    expect(tabClickOf({ ctrlKey: true, shiftKey: true })).toBe('selectRange')
  })
})
