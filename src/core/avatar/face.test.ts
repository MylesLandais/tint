import { describe, expect, it } from 'vitest'
import { AvatarFaceController, BlinkScheduler, GazeController, MoodBlender, MouthShaper, MOUTH_KEYS, faceExpressionWrites } from './face'

const rng = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
const voiced = { rms: 0.15, bands: [0.2, 0.8, 0.3] as const }
const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0)

describe('avatar procedural face', () => {
  it('produces deterministic blinks with full closure and idle intervals', () => {
    const a = new BlinkScheduler(rng(42)), b = new BlinkScheduler(rng(42))
    const frames = Array.from({ length: 3600 }, () => a.update(1 / 120))
    expect(frames).toEqual(Array.from({ length: 3600 }, () => b.update(1 / 120)))
    expect(Math.max(...frames)).toBeGreaterThan(0.95)
    expect(frames.slice(0, 240).every(v => v === 0)).toBe(true)
    expect(frames.every(v => v >= 0 && v <= 1)).toBe(true)
  })

  it('can schedule a double blink without a continuous closure', () => {
    const values = [0, 0, 0.5]
    const blink = new BlinkScheduler(() => values.shift() ?? 0.5)
    const frames = Array.from({ length: 600 }, () => blink.update(0.005))
    expect(frames[409]).toBeGreaterThan(0.9)
    expect(frames[440]).toBe(0)
    expect(frames[469]).toBeGreaterThan(0.9)
  })

  it('keeps the mouth shut for quiet audio and closes it after speech stops', () => {
    const mouth = new MouthShaper()
    const quiet = { ...voiced, rms: 0.002 }
    expect(sum(mouth.update(1 / 60, quiet))).toBe(0)
    for (let i = 0; i < 20; i++) mouth.update(1 / 60, voiced)
    expect(sum(mouth.update(1 / 60, voiced))).toBeGreaterThan(0.9)
    let frames = 0
    while (sum(mouth.update(1 / 60, null)) > 0) frames++
    expect(frames).toBeLessThan(12)
  })

  it('maps band shares to vowels like the maya-unified lip sync', () => {
    const mid = MouthShaper.targets({ rms: 0.5, bands: [0, 1, 0] })
    expect(mid.aa).toBe(1)
    expect(mid.ee).toBeCloseTo(0.55)
    expect(mid.ih).toBeCloseTo(0.2)
    expect(mid.oh).toBeCloseTo(0.15)
    expect(mid.ou).toBe(0)
    const low = MouthShaper.targets({ rms: 0.05, bands: [1, 0, 0] })
    expect(low.oh).toBeCloseTo(0.3)
    expect(low.ou).toBeCloseTo(0.285)
    expect(low.aa).toBeCloseTo(0.075)
    expect(sum(MouthShaper.targets({ rms: 0.001, bands: [1, 1, 1] }))).toBe(0)
  })

  it('keeps mouth weights finite and bounded through band changes', () => {
    const mouth = new MouthShaper()
    for (let i = 0; i < 120; i++) {
      const bands = [0, 0, 0] as [number, number, number]
      bands[i % 3] = 1
      const result = mouth.update(1 / 60, { rms: 1, bands })
      expect(MOUTH_KEYS.every(k => Number.isFinite(result[k]) && result[k] >= 0 && result[k] <= 1)).toBe(true)
    }
    const odd = mouth.update(Number.NaN, { rms: Number.NaN, bands: [Number.NaN, -1, Infinity] })
    expect(MOUTH_KEYS.every(k => Number.isFinite(odd[k]) && odd[k] >= 0 && odd[k] <= 1)).toBe(true)
  })

  it('crossfades mood in 250 ms and retargets continuously', () => {
    const mood = new MoodBlender()
    mood.setMood('happy', 0.8)
    expect(mood.update(0.125).happy).toBeCloseTo(0.4)
    mood.setMood('thinking', 0.6)
    expect(mood.update(0).happy).toBeCloseTo(0.4)
    const state = mood.update(0.25)
    expect(state.happy).toBe(0)
    expect(state.thinking).toBeCloseTo(0.6)
    mood.setMood('neutral')
    expect(sum(mood.update(0.25))).toBe(0)
  })

  it('does not restart the same target on repeated prop synchronization', () => {
    const mood = new MoodBlender()
    for (let i = 0; i < 15; i++) { mood.setMood('curious', 0.7); mood.update(1 / 60) }
    expect(mood.update(0).curious).toBeCloseTo(0.7)
  })

  it('suppresses saccades under reduced motion without disabling blinks', () => {
    const gaze = new GazeController(() => 0.9)
    for (let i = 0; i < 180; i++) gaze.update(1 / 60)
    expect(Math.abs(gaze.update(1 / 60).yaw)).toBeGreaterThan(0)
    expect(gaze.update(1 / 60, true)).toEqual({ yaw: 0, pitch: 0 })
    const face = new AvatarFaceController(() => 0)
    let peak = 0
    for (let i = 0; i < 360; i++) peak = Math.max(peak, face.update(1 / 120, { speech: null, reducedMotion: true }).blink)
    expect(peak).toBeGreaterThan(0.95)
  })

  it('applies manual eyelid ownership only when requested', () => {
    const manual = new AvatarFaceController(() => 0), standard = new AvatarFaceController(() => 0)
    manual.mood.setMood('happy', 1); standard.mood.setMood('happy', 1)
    let maxManual = 0, maxStandard = 0
    for (let i = 0; i < 360; i++) {
      maxManual = Math.max(maxManual, manual.update(1 / 120, { speech: null, manualEyeOwners: ['happy'] }).blink)
      maxStandard = Math.max(maxStandard, standard.update(1 / 120, { speech: null }).blink)
    }
    expect(maxManual).toBe(0)
    expect(maxStandard).toBeGreaterThan(0.95)
  })
})

describe('faceExpressionWrites', () => {
  const state = {
    mouth: { aa: 0.5, ih: 0, ou: 0, ee: 0.2, oh: 0 },
    blink: 0.8,
    gaze: { yaw: 0, pitch: 0 },
    moods: {
      happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0, curious: 0, thinking: 0.7, playful: 0.5,
      attentive: 0, amused: 0, skeptical: 0, delighted: 0, embarrassed: 0, focused: 0,
    },
  }
  const standard = new Set(['aa', 'ih', 'ou', 'ee', 'oh', 'blink', 'happy', 'angry', 'sad', 'relaxed', 'surprised', 'neutral'])

  it('leaves expressions a playing clip animates to the clip', () => {
    const writes = faceExpressionWrites(state, standard, new Set(['blink', 'happy']))
    expect(writes).not.toHaveProperty('blink')
    expect(writes).not.toHaveProperty('happy')
    expect(writes.aa).toBe(0.5)
  })

  it('falls back to a lighter standard mood, or none, when the model lacks a custom one', () => {
    const writes = faceExpressionWrites(state, standard)
    expect(writes.happy).toBeCloseTo(0.3)
    expect(writes).not.toHaveProperty('thinking')
    expect(writes).not.toHaveProperty('playful')
    const custom = faceExpressionWrites(state, new Set([...standard, 'thinking', 'playful']))
    expect(custom.thinking).toBeCloseTo(0.7)
    expect(custom.playful).toBeCloseTo(0.5)
    expect(custom.happy).toBe(0)
  })

  it('gives each signature mood a reviewed stand-in or none', () => {
    const only = (mood: keyof typeof state.moods) => ({ ...state, moods: { ...Object.fromEntries(Object.keys(state.moods).map((k) => [k, 0])), [mood]: 1 } as typeof state.moods })
    expect(faceExpressionWrites(only('delighted'), standard).happy).toBeCloseTo(1)
    expect(faceExpressionWrites(only('amused'), standard).happy).toBeCloseTo(0.5)
    expect(faceExpressionWrites(only('attentive'), standard).relaxed).toBeCloseTo(0.3)
    const skeptical = faceExpressionWrites(only('skeptical'), standard)
    for (const mood of ['happy', 'angry', 'sad', 'relaxed', 'surprised']) expect(skeptical[mood] ?? 0).toBe(0)
    expect(faceExpressionWrites(only('skeptical'), new Set([...standard, 'skeptical'])).skeptical).toBeCloseTo(1)
  })

  it('never writes an expression the model does not define', () => {
    expect(Object.keys(faceExpressionWrites(state, new Set(['aa'])))).toEqual(['aa'])
  })
})
