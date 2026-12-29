/** Framework-neutral procedural face state. The renderer owns expression bindings. */
import type { AvatarFaceState, AvatarMood, AvatarMouthWeights } from './contracts'

export const MOUTH_KEYS = ['aa', 'ih', 'ou', 'ee', 'oh'] as const
export const MOOD_KEYS = [
  'happy', 'angry', 'sad', 'relaxed', 'surprised', 'curious', 'thinking', 'playful',
  'attentive', 'amused', 'skeptical', 'delighted', 'embarrassed', 'focused',
] as const
export type FaceMoodWeights = Record<(typeof MOOD_KEYS)[number], number>
export type SpeechBands = {
  /** Linear RMS amplitude in [0, 1], measured on the played speech track. */
  rms: number
  /**
   * Linear (not dB) energy summed over three bands of the played speech:
   * below 450 Hz, 450 to 1800 Hz, and above 1800 Hz.
   */
  bands: readonly [low: number, mid: number, high: number]
}

/** Band edges in Hz used by {@link SpeechBands}. */
export const SPEECH_BAND_EDGES_HZ = [450, 1800] as const

type Random = () => number
const unit = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0
const seconds = (dt: number) => Number.isFinite(dt) ? Math.max(0, Math.min(0.25, dt)) : 0
const smooth = (t: number) => { const x = unit(t); return x * x * (3 - 2 * x) }
const ease = (from: number, to: number, dt: number, tau: number) => from + (to - from) * -Math.expm1(-dt / tau)
const mouthZero = (): AvatarMouthWeights => ({ aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 })
const moodZero = (): FaceMoodWeights => Object.fromEntries(MOOD_KEYS.map((key) => [key, 0])) as FaceMoodWeights

/** Simulation-time blink events. Inject a seeded RNG; tick with fixed-step seconds. */
export class BlinkScheduler {
  private now = 0
  private start: number
  private double = false

  private readonly rng: Random

  constructor(rng: Random = Math.random) {
    this.rng = rng
    this.start = this.interval()
  }

  private interval() { return 2 + 4 * unit(this.rng()) }

  reset() {
    this.now = 0
    this.start = this.interval()
    this.double = false
  }

  update(delta: number): number {
    this.now += seconds(delta)
    while (this.now >= this.start + 0.12) {
      // A second blink starts 180 ms after the previous one ended.
      if (!this.double && unit(this.rng()) < 0.10) {
        this.start += 0.30
        this.double = true
      } else {
        this.start += this.interval()
        this.double = false
      }
    }
    const elapsed = this.now - this.start
    if (elapsed < 0) return 0
    // 50 ms close, 70 ms reopen; retain a full closure at the turning point.
    return elapsed <= 0.05 ? smooth(elapsed / 0.05) : 1 - smooth((elapsed - 0.05) / 0.07)
  }
}

/** Small camera-relative angular offsets (radians). Not world-space coordinates. */
export class GazeController {
  private elapsed = 0
  private next: number
  private target = { yaw: 0, pitch: 0 }
  private value = { yaw: 0, pitch: 0 }

  private readonly rng: Random

  constructor(rng: Random = Math.random) {
    this.rng = rng
    this.next = this.interval()
  }

  private interval() { return 0.5 + 1.5 * unit(this.rng()) }

  reset() {
    this.elapsed = 0
    this.next = this.interval()
    this.target = { yaw: 0, pitch: 0 }
    this.value = { yaw: 0, pitch: 0 }
  }

  update(delta: number, reducedMotion = false) {
    const dt = seconds(delta)
    if (reducedMotion) {
      this.target = { yaw: 0, pitch: 0 }
      this.value = { yaw: 0, pitch: 0 }
      this.elapsed = 0
      return { ...this.value }
    }
    this.elapsed += dt
    if (this.elapsed >= this.next) {
      this.elapsed -= this.next
      this.next = this.interval()
      this.target = { yaw: (2 * unit(this.rng()) - 1) * 0.025, pitch: (2 * unit(this.rng()) - 1) * 0.018 }
    }
    this.value.yaw = ease(this.value.yaw, this.target.yaw, dt, 0.075)
    this.value.pitch = ease(this.value.pitch, this.target.pitch, dt, 0.075)
    return { ...this.value }
  }
}

/**
 * Spectrum-to-mouth mapping ported from the maya-unified `VrmLipSync`
 * (`visemesFromSpectrum`, gain 6, smoothing 0.5). The jaw opening follows RMS;
 * the vowel split follows the share of energy in each band. It is a heuristic,
 * not phoneme recognition.
 */
export class MouthShaper {
  private value = mouthZero()
  private speaking = false

  private readonly gain: number
  private readonly smoothing: number

  constructor(gain = 6, smoothing = 0.5) {
    this.gain = gain
    this.smoothing = smoothing
  }

  reset() { this.value = mouthZero(); this.speaking = false }

  /** Vowel targets for one speech sample, before smoothing. */
  static targets(speech: SpeechBands, gain = 6): AvatarMouthWeights {
    const out = mouthZero()
    const open = unit(unit(speech.rms) * gain)
    if (open < 0.02) return out
    const [low, mid, high] = speech.bands.map(v => Number.isFinite(v) ? Math.max(0, v) : 0) as [number, number, number]
    const total = low + mid + high || 1
    const ln = low / total, mn = mid / total, hn = high / total
    out.oh = open * Math.min(1, ln * 1.35 + mn * 0.15)
    out.ou = open * Math.min(1, ln * 0.95)
    out.aa = open * Math.min(1, mn * 1.1 + ln * 0.25)
    out.ee = open * Math.min(1, mn * 0.55 + hn * 0.65)
    out.ih = open * Math.min(1, hn * 1.2 + mn * 0.2)
    const max = Math.max(...MOUTH_KEYS.map(k => out[k]), 0.001)
    if (max > 1) for (const key of MOUTH_KEYS) out[key] /= max
    return out
  }

  /** `null` means no speech is playing: the mouth eases shut. */
  update(delta: number, speech: SpeechBands | null): AvatarMouthWeights {
    const dt = seconds(delta)
    this.speaking = speech !== null && unit(speech.rms) > 0.002
    const targets = this.speaking && speech ? MouthShaper.targets(speech, this.gain) : mouthZero()
    const step = Math.min(1, (1 - this.smoothing) * 0.65 + dt * 14)
    for (const key of MOUTH_KEYS) {
      let v = this.value[key] + (targets[key] - this.value[key]) * step
      if (!this.speaking && v < 0.01) v = 0
      this.value[key] = unit(v)
    }
    return { ...this.value }
  }
}

/** Crossfade the complete mood vector; retargeting mid-fade is continuous. */
export class MoodBlender {
  private from = moodZero()
  private target = moodZero()
  private value = moodZero()
  private elapsed = 0.25

  setMood(mood: AvatarMood, intensity = 1) {
    const target = moodZero()
    // Neutral means no additional affect. Unknown runtime input safely clears.
    if (MOOD_KEYS.includes(mood as (typeof MOOD_KEYS)[number])) target[mood as keyof FaceMoodWeights] = unit(intensity)
    if (MOOD_KEYS.every(k => target[k] === this.target[k])) return
    this.from = { ...this.value }
    this.target = target
    this.elapsed = 0
  }

  reset() { this.from = moodZero(); this.target = moodZero(); this.value = moodZero(); this.elapsed = 0.25 }

  update(delta: number): FaceMoodWeights {
    this.elapsed = Math.min(0.25, this.elapsed + seconds(delta))
    const t = smooth(this.elapsed / 0.25)
    for (const key of MOOD_KEYS) this.value[key] = unit(this.from[key] + t * (this.target[key] - this.from[key]))
    return { ...this.value }
  }
}

export class AvatarFaceController {
  readonly blink: BlinkScheduler
  readonly gaze: GazeController
  readonly mouth = new MouthShaper()
  readonly mood = new MoodBlender()

  constructor(rng: Random = Math.random) {
    this.blink = new BlinkScheduler(rng)
    this.gaze = new GazeController(rng)
  }

  update(delta: number, options: {
    speech: SpeechBands | null
    reducedMotion?: boolean
    /**
     * Only supply moods that own the eyelids WITHOUT a VRM overrideBlink.
     * Otherwise the expression manager performs override arbitration itself.
     */
    manualEyeOwners?: readonly AvatarMood[]
  }): AvatarFaceState {
    const moods = this.mood.update(delta)
    const coverage = unit((options.manualEyeOwners ?? []).reduce((sum, k) => sum + (k === 'neutral' ? 0 : moods[k] ?? 0), 0))
    return {
      mouth: this.mouth.update(delta, options.speech),
      blink: this.blink.update(delta) * (1 - coverage),
      gaze: this.gaze.update(delta, options.reducedMotion),
      moods,
    }
  }

  reset() { this.blink.reset(); this.gaze.reset(); this.mouth.reset(); this.mood.reset() }
}

/**
 * Standard expressions that stand in for a custom mood a model lacks. A mood
 * with neither its own expression nor an entry here shows as neutral.
 */
export const MOOD_FALLBACKS: Partial<Record<(typeof MOOD_KEYS)[number], { expression: string; scale: number }>> = {
  curious: { expression: 'surprised', scale: 0.35 },
  playful: { expression: 'happy', scale: 0.6 },
  attentive: { expression: 'relaxed', scale: 0.3 },
  amused: { expression: 'happy', scale: 0.5 },
  delighted: { expression: 'happy', scale: 1 },
  embarrassed: { expression: 'happy', scale: 0.3 },
}

/**
 * The expression weights the face should write this step. Each channel has
 * one writer: speech owns the mouth, the blink scheduler the eyelids, the mood
 * its expression, and a playing clip every expression it animates. Names the
 * model lacks or the clip animates are left out, never zeroed.
 */
export function faceExpressionWrites(
  state: AvatarFaceState,
  available: ReadonlySet<string>,
  clipOwned: ReadonlySet<string> = new Set(),
): Record<string, number> {
  const writes: Record<string, number> = {}
  const put = (name: string, value: number) => {
    if (available.has(name) && !clipOwned.has(name)) writes[name] = Math.max(writes[name] ?? 0, unit(value))
  }
  for (const key of MOUTH_KEYS) put(key, state.mouth[key])
  put('blink', state.blink)
  for (const key of MOOD_KEYS) {
    const weight = state.moods[key]
    if (available.has(key)) put(key, weight)
    else {
      const fallback = MOOD_FALLBACKS[key]
      if (fallback && !available.has(key)) put(fallback.expression, weight * fallback.scale)
    }
  }
  return writes
}
