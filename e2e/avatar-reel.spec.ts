import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'

// Acceptance reel for a character model: the same cameras, light and steps for
// every revision, so two revisions can be compared frame for frame.
// TINT_AVATAR_MODEL points at a .vrm; TINT_AVATAR_CLIPS at a folder of .vrma
// clips (optional). Stills land in the test's output folder.
const MODEL = process.env.TINT_AVATAR_MODEL ?? ''
const CLIPS = process.env.TINT_AVATAR_CLIPS ?? ''
const LABEL = process.env.TINT_AVATAR_LABEL ?? 'model'
// Optional folder of the character's own .vrma clips, played through the preview field.
const OWN_CLIPS = process.env.TINT_AVATAR_OWN_CLIPS ?? ''

test.skip(!MODEL || !existsSync(MODEL), 'set TINT_AVATAR_MODEL to a .vrm file to record the acceptance reel')
test.describe.configure({ timeout: 180_000 })
test.use({
  viewport: { width: 1100, height: 1400 },
  deviceScaleFactor: process.env.TINT_AVATAR_VIDEO ? 1 : 3,
  // Set TINT_AVATAR_VIDEO=1 to keep a video of the whole reel.
  video: process.env.TINT_AVATAR_VIDEO ? { mode: 'on', size: { width: 1100, height: 1400 } } : 'retain-on-failure',
})

async function orbit(page: Page, stage: Locator, quarterTurns: number) {
  const canvas = stage.locator('canvas')
  const box = (await canvas.boundingBox())!
  const y = box.y + box.height / 2
  // OrbitControls turns 2*pi per canvas height of horizontal drag.
  const distance = (box.height / 4) * quarterTurns
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(box.x + box.width / 2 + (distance * step) / 10, y)
  await page.mouse.up()
  await page.waitForTimeout(900)
}

test('acceptance reel: turnaround, moods and motion', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/fixtures/avatar.vrm', (route) => route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: readFileSync(MODEL) }))
  if (CLIPS) {
    await page.route('**/fixtures/clips/*.vrma', (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop()!
      const file = join(CLIPS, name)
      return existsSync(file)
        ? route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: readFileSync(file) })
        : route.fulfill({ status: 404 })
    })
  }
  await page.goto('/#/components/avatar')
  await page.getByLabel('Model URL (.vrm)', { exact: true }).fill('/fixtures/avatar.vrm')
  if (CLIPS) await page.getByLabel('Clip folder URL (.vrma)').fill('/fixtures/clips')
  const stage = page.locator('[data-tint-avatar-stage]')
  await expect(stage).toHaveAttribute('data-status', 'ready', { timeout: 90_000 })
  await page.waitForTimeout(2500)
  const shot = (name: string) => stage.screenshot({ path: testInfo.outputPath(`${LABEL}-${name}.png`) })

  for (const [index, view] of ['front', 'three-quarter', 'side', 'back'].entries()) {
    if (index > 0) await orbit(page, stage, index === 1 ? 0.5 : index === 2 ? 0.5 : 1)
    await shot(`turnaround-${view}`)
  }
  await orbit(page, stage, 2)
  // Moods at chat size: head and shoulders.
  await page.getByRole('group', { name: 'Framing' }).getByRole('button', { name: 'portrait' }).click()
  await page.waitForTimeout(2500)
  await shot('portrait')
  for (const mood of ['happy', 'curious', 'thinking', 'playful', 'surprised', 'amused', 'skeptical', 'delighted', 'embarrassed', 'neutral']) {
    const button = page.getByRole('group', { name: 'Mood' }).getByRole('button', { name: mood })
    if (await button.count()) {
      await button.click()
      await page.waitForTimeout(700)
      await shot(`mood-${mood}`)
    }
  }
  await page.getByRole('group', { name: 'Framing' }).getByRole('button', { name: 'full' }).click()
  await page.waitForTimeout(1200)
  if (CLIPS) {
    for (const action of ['waves', 'does a backflip', 'dances the macarena']) {
      const button = page.getByRole('group', { name: 'Perform' }).getByRole('button', { name: action })
      if (!(await button.count())) continue
      await button.click()
      for (const at of [600, 1400]) {
        await page.waitForTimeout(at === 600 ? 600 : 800)
        await shot(`clip-${action.replaceAll(' ', '-')}-${at}`)
      }
      await page.waitForTimeout(2500)
    }
  }
  if (OWN_CLIPS && existsSync(OWN_CLIPS)) {
    await page.route('**/fixtures/own/*.vrma', (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop()!
      return route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: readFileSync(join(OWN_CLIPS, name)) })
    })
    for (const file of readdirSync(OWN_CLIPS).filter((name) => name.endsWith('.vrma')).sort()) {
      await page.getByLabel('Preview clip URL (.vrma)').fill(`/fixtures/own/${file}`)
      await page.waitForTimeout(800)
      const play = page.getByRole('button', { name: 'play the preview clip' })
      await expect(play).toBeEnabled()
      await play.click()
      for (const at of [500, 1100, 1700]) {
        await page.waitForTimeout(at === 500 ? 500 : 600)
        await shot(`own-${file.replace('.vrma', '')}-${at}`)
      }
      await page.waitForTimeout(1800)
    }
  }
  // Character Studio overlays: skeleton, springs and colliders.
  await page.getByLabel('Skeleton').check()
  await page.getByLabel('Springs and colliders').check()
  await page.waitForTimeout(800)
  await shot('studio-overlays')
  await page.getByLabel('Skeleton').uncheck()
  await page.getByLabel('Springs and colliders').uncheck()
  expect(errors).toEqual([])
})
