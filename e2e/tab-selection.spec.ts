import {
  chooseMenuItem,
  dragTo,
  openTabMenu,
  openThreeTabs,
  pointIn,
  tabNamed
} from './support/tabBar'
import { expect, test } from './support/test'

test('selects tabs with Ctrl and Shift, and closes them together', async ({ app }) => {
  const { window } = app
  await openThreeTabs(window)
  const titles = window.locator('.tab-title')
  const selected = window.locator('.tab-item.selected .tab-title')
  const active = window.locator('.tab-item.active .tab-title')
  const label = (title: string) => tabNamed(window, title).locator('.tab-label')

  // Shift+click selects everything from the active tab, which stays active.
  await label('library').click()
  await label('2024').click({ modifiers: ['Shift'] })
  await expect(selected).toHaveText(['library', 'Albums', '2024'])
  await expect(active).toHaveText('library')

  // Ctrl+click takes one out again, and a plain click all of them.
  await label('Albums').click({ modifiers: ['Control'] })
  await expect(selected).toHaveText(['library', '2024'])
  await label('library').click()
  await expect(selected).toHaveCount(0)

  // Closed together, they come back one at a time, in the order they were in.
  await label('Albums').click({ modifiers: ['Control'] })
  await expect(selected).toHaveText(['library', 'Albums'])
  await window.keyboard.press('Control+W')
  await expect(titles).toHaveText(['2024'])
  await window.keyboard.press('Control+Shift+T')
  await expect(titles).toHaveText(['2024', 'library'])
  await window.keyboard.press('Control+Shift+T')
  await expect(titles).toHaveText(['2024', 'library', 'Albums'])

  // The × of a tab that isn't selected closes only that one; that of a
  // selected tab closes them all.
  await label('2024').click({ modifiers: ['Control'] })
  await expect(selected).toHaveText(['2024', 'Albums'])
  await window.getByLabel('library を閉じる').click()
  await expect(titles).toHaveText(['2024', 'Albums'])
  await window.getByLabel('2024 を閉じる').click()
  await expect(titles).toHaveText(['新しいタブ'])
})

test('groups the selected tabs from the menu, and drags them together', async ({ app }) => {
  const { window } = app
  await openThreeTabs(window)
  const groupTitles = window.locator('.tab-group .tab-title')
  const label = (title: string) => tabNamed(window, title).locator('.tab-label')

  await label('library').click()
  await label('2024').click({ modifiers: ['Control'] })
  await openTabMenu(window, '2024')
  await expect(window.locator('.context-menu-title')).toHaveText('選択した 2 個のタブ')
  await chooseMenuItem(window, '新しいグループに追加')
  await window.keyboard.press('Escape')
  await expect(groupTitles).toHaveText(['library', '2024'])

  // Still selected, so dragging either past the last tab takes both out.
  const from = await pointIn(tabNamed(window, '2024'), 0.3)
  await dragTo(window, from, await pointIn(window.locator('.tab-list'), 0.95))
  await expect(window.locator('.tab-group')).toHaveCount(0)
  await expect(window.locator('.tab-title')).toHaveText(['Albums', 'library', '2024'])
  await expect(window.locator('.tab-item.selected .tab-title')).toHaveText(['library', '2024'])
})
