import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`collection titles, row keys and resizing at ${width}px in ${scheme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.addInitScript((preference) => localStorage.setItem('tint-color-scheme', preference), scheme)
      await page.goto('/#/components/collection')
      const view = page.locator('.tint-collection-view')
      const table = view.getByRole('table')
      const title = table.getByRole('button', { name: 'Open Harbor Atlas' })
      await expect(title).toHaveText('Harbor Atlas')
      await expect(table.getByText('Open', { exact: true })).toHaveCount(0)
      await title.click()
      const rows = table.locator('tbody tr[data-row-id]')
      await expect(rows.nth(1)).toHaveAttribute('data-active')
      await rows.nth(1).focus()
      await page.keyboard.press('ArrowDown')
      await expect(rows.nth(2)).toBeFocused()
      await page.keyboard.press('Home')
      await expect(rows.nth(0)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(rows.nth(0)).toHaveAttribute('data-active')
      await expect(rows.nth(0)).toHaveAttribute('aria-current', 'true')
      await page.mouse.move(0, 0)
      const resize = table.getByRole('button', { name: /^Resize Title/ })
      await resize.focus()
      const titleHeader = table.locator('th[data-column="item.title"][scope="col"]')
      const before = (await titleHeader.boundingBox())!.width
      await page.keyboard.press('Shift+ArrowRight')
      await expect.poll(async () => (await titleHeader.boundingBox())!.width).toBeGreaterThan(before + 10)
      await expect(resize).toBeFocused()
      await expect(view.locator('[aria-live="polite"][aria-atomic="true"]')).toContainText('Title, ')
      const handle = await resize.boundingBox()
      expect(handle!.width).toBeGreaterThanOrEqual(24)
      expect(handle!.height).toBeGreaterThanOrEqual(24)
      await page.keyboard.press('Shift+ArrowLeft')
      await expect.poll(async () => Math.abs((await titleHeader.boundingBox())!.width - before)).toBeLessThan(2)
      await expect(rows.nth(0)).toHaveAttribute('data-active')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await view.screenshot({ path: info.outputPath(`collection-${width}-${scheme}.png`) })
    })
  }
}

test.describe('touch collection', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 880 } })

  test('keeps resizing and empty cell labels inside the table', async ({ page }) => {
    await page.goto('/#/components/collection')
    const view = page.locator('.tint-collection-view')
    const table = view.getByRole('table')
    const kind = table.getByText('Illustrated reference book', { exact: true })
    await expect(kind).toBeVisible()
    expect(await kind.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
    // A reference may wrap at word boundaries without splitting ordinary words.
    expect(await kind.evaluate((el) => {
      const text = el.firstChild!
      const range = document.createRange()
      range.setStart(text, 0)
      range.setEnd(text, 'Illustrated'.length)
      return range.getClientRects().length
    })).toBe(1)
    await table.getByRole('button', { name: 'Open Northern Lights' }).tap()
    await table.locator('tbody tr[data-row-id]').first().focus()
    await page.keyboard.press('End')
    await expect(table.locator('tr[aria-current=true]')).toBeFocused()
    await expect(table.getByText('No year')).toBeAttached()
    const resize = table.getByRole('button', { name: /^Resize State/ })
    await resize.focus()
    await expect(resize).toBeInViewport({ ratio: 0.99 })
    const box = await resize.boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  })
})
