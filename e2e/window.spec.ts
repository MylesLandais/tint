import { expect, test, type Page } from '@playwright/test'

const box = async (page: Page, name: string) => (await page.getByRole('group', { name: `${name} window` }).boundingBox())!
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 8 })
  await page.mouse.up()
}

test('windows dock, stack, separate and attach without losing their content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/#/components/window')
  const draft = page.getByRole('textbox', { name: 'notes' })
  await draft.fill('half a sentence')
  await draft.evaluate((node) => { (node as HTMLElement).dataset.same = 'yes' })
  const kept = async () => { await expect(page.locator('textarea[data-same]')).toHaveValue('half a sentence') }
  const stage = (await page.locator('[data-tint-windows]').boundingBox())!
  const title = async (name: string): Promise<[number, number]> => { const at = await box(page, name); return [at.x + 120, at.y + 16] }

  await drag(page, await title('Notes'), [stage.x + 4, stage.y + 100])
  expect((await box(page, 'Notes')).x).toBeCloseTo(stage.x, 0)
  await kept()

  await drag(page, await title('Notes'), await title('State'))
  await expect(page.getByRole('tab')).toHaveText(['State', 'Notes'])
  await kept()

  const tab = (await page.getByRole('tab', { name: 'Notes' }).boundingBox())!
  await drag(page, [tab.x + 20, tab.y + 12], [stage.x + 90, stage.y + 60])
  await expect(page.getByRole('tab')).toHaveCount(0)
  await kept()

  await drag(page, await title('Notes'), [stage.x - 60, stage.y + 200])
  expect((await box(page, 'Notes')).x).toBeLessThan(stage.x)
  await kept()

  await page.getByRole('button', { name: 'Move Notes' }).click()
  await page.getByRole('menuitem', { name: 'Float' }).click()
  const state = await box(page, 'State'), from = await title('Notes'), notes = await box(page, 'Notes')
  await drag(page, from, [from[0] + state.x - notes.x - notes.width - 5, from[1] + state.y - notes.y + 3])
  await expect(page.getByRole('button', { name: 'Detach Notes' })).toBeVisible()
  const start = await box(page, 'State'), hold = await title('Notes')
  await drag(page, hold, [hold[0] - 20, hold[1] - 10])
  expect((await box(page, 'State')).x).toBeCloseTo(start.x - 20, 0)
  await kept()
})
