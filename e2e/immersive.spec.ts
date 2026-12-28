import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const scheme of ['light', 'dark'] as const) {
  test(`immersive workspace keeps the selection and controls reachable in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width: 1600, height: 960 })
    await page.goto('/#/components/immersive')
    const example = page.locator('[data-immersive-example]')
    await expect(example).toBeVisible()
    const toolbar = example.getByRole('toolbar')
    const inspect = toolbar.getByRole('button', { name: 'Inspect landmark' })
    const gate = example.getByRole('button', { name: 'Select Stone gate' })
    const map = example.locator('[data-tint-workspace-primary]')
    const dock = example.locator('[data-tint-workspace-inspector]')
    const layout = example.locator('[data-tint-workspace-layout]')
    const original = await gate.elementHandle()
    await expect(toolbar).toHaveCount(1)
    await toolbar.getByRole('button', { name: 'West camp' }).focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect(example.getByRole('button', { name: 'Select High pass' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('End')
    await expect(inspect).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(example.getByRole('region', { name: 'Landmark details' })).toBeFocused()
    const wide = (await map.boundingBox())!
    expect((await dock.boundingBox())!.x).toBeGreaterThanOrEqual(wide.x + wide.width - 1)
    for (const width of [997, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const board = (await map.boundingBox())!
      const panel = (await dock.boundingBox())!
      expect(panel.y).toBeGreaterThanOrEqual(board.y + board.height - 1)
      expect(board.height).toBeGreaterThan((await layout.boundingBox())!.height / 2)
      await expect.poll(() => layout.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
      await gate.click({ trial: true })
      await expect(example.getByRole('button', { name: 'Select High pass' })).toHaveAttribute('aria-pressed', 'true')
    }
    expect(await original!.evaluate(node => node.isConnected)).toBe(true)
    await expect(example.getByRole('region', { name: 'Landmark details' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(inspect).toBeFocused()
    await expect(dock).toHaveCount(0)
    // Exercise pointer activation without browser-provided button focus.
    await gate.focus()
    await inspect.evaluate(button => button.addEventListener('mousedown', event => event.preventDefault(), { once: true }))
    await inspect.click()
    await page.keyboard.press('Escape')
    await expect(inspect).toBeFocused()
    await gate.click()
    await expect(gate).toHaveAttribute('aria-pressed', 'true')
    const audit = await new AxeBuilder({ page }).include('[data-immersive-example]').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
    expect(audit.violations).toEqual([])
    if (process.env.TINT_CAPTURE_DIR) {
      for (const width of [360, 1600]) {
        await page.setViewportSize({ width, height: 960 })
        await example.screenshot({ path: `${process.env.TINT_CAPTURE_DIR}/immersive-${scheme}-${width}.png` })
      }
    }
  })
}

test('touch targets stay reachable on a small board with enlarged text', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 360, height: 740 } })
  try {
    await page.goto('/#/components/immersive')
    const example = page.locator('[data-immersive-example]')
    await expect(example).toBeVisible()
    await page.locator('html').evaluate(el => el.dataset.displayScale = 'larger')
    const trigger = example.getByRole('button', { name: 'Inspect landmark' })
    expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await trigger.tap()
    await example.getByRole('button', { name: 'Select West camp' }).tap()
    await expect(example.getByRole('heading', { name: 'West camp' })).toBeVisible()
    await example.getByRole('button', { name: 'Close details' }).tap()
    await expect(example.getByRole('region', { name: 'Landmark details' })).toHaveCount(0)
  } finally {
    await page.close()
  }
})
