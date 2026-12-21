export type TabShortcut = 'closeTab' | 'restoreClosedTab'

type ShortcutKeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>

// The tab keys, as in web browsers: Ctrl+W closes the selected tabs (just the active
// one, unless more were selected) and
// Ctrl+Shift+T brings back the last closed one. The app must stop the default
// of both: unhandled, Ctrl+W reaches Electron's default menu, whose "Close"
// closes the window - and with it the whole app.
export function tabShortcutOf(event: ShortcutKeyEvent): TabShortcut | null {
  if (!event.ctrlKey || event.altKey || event.metaKey) return null
  const key = event.key.toLowerCase()
  if (key === 'w' && !event.shiftKey) return 'closeTab'
  if (key === 't' && event.shiftKey) return 'restoreClosedTab'
  return null
}
