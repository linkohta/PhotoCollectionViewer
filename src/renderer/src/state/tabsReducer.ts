import type { ClosedTab, TabGroup, TabGroupSnapshot } from '../../../shared/types'
import type { TabState, TabUpdater } from '../types/tab'
import { closeGroup, closeTabs, readSavedGroups, restoreClosedGroup, saveGroup } from './closedTabs'
import {
  addTabsToGroup,
  createGroupOf,
  insertTab,
  removeTabsFromGroup,
  restoreGroups,
  ungroupTabs,
  updateGroup,
  type TabGroupChanges,
  type TabLayout
} from './tabGroups'
import { moveGroup, moveTabs, type GroupDropTarget, type TabDropTarget } from './tabMoves'
import { selectRange, settleSelection, toggleSelected } from './tabSelection'

export interface TabsState {
  tabs: TabState[]
  // The groups the tabs are in (see tabGroups.ts for the rules they keep).
  groups: TabGroup[]
  activeTabId: string
  // The tabs selected along with the active one, the last selected one last
  // (see tabSelection.ts). Not saved in the session.
  alsoSelected: string[]
  // Most recently closed first, brought back by Ctrl+Shift+T (see
  // closedTabs.ts).
  closedTabs: ClosedTab[]
  // Groups closed with 「グループを保存して閉じる」, newest first.
  savedGroups: TabGroupSnapshot[]
}

// The reducer must stay pure - React runs it twice in development
// (StrictMode) - so anything new, such as a tab with a fresh random id, comes
// in with the action instead of being made here. tabIds are in the order of the
// tab bar.
export type TabsAction =
  | SelectionAction
  | { type: 'update'; tabId: string; updater: TabUpdater }
  // Goes to the end of its group (tab.groupId) if that exists, or else to the
  // end of the tab bar.
  | { type: 'add'; tab: TabState }
  // Leaves only this tab selected.
  | { type: 'select'; tabId: string }
  // Dragged and dropped. newGroupId names the group made by dropping them
  // onto a tab outside any group.
  | { type: 'moveTabs'; tabIds: readonly string[]; target: TabDropTarget; newGroupId: string }
  | { type: 'moveGroup'; groupId: string; target: GroupDropTarget }
  // replacement takes the place of the last tab, so there is always one.
  | { type: 'close'; tabIds: readonly string[]; replacement: TabState }
  | { type: 'closeGroup'; groupId: string; replacement: TabState }
  | { type: 'forgetClosedTab'; entry: ClosedTab }
  | { type: 'saveGroup'; groupId: string; replacement: TabState }
  // Opened again or deleted from the sidebar.
  | { type: 'forgetSavedGroup'; entry: TabGroupSnapshot }
  // A closed or saved group brought back: the group as it was kept, and its
  // tabs rebuilt. newGroupId is used if its old id has been taken meanwhile.
  | { type: 'restoreGroup'; group: unknown; tabs: TabState[]; newGroupId: string }
  | { type: 'createGroup'; tabIds: readonly string[]; groupId: string }
  | { type: 'addTabsToGroup'; tabIds: readonly string[]; groupId: string }
  | { type: 'removeTabsFromGroup'; tabIds: readonly string[] }
  | { type: 'updateGroup'; groupId: string; changes: TabGroupChanges }
  | { type: 'toggleGroupCollapsed'; groupId: string }
  | { type: 'ungroup'; groupId: string }
  // From the saved session. With no tabs to restore, the current ones stay.
  | {
      type: 'restoreSession'
      tabs: TabState[]
      activeTabIndex: number
      closedTabs: ClosedTab[]
      // As saved: restoring checks them.
      groups: readonly unknown[]
      savedGroups: readonly unknown[]
    }

// Ctrl+click and Shift+click on a tab.
type SelectionAction =
  { type: 'toggleSelected'; tabId: string } | { type: 'selectRange'; tabId: string }

export function initialTabsState(tab: TabState): TabsState {
  return {
    tabs: [tab],
    groups: [],
    activeTabId: tab.id,
    alsoSelected: [],
    closedTabs: [],
    savedGroups: []
  }
}

const withLayout = (state: TabsState, { tabs, groups }: TabLayout): TabsState =>
  tabs === state.tabs && groups === state.groups ? state : { ...state, tabs, groups }

const restoreSession = (
  state: TabsState,
  action: Extract<TabsAction, { type: 'restoreSession' }>
): TabsState => {
  const closed = {
    closedTabs: action.closedTabs,
    savedGroups: readSavedGroups(action.savedGroups)
  }
  if (action.tabs.length === 0) return { ...state, ...closed }
  const { tabs, groups } = restoreGroups(action.tabs, action.groups)
  const activeIndex = Math.min(Math.max(action.activeTabIndex, 0), tabs.length - 1)
  return {
    tabs,
    groups,
    activeTabId: tabs[activeIndex]!.id,
    alsoSelected: [],
    ...closed
  }
}

export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case 'toggleSelected':
      return toggleSelected(state, action.tabId)
    case 'selectRange':
      return selectRange(state, action.tabId)
    default:
      return settleSelection(state, applyAction(state, action))
  }
}

function applyAction(state: TabsState, action: Exclude<TabsAction, SelectionAction>): TabsState {
  switch (action.type) {
    case 'update':
      return {
        ...state,
        tabs: state.tabs.map((tab) => (tab.id === action.tabId ? action.updater(tab) : tab))
      }
    case 'add':
      return { ...withLayout(state, insertTab(state, action.tab)), activeTabId: action.tab.id }
    case 'select':
      return { ...state, activeTabId: action.tabId, alsoSelected: [] }
    case 'moveTabs':
      return withLayout(state, moveTabs(state, action.tabIds, action.target, action.newGroupId))
    case 'moveGroup':
      return withLayout(state, moveGroup(state, action.groupId, action.target))
    case 'close':
      return closeTabs(state, action.tabIds, action.replacement)
    case 'closeGroup':
      return closeGroup(state, action.groupId, action.replacement)
    case 'forgetClosedTab':
      return {
        ...state,
        closedTabs: state.closedTabs.filter((entry) => entry !== action.entry)
      }
    case 'saveGroup':
      return saveGroup(state, action.groupId, action.replacement)
    case 'forgetSavedGroup':
      return {
        ...state,
        savedGroups: state.savedGroups.filter((entry) => entry !== action.entry)
      }
    case 'restoreGroup':
      return restoreClosedGroup(state, action.group, action.tabs, action.newGroupId)
    case 'createGroup':
      return withLayout(state, createGroupOf(state, action.tabIds, action.groupId))
    case 'addTabsToGroup':
      return withLayout(state, addTabsToGroup(state, action.tabIds, action.groupId))
    case 'removeTabsFromGroup':
      return withLayout(state, removeTabsFromGroup(state, action.tabIds))
    case 'updateGroup':
      return {
        ...state,
        groups: updateGroup(state.groups, action.groupId, (group) => ({
          ...group,
          ...action.changes
        }))
      }
    case 'toggleGroupCollapsed':
      return {
        ...state,
        groups: updateGroup(state.groups, action.groupId, (group) => ({
          ...group,
          collapsed: !group.collapsed
        }))
      }
    case 'ungroup':
      return withLayout(state, ungroupTabs(state, action.groupId))
    case 'restoreSession':
      return restoreSession(state, action)
  }
}
