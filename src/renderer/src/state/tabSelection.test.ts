import { describe, expect, it } from 'vitest'
import type { TabGroup } from '../../../shared/types'
import { createEmptyTab, type TabState } from '../types/tab'
import { selectedTabs, tabIdsActedOn } from './tabSelection'
import { initialTabsState, tabsReducer, type TabsAction, type TabsState } from './tabsReducer'

// Each tab's id is its title. All show a folder, so closing them is remembered.
const tabOf = (id: string, groupId: string | null = null): TabState => ({
  ...createEmptyTab(groupId),
  id,
  title: id,
  rootFolderPath: `C:\\Photos\\${id}`
})

const groupOf = (collapsed: boolean): TabGroup => ({ id: 'G', name: 'G', color: 'blue', collapsed })

// a, G:[b c], d, e - a active.
const sample = (alsoSelected: string[] = [], collapsed = false): TabsState => ({
  ...initialTabsState(tabOf('a')),
  tabs: [tabOf('a'), tabOf('b', 'G'), tabOf('c', 'G'), tabOf('d'), tabOf('e')],
  groups: [groupOf(collapsed)],
  alsoSelected
})

const run = (state: TabsState, ...actions: TabsAction[]): TabsState =>
  actions.reduce(tabsReducer, state)

const toggle = (tabId: string): TabsAction => ({ type: 'toggleSelected', tabId })
const range = (tabId: string): TabsAction => ({ type: 'selectRange', tabId })

// "a* d" - the selected tabs, the active one marked.
const selection = (state: TabsState): string =>
  selectedTabs(state)
    .map((tab) => (tab.id === state.activeTabId ? `${tab.id}*` : tab.id))
    .join(' ')

// "a G:b" - every tab with its group.
const layout = (state: TabsState): string =>
  state.tabs.map((tab) => (tab.groupId ? `${tab.groupId}:${tab.id}` : tab.id)).join(' ')

describe('toggleSelected', () => {
  it('adds a tab, keeping the active one, and takes it out again', () => {
    const added = run(sample(), toggle('d'), toggle('b'))

    expect(selection(added)).toBe('a* b d')
    expect(selection(run(added, toggle('d')))).toBe('a* b')
  })

  it('activates the tab selected last when the active one is taken out', () => {
    expect(selection(run(sample(['d', 'b']), toggle('a')))).toBe('b* d')
  })

  it('leaves the state alone for the only selected tab or an unknown one', () => {
    const state = sample()

    expect(run(state, toggle('a'))).toBe(state)
    expect(run(state, toggle('x'))).toBe(state)
  })
})

describe('selectRange', () => {
  it('selects from the active tab in either direction, instead of the old selection', () => {
    expect(selection(run(sample(['e']), range('c')))).toBe('a* b c')
    expect(selection(run({ ...sample(), activeTabId: 'd' }, range('b')))).toBe('b c d*')
    expect(selection(run(sample(['e']), range('a')))).toBe('a*')
  })

  it('passes over the tabs hidden in a collapsed group', () => {
    expect(selection(run(sample([], true), range('d')))).toBe('a* d')
  })
})

describe('the selection after other changes', () => {
  it('is only the active tab once a tab is activated or added', () => {
    expect(selection(run(sample(['b', 'd']), { type: 'select', tabId: 'a' }))).toBe('a*')
    expect(selection(run(sample(['b', 'd']), { type: 'select', tabId: 'd' }))).toBe('d*')
    expect(selection(run(sample(['b', 'd']), { type: 'add', tab: tabOf('x') }))).toBe('x*')
  })

  it('loses the tabs hidden by collapsing their group', () => {
    const state = run(sample(['b', 'd']), { type: 'toggleGroupCollapsed', groupId: 'G' })

    expect(selection(state)).toBe('a* d')
  })

  it('stays when another tab is closed', () => {
    const replacement = createEmptyTab()

    expect(selection(run(sample(['b', 'd']), { type: 'close', tabIds: ['c'], replacement }))).toBe(
      'a* b d'
    )
  })
})

describe('tabIdsActedOn', () => {
  it('is every selected tab for one of them, and just the tab for any other', () => {
    expect(tabIdsActedOn(['a', 'b'], 'b')).toEqual(['a', 'b'])
    expect(tabIdsActedOn(['a', 'b'], 'c')).toEqual(['c'])
  })
})

describe('changing several tabs at once', () => {
  it('closes them, remembering them so that they come back in order', () => {
    const replacement = createEmptyTab()
    const state = run(sample(['d']), { type: 'close', tabIds: ['a', 'd'], replacement })

    expect(layout(state)).toBe('G:b G:c e')
    expect(selection(state)).toBe('b*')
    expect(state.closedTabs).toMatchObject([{ title: 'a' }, { title: 'd' }])
  })

  it('leaves the replacement when every tab is closed', () => {
    const replacement = createEmptyTab()
    const tabIds = ['a', 'b', 'c', 'd', 'e']
    const state = run(sample(), { type: 'close', tabIds, replacement })

    expect(state.tabs).toEqual([replacement])
    expect(state.groups).toEqual([])
    expect(state.closedTabs).toHaveLength(5)
  })

  it('makes a group of them where the first one is, in order', () => {
    const state = run(sample(), { type: 'createGroup', tabIds: ['a', 'c', 'e'], groupId: 'N' })

    expect(layout(state)).toBe('N:a N:c N:e G:b d')
  })

  it('adds them to a group and takes them out, in order', () => {
    const added = run(sample(), { type: 'addTabsToGroup', tabIds: ['a', 'b', 'e'], groupId: 'G' })
    const removed = run(added, { type: 'removeTabsFromGroup', tabIds: ['b', 'a', 'd'] })

    expect(layout(added)).toBe('G:b G:c G:a G:e d')
    expect(layout(removed)).toBe('G:c G:e b a d')
  })
})
