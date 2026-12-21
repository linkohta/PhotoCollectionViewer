// What a click on a tab does, as in Firefox: shows the tab, adds it to the
// selected ones (or takes it out), or selects every tab from the active one to
// it. Named after the actions of tabsReducer.
export type TabClick = 'select' | 'toggleSelected' | 'selectRange'

export const tabClickOf = (event: Pick<MouseEvent, 'ctrlKey' | 'shiftKey'>): TabClick => {
  if (event.shiftKey) return 'selectRange'
  return event.ctrlKey ? 'toggleSelected' : 'select'
}
