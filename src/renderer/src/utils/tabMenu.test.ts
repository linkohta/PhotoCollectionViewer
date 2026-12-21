import { describe, expect, it, vi } from 'vitest'
import type { TabGroup } from '../../../shared/types'
import { createEmptyTab } from '../types/tab'
import { tabMenuItems, tabMenuLabel } from './tabMenu'

const trips: TabGroup = { id: 'G', name: 'Trips', color: 'blue', collapsed: false }
const unnamed: TabGroup = { id: 'H', name: ' ', color: 'red', collapsed: false }

const menuFor = (...groupIds: (string | null)[]) => {
  const deps = {
    groups: [trips, unnamed],
    actions: { addTabsToGroup: vi.fn(), removeTabsFromGroup: vi.fn() },
    createGroup: vi.fn(),
    closeTabs: vi.fn()
  }
  const tabs = groupIds.map((groupId) => createEmptyTab(groupId))
  return { ...deps, tabIds: tabs.map((tab) => tab.id), items: tabMenuItems(tabs, deps) }
}

describe('tabMenuItems', () => {
  it('offers a new group and every group for a tab outside any group', () => {
    const { items } = menuFor(null)

    expect(items.map(({ text, color }) => [text, color])).toEqual([
      ['新しいグループに追加', undefined],
      ['グループ「Trips」に追加', 'blue'],
      ['名前のないグループに追加', 'red'],
      ['タブを閉じる', undefined]
    ])
  })

  it('offers the other groups and leaving its own for a tab in a group', () => {
    const { items } = menuFor('G')

    expect(items.map((item) => item.text)).toEqual([
      '新しいグループに追加',
      '名前のないグループに追加',
      'グループから外す',
      'タブを閉じる'
    ])
  })

  it('offers for several tabs every group they are not all in already', () => {
    const texts = (...groupIds: (string | null)[]): string[] =>
      menuFor(...groupIds).items.map((item) => item.text)

    expect(texts('G', null)).toEqual([
      '新しいグループに追加',
      'グループ「Trips」に追加',
      '名前のないグループに追加',
      'グループから外す',
      '選択した 2 個のタブを閉じる'
    ])
    expect(texts('G', 'G')).not.toContain('グループ「Trips」に追加')
    expect(texts(null, null)).not.toContain('グループから外す')
  })

  it('runs the action of each item for all the tabs', () => {
    const { items, tabIds, actions, createGroup, closeTabs } = menuFor('G', 'G')
    for (const item of items) item.onSelect()

    expect(createGroup).toHaveBeenCalledOnce()
    expect(actions.addTabsToGroup).toHaveBeenCalledWith(tabIds, 'H')
    expect(actions.removeTabsFromGroup).toHaveBeenCalledWith(tabIds)
    expect(closeTabs).toHaveBeenCalledOnce()
  })
})

describe('tabMenuLabel', () => {
  it('names the tab, or counts them when there are several', () => {
    const tab = { ...createEmptyTab(), title: 'Albums' }

    expect(tabMenuLabel([tab])).toBe('Albums')
    expect(tabMenuLabel([tab, createEmptyTab()])).toBe('選択した 2 個のタブ')
  })
})
