import type { ElectronApplication, Page } from '@playwright/test'
import { ROOT_COUNT_LABEL } from './support/environment'
import { evaluateInMain } from './support/mainProcess'
import { expect, test } from './support/test'

// src/renderer/src/utils/tabWidth.ts の TAB_MIN_WIDTH
const NARROWEST_TAB = 90

// 各タブの幅と、すべてのタブを見せるのにタブバーのスクロールが要るかどうか。
const measureTabBar = async (window: Page): Promise<{ widths: number[]; scrolls: boolean }> => ({
  widths: await window
    .locator('.tab-item')
    .evaluateAll((tabs) => tabs.map((tab) => tab.getBoundingClientRect().width)),
  scrolls: await window.locator('.tab-list').evaluate((list) => list.scrollWidth > list.clientWidth)
})

// 実際のキーボードと同じように、ウィンドウのメニューのショートカットも通してキーを送る
// （Playwright の keyboard はページに直接送るので、メニューを通らない）。
// repeats は、キーを押し続けたときの自動リピートの回数。
const pressInWindow = (
  electronApp: ElectronApplication,
  keyCode: string,
  modifiers: ('control' | 'shift')[],
  repeats = 0
): Promise<void> =>
  evaluateInMain(
    electronApp,
    ({ BrowserWindow }, key) => {
      const webContents = BrowserWindow.getAllWindows()[0]!.webContents
      webContents.sendInputEvent({
        type: 'keyDown',
        keyCode: key.keyCode,
        modifiers: key.modifiers
      })
      for (let i = 0; i < key.repeats; i++) {
        const modifiers = [...key.modifiers, 'isautorepeat' as const]
        webContents.sendInputEvent({ type: 'keyDown', keyCode: key.keyCode, modifiers })
      }
      webContents.sendInputEvent({ type: 'keyUp', keyCode: key.keyCode, modifiers: key.modifiers })
    },
    { keyCode, modifiers, repeats }
  )

test('closes the active tab with Ctrl+W instead of the whole app', async ({ app }) => {
  const { electronApp, window } = app
  const tabs = window.locator('.tab-item')
  const activeTitle = window.locator('.tab-item.active .tab-title')
  await window.locator('.tab-new').click()
  await window.locator('.tab-new').click()
  await expect(tabs).toHaveCount(3)

  // 押し続けても、閉じるタブは1つだけ。
  await pressInWindow(electronApp, 'W', ['control'], 3)
  await expect(tabs).toHaveCount(2)
  await pressInWindow(electronApp, 'W', ['control'])
  await expect(tabs).toHaveCount(1)
  await expect(activeTitle).toHaveText('library')

  // 最後のタブを閉じると空のタブに置き換わり、ウィンドウは開いたまま。
  await pressInWindow(electronApp, 'W', ['control'])
  await expect(activeTitle).toHaveText('新しいタブ')
  const windowCount = await evaluateInMain(
    electronApp,
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().length
  )
  expect(windowCount).toBe(1)

  await pressInWindow(electronApp, 'T', ['control', 'shift'])
  await expect(activeTitle).toHaveText('library')
  await expect(window.locator('.image-count')).toHaveText(ROOT_COUNT_LABEL)
})

test('opens and closes tabs, and brings a closed tab back with Ctrl+Shift+T', async ({ app }) => {
  const { window } = app
  const tabs = window.locator('.tab-item')

  // 空のタブの見出しも「新しいタブ」なので、ボタンはクラスで選ぶ。
  await window.locator('.tab-new').click()
  await expect(tabs).toHaveCount(2)
  await expect(window.locator('.tab-item.active .tab-title')).toHaveText('新しいタブ')

  await window.getByLabel('library を閉じる').click()
  await expect(tabs).toHaveCount(1)

  await window.keyboard.press('Control+Shift+T')
  await expect(tabs).toHaveCount(2)
  await expect(window.locator('.tab-item.active .tab-title')).toHaveText('library')
  await expect(window.locator('.image-count')).toHaveText(ROOT_COUNT_LABEL)
})

test('reorders tabs by dragging one onto another', async ({ app }) => {
  const { window } = app
  const titles = window.locator('.tab-item .tab-title')
  await window.locator('.tab-new').click()
  await window.locator('.tab-item').nth(0).locator('.tab-label').click()
  await expect(titles).toHaveText(['library', '新しいタブ'])

  // 最後のタブの右半分に落とすので、その後ろに入る。
  const from = (await window.locator('.tab-item').nth(0).boundingBox())!
  const to = (await window.locator('.tab-item').nth(1).boundingBox())!
  await window.mouse.move(from.x + 20, from.y + from.height / 2)
  await window.mouse.down()
  await window.mouse.move(from.x + 50, from.y + from.height / 2, { steps: 5 })
  await window.mouse.move(to.x + to.width - 10, to.y + to.height / 2, { steps: 10 })
  await window.mouse.up()

  await expect(titles).toHaveText(['新しいタブ', 'library'])
  await expect(window.locator('.tab-item.active .tab-title')).toHaveText('library')
})

test('narrows the tabs to fit the tab bar, and scrolls only once they are as narrow as they get', async ({
  app
}) => {
  const { window } = app
  const tabs = window.locator('.tab-item')

  // タブだけでなく、グループの見出しもタブバーの幅を使う。
  await window.locator('.tab-item', { hasText: 'library' }).click({ button: 'right' })
  await window.locator('.context-menu-item', { hasText: '新しいグループに追加' }).click()
  await window.keyboard.type('Trips')
  await window.keyboard.press('Enter')
  await expect(window.locator('.tab-group-label')).toHaveText('Trips')

  // 最小幅になるまでタブを足す。それまでは、すべてのタブが収まる。
  let count = 1
  let widths: number[] = []
  while (widths[0] !== NARROWEST_TAB) {
    if (count === 30) throw new Error('the tabs never got as narrow as they get')
    await window.locator('.tab-new').click()
    count++
    await expect(tabs).toHaveCount(count)

    const bar = await measureTabBar(window)
    widths = bar.widths
    // グループの中でも外でも、タブはすべて同じ幅。
    expect(new Set(widths).size).toBe(1)
    if (widths[0] !== NARROWEST_TAB) expect(bar.scrolls).toBe(false)
  }

  // もう1つ足すと収まらないので、それ以上狭めずにスクロールさせる。
  await window.locator('.tab-new').click()
  await expect(tabs).toHaveCount(count + 1)
  const bar = await measureTabBar(window)
  expect(new Set(bar.widths)).toEqual(new Set([NARROWEST_TAB]))
  expect(bar.scrolls).toBe(true)
})
