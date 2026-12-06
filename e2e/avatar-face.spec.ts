import { existsSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

// Tint ships no VRM model. Point TINT_AVATAR_MODEL at one (a host's packaged
// default works) to run this against a real face.
const MODEL = process.env.TINT_AVATAR_MODEL ?? ''

test.skip(!MODEL || !existsSync(MODEL), 'set TINT_AVATAR_MODEL to a .vrm file to run the avatar face check')
test.describe.configure({ timeout: 90_000 })

/** Three seconds of open vowels: alternating mid-band and low-band tones. */
function vowels(): Buffer {
  const rate = 24_000
  const samples = rate * 3
  const data = Buffer.alloc(samples * 2)
  for (let index = 0; index < samples; index++) {
    const t = index / rate
    const open = Math.floor(t * 4) % 2 === 0
    const tone = open
      ? Math.sin(2 * Math.PI * 800 * t) + 0.6 * Math.sin(2 * Math.PI * 1200 * t)
      : Math.sin(2 * Math.PI * 300 * t) + 0.3 * Math.sin(2 * Math.PI * 600 * t)
    data.writeInt16LE(Math.round(tone * 0.25 * 32767), index * 2)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8)
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34)
  header.write('data', 36); header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

type Probe = { expressions: Record<string, number>; speaking: boolean; mood: string }

async function probe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const probes = (window as unknown as { __tintAvatarProbes: Array<() => Probe> }).__tintAvatarProbes
    return probes.at(-1)!()
  })
}

async function peak(page: Page, names: string[], milliseconds: number): Promise<number> {
  let best = 0
  const end = Date.now() + milliseconds
  while (Date.now() < end) {
    const { expressions } = await probe(page)
    for (const name of names) best = Math.max(best, expressions[name] ?? 0)
    await page.waitForTimeout(40)
  }
  return best
}

test('the avatar blinks, lip-syncs to played speech and holds a mood', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => { (window as unknown as { __tintAvatarProbes: unknown[] }).__tintAvatarProbes = [] })
  await page.route('**/fixtures/avatar.vrm', (route) => route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: readFileSync(MODEL) }))
  await page.route('**/fixtures/vowels.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: vowels() }))

  await page.goto('/#/components/avatar')
  await page.getByLabel('Model URL (.vrm)', { exact: true }).fill('/fixtures/avatar.vrm')
  const stage = page.locator('[data-tint-avatar-stage]')
  await expect(stage).toHaveAttribute('data-status', 'ready', { timeout: 60_000 })

  // Blinks come every 2 to 6 seconds and last 120 ms; polling samples it,
  // so check that a blink happened rather than catching its exact peak.
  expect(await peak(page, ['blink'], 7_000)).toBeGreaterThan(0.3)
  expect(await peak(page, ['aa', 'ih', 'ou', 'ee', 'oh'], 500)).toBe(0)

  await page.getByLabel('Speech audio URL').fill('/fixtures/vowels.wav')
  const audio = page.locator('audio')
  await audio.evaluate((element: HTMLAudioElement) => element.play())
  await expect.poll(async () => (await probe(page)).speaking).toBe(true)
  const open = await peak(page, ['aa', 'ih', 'ou', 'ee', 'oh'], 1_500)
  expect(open).toBeGreaterThan(0.3)
  const { expressions } = await probe(page)
  expect(Object.keys(expressions)).toEqual(expect.arrayContaining(['aa', 'ou', 'oh']))

  // Stopping speech closes the mouth; the element keeps its own controls.
  await audio.evaluate((element: HTMLAudioElement) => element.pause())
  await page.waitForTimeout(400)
  const closed = (await probe(page)).expressions
  expect(Math.max(closed.aa ?? 0, closed.ih ?? 0, closed.ou ?? 0, closed.ee ?? 0, closed.oh ?? 0)).toBe(0)

  await page.getByRole('group', { name: 'Mood' }).getByRole('button', { name: 'happy' }).click()
  await page.waitForTimeout(400)
  expect((await probe(page)).expressions.happy).toBeGreaterThan(0.95)
  await stage.screenshot({ path: testInfo.outputPath('avatar-happy.png') })
  await page.getByRole('group', { name: 'Mood' }).getByRole('button', { name: 'neutral' }).click()
  await page.waitForTimeout(400)
  expect((await probe(page)).expressions.happy).toBe(0)

  // Hiding the stage does not stop speech the host is playing.
  await audio.evaluate((element: HTMLAudioElement) => { element.currentTime = 0; return element.play() })
  await page.getByLabel('Model URL (.vrm)', { exact: true }).fill('')
  await expect(stage).toHaveAttribute('data-status', 'empty')
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false)
  expect(errors).toEqual([])
})
