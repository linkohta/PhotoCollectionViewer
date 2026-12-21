import type { TabGroup } from '../../../shared/types'
import type { TabGroupActions } from '../hooks/useTabs'
import type { PopupMenuItem } from '../types/menu'
import type { TabState } from '../types/tab'
import { groupDisplayName } from './tabGroupDisplay'

interface TabMenuDeps {
  // In the order of the tab bar.
  groups: readonly TabGroup[]
  actions: Pick<TabGroupActions, 'addTabsToGroup' | 'removeTabsFromGroup'>
  // Makes a new group of the tabs (and opens its panel).
  createGroup: () => void
  closeTabs: () => void
}

export const closeTabsText = (count: number): string =>
  count > 1 ? `選択した ${count} 個のタブを閉じる` : 'タブを閉じる'

export const tabMenuLabel = (tabs: readonly TabState[]): string =>
  tabs.length > 1 ? `選択した ${tabs.length} 個のタブ` : (tabs[0]?.title ?? '')

const addToGroupText = (group: TabGroup): string =>
  group.name.trim() ? `グループ「${groupDisplayName(group)}」に追加` : '名前のないグループに追加'

// What the context menu offers for a tab, or for all the selected ones: a new
// group, every group they are not all in already, leaving their groups, and
// closing them.
export const tabMenuItems = (
  tabs: readonly TabState[],
  { groups, actions, createGroup, closeTabs }: TabMenuDeps
): PopupMenuItem[] => {
  const tabIds = tabs.map((tab) => tab.id)
  return [
    { key: 'new-group', text: '新しいグループに追加', onSelect: createGroup },
    ...groups
      .filter((group) => tabs.some((tab) => tab.groupId !== group.id))
      .map((group) => ({
        key: `group-${group.id}`,
        text: addToGroupText(group),
        color: group.color,
        onSelect: () => actions.addTabsToGroup(tabIds, group.id)
      })),
    ...(tabs.every((tab) => tab.groupId === null)
      ? []
      : [
          {
            key: 'leave-group',
            text: 'グループから外す',
            onSelect: () => actions.removeTabsFromGroup(tabIds)
          }
        ]),
    { key: 'close', text: closeTabsText(tabs.length), onSelect: closeTabs }
  ]
}
