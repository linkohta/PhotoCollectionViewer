import type { TabState } from '../types/tab'
import { isInCollapsedGroup } from './tabGroups'
import type { TabsState } from './tabsReducer'

// Selecting several tabs at once, as in Firefox. The active tab is always one
// of the selected ones, so the state only keeps the others (alsoSelected):
// empty, it means that just the active tab is selected.

// In the order of the tab bar.
export const selectedTabs = ({
  tabs,
  activeTabId,
  alsoSelected
}: Pick<TabsState, 'tabs' | 'activeTabId' | 'alsoSelected'>): TabState[] =>
  tabs.filter((tab) => tab.id === activeTabId || alsoSelected.includes(tab.id))

// What closing, grouping or dragging a tab applies to: every selected tab when
// it is one of them, or else just that tab.
export const tabIdsActedOn = (selectedTabIds: readonly string[], tabId: string): string[] =>
  selectedTabIds.includes(tabId) ? [...selectedTabIds] : [tabId]

// Ctrl+click. Taking the active tab out activates the one selected last; when
// it is the only one selected, it stays.
export const toggleSelected = (state: TabsState, tabId: string): TabsState => {
  const { alsoSelected } = state
  if (tabId === state.activeTabId) {
    const next = alsoSelected.at(-1)
    return next === undefined
      ? state
      : { ...state, activeTabId: next, alsoSelected: alsoSelected.slice(0, -1) }
  }
  if (alsoSelected.includes(tabId)) {
    return { ...state, alsoSelected: alsoSelected.filter((id) => id !== tabId) }
  }
  if (!state.tabs.some((tab) => tab.id === tabId)) return state
  return { ...state, alsoSelected: [...alsoSelected, tabId] }
}

// Shift+click: everything from the active tab to that one, instead of what was
// selected before. Tabs hidden in collapsed groups are passed over, so that
// nothing out of sight is closed or moved along.
export const selectRange = (state: TabsState, tabId: string): TabsState => {
  const active = state.tabs.findIndex((tab) => tab.id === state.activeTabId)
  const target = state.tabs.findIndex((tab) => tab.id === tabId)
  if (active === -1 || target === -1) return state

  const range = state.tabs.slice(Math.min(active, target), Math.max(active, target) + 1)
  return {
    ...state,
    alsoSelected: range
      .filter((tab) => tab.id !== state.activeTabId && !isInCollapsedGroup(tab, state.groups))
      .map((tab) => tab.id)
  }
}

// What stays selected after any other change: nothing but the active tab once
// another one is activated, and no tab that was closed or is now hidden in a
// collapsed group.
export const settleSelection = (previous: TabsState, next: TabsState): TabsState => {
  if (next.alsoSelected.length === 0) return next
  if (next.activeTabId !== previous.activeTabId) return { ...next, alsoSelected: [] }

  const alsoSelected = next.alsoSelected.filter((id) => {
    const tab = next.tabs.find((candidate) => candidate.id === id)
    return tab !== undefined && !isInCollapsedGroup(tab, next.groups)
  })
  return alsoSelected.length === next.alsoSelected.length ? next : { ...next, alsoSelected }
}
