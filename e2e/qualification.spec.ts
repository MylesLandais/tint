import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const CAPTURE_DIR = process.env.TINT_CAPTURE_DIR

test.describe('V1 Interaction invariants — cancel & keyboard equivalence', () => {
  test('Escape cancels a pointer tab drag without mutation, and Alt+Arrow matches pointer reorder', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/#/components/window')
    const demo = page.locator('[data-composition-demo]')
    await demo.scrollIntoViewIfNeeded()
    await page.waitForTimeout(100)

    const leftTabs = demo.locator('[data-group-id="media"] [role="tab"]')
    await expect(leftTabs).toHaveText(['Media player', 'Embedded frame'])

    // Start dragging Embedded frame before Media player, then press Escape to cancel.
    const embedBox = (await leftTabs.nth(1).boundingBox())!
    const mediaBox = (await leftTabs.nth(0).boundingBox())!
    await page.mouse.move(embedBox.x + embedBox.width / 2, embedBox.y + embedBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(mediaBox.x + 8, mediaBox.y + mediaBox.height / 2, { steps: 6 })
    await expect(demo.locator('[data-drop-line]')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(demo.locator('[data-drop-line]')).toHaveCount(0)
    await page.mouse.up()
    await expect(leftTabs).toHaveText(['Media player', 'Embedded frame'])

    // Keyboard reorder via Alt+ArrowRight / Alt+ArrowLeft.
    await leftTabs.nth(0).focus()
    await page.keyboard.press('Alt+ArrowRight')
    await expect(leftTabs).toHaveText(['Embedded frame', 'Media player'])
    await page.keyboard.press('Alt+ArrowLeft')
    await expect(leftTabs).toHaveText(['Media player', 'Embedded frame'])

    // Zero remounts across cancel and keyboard reorder.
    for (const id of ['media', 'editor', 'embed', 'canvas', 'conversation', 'inspector']) {
      await expect(demo.locator(`[data-mount-view="${id}"]`)).toHaveAttribute('data-mount-count', '1')
    }
  })
})

test.describe('V2 Deterministic visual regression baselines', () => {
  test('PanelGroup playground visual baselines (light, dark, 50-tab narrow overflow, vertical left)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/#/components/window')
    const playground = page.locator('[data-panel-group-playground]')
    const host = playground.locator('[data-playground-host]')
    await playground.scrollIntoViewIfNeeded()

    await playground.getByLabel('Playground color scheme').selectOption('light')
    await expect(host).toHaveScreenshot('panel-group-playground-light.png', { animations: 'disabled', caret: 'hide', scale: 'css' })
    if (CAPTURE_DIR) await playground.screenshot({ path: `${CAPTURE_DIR}/tint-playground-light.png` })

    await playground.getByLabel('Playground color scheme').selectOption('dark')
    await expect(host).toHaveScreenshot('panel-group-playground-dark.png', { animations: 'disabled', caret: 'hide', scale: 'css' })
    if (CAPTURE_DIR) await playground.screenshot({ path: `${CAPTURE_DIR}/tint-playground-dark.png` })

    await playground.getByLabel('Playground tab count').selectOption('50')
    await playground.getByLabel('Playground label profile').selectOption('overflow')
    await playground.getByLabel('Playground presentation').selectOption('both')
    await playground.getByLabel('Playground container width').fill('240')
    await expect(host).toHaveScreenshot('panel-group-overflow-50-narrow.png', { animations: 'disabled', caret: 'hide', scale: 'css' })

    await playground.getByLabel('Playground tab count').selectOption('3')
    await playground.getByLabel('Playground label profile').selectOption('standard')
    await playground.getByLabel('Playground placement').selectOption('left')
    await playground.getByLabel('Playground presentation').selectOption('icon')
    await playground.getByLabel('Playground container width').fill('320')
    await expect(host).toHaveScreenshot('panel-group-vertical-left.png', { animations: 'disabled', caret: 'hide', scale: 'css' })
  })

  test('Canonical application composition pattern baselines (IDE, 3D Editor, Diffusion)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/#/components/patterns')
    const stage = page.locator('[data-pattern-stage]')
    await expect(stage).toBeVisible()

    await expect(stage).toHaveScreenshot('pattern-agentic-ide.png', { animations: 'disabled', caret: 'hide', scale: 'css' })
    if (CAPTURE_DIR) await stage.screenshot({ path: `${CAPTURE_DIR}/tint-pattern-ide.png` })

    await page.getByRole('tab', { name: '3D / World Editor' }).click()
    await expect(stage).toHaveAttribute('data-pattern-stage', 'world3d')
    await expect(stage).toHaveScreenshot('pattern-3d-editor.png', { animations: 'disabled', caret: 'hide', scale: 'css' })
    if (CAPTURE_DIR) await stage.screenshot({ path: `${CAPTURE_DIR}/tint-pattern-3d.png` })

    await page.getByRole('tab', { name: 'Diffusion Workflow' }).click()
    await expect(stage).toHaveAttribute('data-pattern-stage', 'diffusion')
    await expect(stage).toHaveScreenshot('pattern-diffusion-workflow.png', { animations: 'disabled', caret: 'hide', scale: 'css' })
    if (CAPTURE_DIR) await stage.screenshot({ path: `${CAPTURE_DIR}/tint-pattern-diffusion.png` })
  })
})

test.describe('V5 Accessibility (WCAG 2.2 AA) & measured performance budgets', () => {
  test('RenderSurface shows every source, reports input inside the picture, and matches its baseline', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/#/components/framebuffer')
    const section = page.locator('#render-surface')
    const demo = section.locator('.surface-demo')
    const video = demo.locator('video')
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused && el.videoWidth)).toBe(640)
    await expect(demo.locator('img')).toHaveCount(0)
    await expect(demo).toHaveScreenshot('render-surface-stream.png', { animations: 'disabled', scale: 'css', maxDiffPixelRatio: 0.02 })
    await section.getByLabel('Send input').check()
    await video.click()
    await expect(section.locator('output')).toHaveText('mouseup at 0.50, 0.50')
    await page.keyboard.press('a')
    await expect(section.locator('output')).toHaveText('keyup a')
    await page.keyboard.press('Shift+Escape')
    await expect(video).not.toBeFocused()
    await section.getByRole('button', { name: 'Still image' }).click()
    await expect(demo.getByRole('img', { name: 'Sample scene' })).toBeVisible()
    await section.getByRole('button', { name: 'Framebuffer' }).click()
    await expect(demo.locator('canvas')).toBeVisible()
  })

  test('TileMap draws a route and its marker', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.goto('/#/components/tile-map')
    const demo = page.locator('#route-overlay .route-demo')
    await expect(demo).toHaveScreenshot('tile-map-route.png', { animations: 'disabled', scale: 'css' })
    const shown = await demo.locator('canvas').evaluate((el: HTMLCanvasElement) => el.toDataURL())
    await page.getByLabel('Show route').uncheck()
    await expect.poll(() => demo.locator('canvas').evaluate((el: HTMLCanvasElement) => el.toDataURL())).not.toBe(shown)
  })

  test('Component docs, Composition Patterns, and Design Lab have zero critical or serious axe WCAG violations', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 })
    for (const route of ['/#/components/window', '/#/components/patterns', '/#/components/framebuffer', '/#/components/tile-map', '/design-lab.html']) {
      await page.goto(route)
      await page.waitForTimeout(150)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const severe = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      expect(severe, `Severe WCAG violations on ${route}: ${JSON.stringify(severe, null, 2)}`).toEqual([])
    }
  })

  test('Repeated layout stress preserves zero remounts, zero media/iframe reloads, bounded DOM growth, and meets latency budgets', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/#/components/window')
    const demo = page.locator('[data-composition-demo]')
    await demo.scrollIntoViewIfNeeded()
    await page.waitForTimeout(100)

    const video = demo.locator('[data-media-video]')
    await expect(video).toBeVisible()
    await video.evaluate((el) => { (el as HTMLElement).dataset.stressVideo = 'yes' })

    const percentile = (samples: number[], p: number) => {
      const sorted = [...samples].sort((a, b) => a - b)
      return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0
    }
    const readHeapKb = () => page.evaluate(() => {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory
      return typeof mem?.usedJSHeapSize === 'number' ? Math.round(mem.usedJSHeapSize / 1024) : null
    })

    const domBefore = await page.evaluate(() => document.querySelectorAll('*').length)
    const heapBeforeKb = await readHeapKb()

    const tabSamples: number[] = []
    for (let i = 0; i < 6; i++) {
      for (const tabName of ['Embedded frame', 'Media player']) {
        const t0 = performance.now()
        await demo.getByRole('tab', { name: tabName }).click()
        tabSamples.push(performance.now() - t0)
      }
    }

    const layoutSamples: number[] = []
    for (let i = 0; i < 6; i++) {
      for (const preset of ['Dev Split', 'Watch Together']) {
        const t0 = performance.now()
        await demo.getByRole('button', { name: preset, exact: true }).click()
        layoutSamples.push(performance.now() - t0)
      }
    }

    const domAfter = await page.evaluate(() => document.querySelectorAll('*').length)
    const heapAfterKb = await readHeapKb()
    const domDelta = Math.abs(domAfter - domBefore)
    const tabP50 = percentile(tabSamples, 50), tabP95 = percentile(tabSamples, 95), tabP99 = percentile(tabSamples, 99)
    const layoutP50 = percentile(layoutSamples, 50), layoutP95 = percentile(layoutSamples, 95), layoutP99 = percentile(layoutSamples, 99)
    const heapNote = heapBeforeKb !== null && heapAfterKb !== null ? `heapDeltaKb=${heapAfterKb - heapBeforeKb}` : 'heap=unavailable'

    console.log(`[V5 measured] tab(p50=${tabP50.toFixed(1)}ms p95=${tabP95.toFixed(1)}ms p99=${tabP99.toFixed(1)}ms) layout(p50=${layoutP50.toFixed(1)}ms p95=${layoutP95.toFixed(1)}ms p99=${layoutP99.toFixed(1)}ms) domDelta=${domDelta} ${heapNote}`)

    expect(tabP50).toBeLessThan(100)
    expect(layoutP50).toBeLessThan(150)
    expect(domDelta).toBeLessThan(25)
    expect(await video.evaluate((el) => (el as HTMLElement).dataset.stressVideo)).toBe('yes')
    for (const id of ['media', 'editor', 'embed', 'canvas', 'conversation', 'inspector']) {
      await expect(demo.locator(`[data-mount-view="${id}"]`)).toHaveAttribute('data-mount-count', '1')
    }
  })
})
