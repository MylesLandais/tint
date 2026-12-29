import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'

// Acceptance reel for a character model: the same cameras, light and steps for
// every revision, so two revisions can be compared frame for frame.
//   TINT_AVATAR_MODEL      .vrm to review (required)
//   TINT_AVATAR_CLIPS      folder of shared .vrma clips (optional)
//   TINT_AVATAR_OWN_CLIPS  folder of the character's own .vrma clips (optional)
//   TINT_AVATAR_LABEL      file-name prefix for stills
//   TINT_AVATAR_VIDEO=1    keep a video; reel.json records when the model was
//                          ready and where the stage is, so an encoder can trim
//                          the loading frames and crop to the stage.
// Every still is taken only while the stage reports `ready` and shows no
// empty, loading or error text; otherwise the reel fails.
const MODEL = process.env.TINT_AVATAR_MODEL ?? ''
const CLIPS = process.env.TINT_AVATAR_CLIPS ?? ''
const OWN_CLIPS = process.env.TINT_AVATAR_OWN_CLIPS ?? ''
const LABEL = process.env.TINT_AVATAR_LABEL ?? 'model'
const VIDEO = Boolean(process.env.TINT_AVATAR_VIDEO)

test.skip(!MODEL || !existsSync(MODEL), 'set TINT_AVATAR_MODEL to a .vrm file to record the acceptance reel')
test.describe.configure({ timeout: 240_000 })
test.use({
  // Tall enough that no control below the stage needs scrolling: the video is
  // cropped to a fixed stage box.
  viewport: { width: 1400, height: 1900 },
  deviceScaleFactor: VIDEO ? 1 : 2,
  video: VIDEO ? { mode: 'on', size: { width: 1400, height: 1900 } } : 'retain-on-failure',
})

async function choose(page: Page, group: string, name: string) {
  await page.getByRole('group', { name: group }).getByRole('button', { name, exact: true }).click()
}

async function assertShowing(stage: Locator) {
  await expect(stage).toHaveAttribute('data-status', 'ready')
  // The empty, loading and error states are the stage's only role=status text.
  await expect(stage.getByRole('status')).toHaveCount(0)
}

test('acceptance reel: turnaround, light, moods and motion', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const opened = Date.now()
  await page.addInitScript(() => { (window as unknown as { __tintAvatarProbes: unknown[] }).__tintAvatarProbes = [] })
  await page.route('**/fixtures/avatar.vrm', (route) => route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: readFileSync(MODEL) }))
  const serve = (pattern: string, folder: string) => page.route(pattern, (route) => {
    const file = join(folder, new URL(route.request().url()).pathname.split('/').pop()!)
    return existsSync(file) ? route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: readFileSync(file) }) : route.fulfill({ status: 404 })
  })
  if (CLIPS) await serve('**/fixtures/clips/*.vrma', CLIPS)
  if (OWN_CLIPS) await serve('**/fixtures/own/*.vrma', OWN_CLIPS)
  await page.goto('/#/components/avatar')
  await page.getByLabel('Model URL (.vrm)', { exact: true }).fill('/fixtures/avatar.vrm')
  if (CLIPS) await page.getByLabel('Clip folder URL (.vrma)').fill('/fixtures/clips')
  const stage = page.locator('[data-tint-avatar-stage]').first()
  await expect(stage).toHaveAttribute('data-status', 'ready', { timeout: 90_000 })
  await stage.scrollIntoViewIfNeeded()
  await page.waitForTimeout(2500)
  const readyMs = Date.now() - opened
  const box = (await stage.boundingBox())!
  const stills: string[] = []
  // An element screenshot of a live WebGL canvas can catch a frame mid-draw:
  // parts drawn late show as holes to the page (measured 13 of 30 stills on
  // Maya v2, 0 of 30 with motion paused; video frames had none). So each still
  // freezes motion, captures, and resumes.
  const motion = stage.getByRole('button', { name: /motion$/ })
  const shot = async (name: string) => {
    await assertShowing(stage)
    expect(await stage.boundingBox(), 'the stage must not move during the reel').toEqual(box)
    await expect(motion).toHaveText(/Pause motion/)
    // Freeze between blinks, unless the mood itself closes an eye.
    await expect.poll(() => page.evaluate(() => {
      const probes = (window as unknown as { __tintAvatarProbes: Array<() => { expressions: Record<string, number> }> }).__tintAvatarProbes
      return probes.at(-1)?.().expressions.blink ?? 0
    }), { timeout: 8000 }).toBeLessThan(0.05)
    await motion.click()
    await page.waitForTimeout(150)
    const path = testInfo.outputPath(`${LABEL}-${name}.png`)
    // With motion paused two captures must match; a capture that caught a frame
    // mid-draw does not, so keep taking them until two in a row agree.
    let previous = await stage.screenshot()
    for (let attempt = 0; ; attempt++) {
      const next = await stage.screenshot()
      if (next.equals(previous)) { writeFileSync(path, next); break }
      expect(attempt, `stills of ${name} never settled`).toBeLessThan(8)
      previous = next
    }
    stills.push(path)
    await motion.click()
  }

  for (const view of ['front', 'three-quarter', 'side', 'back'] as const) {
    await choose(page, 'View', view)
    await page.waitForTimeout(700)
    await shot(`turnaround-${view}`)
  }
  await choose(page, 'View', 'front')
  for (const framing of ['bust', 'portrait'] as const) {
    await choose(page, 'Framing', framing)
    for (const lighting of ['studio', 'neutral', 'broadcast'] as const) {
      await choose(page, 'Lighting', lighting)
      await page.waitForTimeout(900)
      await shot(`${framing}-${lighting}`)
    }
  }
  await choose(page, 'Lighting', 'studio')
  await choose(page, 'View', 'three-quarter')
  await page.waitForTimeout(700)
  await shot('portrait-three-quarter')
  await choose(page, 'View', 'front')
  for (const mood of ['happy', 'curious', 'thinking', 'playful', 'surprised', 'amused', 'skeptical', 'delighted', 'embarrassed', 'neutral']) {
    await choose(page, 'Mood', mood)
    await page.waitForTimeout(700)
    await shot(`mood-${mood}`)
  }
  await choose(page, 'Framing', 'full')
  await page.waitForTimeout(1200)
  if (CLIPS) {
    for (const action of ['waves', 'does a backflip', 'dances the macarena']) {
      await choose(page, 'Perform', action)
      for (const at of [600, 1400]) {
        await page.waitForTimeout(at === 600 ? 600 : 800)
        await shot(`clip-${action.replaceAll(' ', '-')}-${at}`)
      }
      await page.waitForTimeout(2500)
    }
  }
  if (OWN_CLIPS && existsSync(OWN_CLIPS)) {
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
  await page.getByLabel('Skeleton').check()
  await page.getByLabel('Springs and colliders').check()
  await page.waitForTimeout(800)
  await shot('studio-overlays')
  await page.getByLabel('Skeleton').uncheck()
  await page.getByLabel('Springs and colliders').uncheck()
  writeFileSync(testInfo.outputPath('reel.json'), JSON.stringify({
    model: MODEL, label: LABEL, readyMs, stage: { x: box.x, y: box.y, width: box.width, height: box.height }, stills,
  }, null, 2))
  expect(errors).toEqual([])
})
