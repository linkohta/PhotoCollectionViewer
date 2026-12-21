import { expect, type Locator, type Page } from '@playwright/test'

type Point = { x: number; y: number }

// A point fraction of the way across the element, halfway down.
export const pointIn = async (locator: Locator, fraction = 0.5): Promise<Point> => {
  const box = await locator.boundingBox()
  if (!box) throw new Error('not shown')
  return { x: box.x + box.width * fraction, y: box.y + box.height / 2 }
}

// Drags as a user does: presses on from, moves off it a little, moves to the
// target and lets go.
export const dragTo = async (window: Page, from: Point, to: Point): Promise<void> => {
  await window.mouse.move(from.x, from.y)
  await window.mouse.down()
  await window.mouse.move(from.x + 10, from.y, { steps: 5 })
  await window.mouse.move(to.x, to.y, { steps: 10 })
  await window.mouse.up()
}

export const tabNamed = (window: Page, title: string): Locator =>
  window.locator('.tab-item', { has: window.locator('.tab-title', { hasText: title }) })

export const openTabMenu = async (window: Page, title: string): Promise<void> => {
  await tabNamed(window, title).click({ button: 'right' })
  await expect(window.locator('.context-menu')).toBeVisible()
}

export const chooseMenuItem = (window: Page, text: string): Promise<void> =>
  window.locator('.context-menu-item', { hasText: text }).click()

// library, Albums and 2024, the last two opened from the library's grid (2024
// holds only images, so its tab shows the viewer).
export const openThreeTabs = async (window: Page): Promise<void> => {
  for (const folder of ['Albums', '2024']) {
    await tabNamed(window, 'library').locator('.tab-label').click()
    await window.locator('.folder-card', { hasText: folder }).click({ button: 'right' })
    await chooseMenuItem(window, '新しいタブで開く')
  }
  await expect(window.locator('.tab-title')).toHaveText(['library', 'Albums', '2024'])
}
