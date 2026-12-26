import { expect, test, type Page } from '@playwright/test'

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 8 })
  await page.mouse.up()
}

test('windows dock, stack, separate and attach without losing their content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/#/components/window')
  const demo = page.locator('.demo').first()
  const draft = demo.getByRole('textbox', { name: 'notes', exact: true })
  await draft.fill('half a sentence')
  await draft.evaluate((node) => { (node as HTMLElement).dataset.same = 'yes' })
  const kept = async () => { await expect(demo.locator('textarea[data-same]')).toHaveValue('half a sentence') }
  const stage = (await demo.locator('[data-tint-windows]').boundingBox())!
  const demoBox = async (name: string) => (await demo.getByRole('group', { name: `${name} window` }).boundingBox())!
  const title = async (name: string): Promise<[number, number]> => { const at = await demoBox(name); return [at.x + 120, at.y + 16] }

  await drag(page, await title('Notes'), [stage.x + 4, stage.y + 100])
  expect((await demoBox('Notes')).x).toBeCloseTo(stage.x, 0)
  await kept()

  await drag(page, await title('Notes'), await title('State'))
  await expect(demo.getByRole('tab')).toHaveText(['State', 'Notes'])
  await kept()

  const tab = (await demo.getByRole('tab', { name: 'Notes' }).boundingBox())!
  await drag(page, [tab.x + 20, tab.y + 12], [stage.x + 90, stage.y + 60])
  await expect(demo.getByRole('tab')).toHaveCount(0)
  await kept()

  await drag(page, await title('Notes'), [stage.x - 60, stage.y + 200])
  expect((await demoBox('Notes')).x).toBeLessThan(stage.x)
  await kept()

  await demo.getByRole('button', { name: 'Move Notes' }).click()
  await page.getByRole('menuitem', { name: 'Float' }).click()
  const state = await demoBox('State'), from = await title('Notes'), notes = await demoBox('Notes')
  await drag(page, from, [from[0] + state.x - notes.x - notes.width - 5, from[1] + state.y - notes.y + 3])
  await expect(demo.getByRole('button', { name: 'Detach Notes' })).toBeVisible()
  const start = await demoBox('State'), hold = await title('Notes')
  await drag(page, hold, [hold[0] - 20, hold[1] - 10])
  expect((await demoBox('State')).x).toBeCloseTo(start.x - 20, 0)
  await kept()
})

test('media playback, iframe, editor undo, canvas, and form survive Float, Split, cross-group move, collapse, maximize, and named layout restore', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/#/components/window')
  const demo = page.locator('[data-composition-demo]')
  await demo.scrollIntoViewIfNeeded()

  const assertSingleMounts = async () => {
    for (const id of ['media', 'editor', 'embed', 'canvas', 'conversation', 'inspector']) {
      await expect(demo.locator(`[data-mount-view="${id}"]`)).toHaveAttribute('data-mount-count', '1')
    }
  }
  await assertSingleMounts()

  // Tag the real <video> element and CodeMirror editor DOM node to prove zero remounts.
  const video = demo.locator('[data-media-video]')
  await expect(video).toBeVisible()
  await video.evaluate((el) => { (el as HTMLElement).dataset.sameVideo = 'yes' })
  await expect.poll(async () => video.evaluate((el) => (el as HTMLVideoElement).currentTime)).toBeGreaterThan(0.1)
  if (process.env.TINT_CAPTURE_DIR) {
    await demo.screenshot({ path: `${process.env.TINT_CAPTURE_DIR}/tint-window-composition.png` })
  }

  const editor = demo.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' -- persisted')
  await editor.evaluate((el) => { (el as HTMLElement).dataset.sameEditor = 'yes' })

  // Switch to the iframe tab to capture its unique runtime instance id, then switch back to media.
  await demo.getByRole('tab', { name: 'Embedded frame' }).click()
  const iframe = demo.locator('[data-composition-iframe]')
  await expect(iframe).toBeVisible()
  const embedInstance = await iframe.evaluate((el) => (el as HTMLIFrameElement).contentWindow?.__embedInstance as string)
  expect(embedInstance).toMatch(/^inst-/)
  await demo.getByRole('tab', { name: 'Media player' }).click()

  // Fill conversation draft & save a custom named layout.
  await demo.getByLabel('Conversation message').fill('hello watch party')
  await demo.getByLabel('New layout name').fill('Cinema')
  await demo.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(demo.getByRole('button', { name: 'Cinema', exact: true })).toBeVisible()

  // Float -> Dev Split -> cross-group move Media into Conversation group.
  await demo.getByRole('button', { name: 'View' }).click()
  await page.getByRole('button', { name: 'Float', exact: true }).click()
  await demo.getByRole('button', { name: 'Dev Split', exact: true }).click()
  await demo.getByRole('button', { name: 'Move Media → Conversation' }).click()
  await expect(demo.getByRole('button', { name: 'Cinema', exact: true })).toBeVisible()

  // Verify pause-when-hidden policy pauses playback when Media tab is hidden behind Conversation.
  await demo.getByLabel('Media visibility policy').selectOption('pause-when-hidden')
  await demo.getByRole('tab', { name: 'Conversation' }).click()
  await expect.poll(async () => video.evaluate((el) => (el as HTMLVideoElement).paused)).toBe(true)
  await demo.getByRole('tab', { name: 'Media player' }).click()
  await expect.poll(async () => video.evaluate((el) => (el as HTMLVideoElement).paused)).toBe(false)

  // Verify keep-playing policy continues playback across collapse and maximize.
  await demo.getByLabel('Media visibility policy').selectOption('keep-playing')
  const timeBeforeMax = await video.evaluate((el) => (el as HTMLVideoElement).currentTime)
  await demo.getByRole('button', { name: 'Collapse/Expand Media' }).click()
  await demo.getByRole('button', { name: 'Collapse/Expand Media' }).click()
  await demo.getByRole('button', { name: 'Maximize/Restore Media' }).click()
  await expect.poll(async () => video.evaluate((el) => (el as HTMLVideoElement).currentTime)).toBeGreaterThanOrEqual(timeBeforeMax)
  await demo.getByRole('button', { name: 'Maximize/Restore Media' }).click()

  // Restore saved named layout 'Cinema'.
  await demo.getByRole('button', { name: 'Cinema', exact: true }).click()

  // Direct pointer-based intra-group tab reorder: drag 'Embedded frame' before 'Media player' and verify insertion line.
  const embedTab = demo.getByRole('tab', { name: 'Embedded frame' })
  const mediaTab = demo.getByRole('tab', { name: 'Media player' })
  const embedBox = (await embedTab.boundingBox())!
  const mediaBox = (await mediaTab.boundingBox())!
  await page.mouse.move(embedBox.x + embedBox.width / 2, embedBox.y + embedBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(mediaBox.x + 8, mediaBox.y + mediaBox.height / 2, { steps: 8 })
  await expect(demo.locator('[data-drop-line]')).toBeVisible()
  if (process.env.TINT_CAPTURE_DIR) {
    await demo.screenshot({ path: `${process.env.TINT_CAPTURE_DIR}/tint-tab-drop-indicator.png` })
  }
  await page.mouse.up()
  const leftGroupTabs = demo.locator('[data-group-id="media"] [role="tab"]')
  await expect(leftGroupTabs).toHaveText(['Embedded frame', 'Media player'])

  // Direct pointer-based cross-group tab transfer: drag 'Canvas' into the right group before 'Conversation'.
  const canvasTab = demo.getByRole('tab', { name: 'Canvas' })
  const convTab = demo.getByRole('tab', { name: 'Conversation' })
  const canvasBox = (await canvasTab.boundingBox())!
  const convBox = (await convTab.boundingBox())!
  await drag(page, [canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2], [convBox.x + 4, convBox.y + convBox.height / 2])
  const rightGroupTabs = demo.locator('[data-group-id="conversation"] [role="tab"]')
  await expect(rightGroupTabs).toHaveCount(3)
  expect(await rightGroupTabs.first().getAttribute('data-tab')).toBe('canvas')

  // Direct pointer-based center join: drag 'Embedded frame' onto the center of the 'editor' split panel to join it.
  const embedBox2 = (await demo.getByRole('tab', { name: 'Embedded frame' }).boundingBox())!
  const editorFrameBox = (await demo.locator('[data-group-id="editor"]').boundingBox())!
  await drag(page, [embedBox2.x + embedBox2.width / 2, embedBox2.y + embedBox2.height / 2], [editorFrameBox.x + editorFrameBox.width / 2, editorFrameBox.y + editorFrameBox.height / 2])
  await expect(demo.locator('[data-group-id="editor"] [role="tab"]')).toHaveText(['Code editor', 'Embedded frame'])

  // Verify zero remounts, identical <video>, identical <iframe> instance, intact conversation draft, and CodeMirror Ctrl+Z undo.
  await assertSingleMounts()
  expect(await video.evaluate((el) => (el as HTMLElement).dataset.sameVideo)).toBe('yes')
  expect(await iframe.evaluate((el) => (el as HTMLIFrameElement).contentWindow?.__embedInstance)).toBe(embedInstance)
  await demo.getByRole('tab', { name: 'Conversation' }).click()
  await expect(demo.getByLabel('Conversation message')).toHaveValue('hello watch party')
  await demo.getByRole('tab', { name: 'Code editor' }).click()
  expect(await editor.evaluate((el) => (el as HTMLElement).dataset.sameEditor)).toBe('yes')
  await editor.click()
  await page.keyboard.press('Control+z')
  await expect(editor).not.toContainText('-- persisted')
})
