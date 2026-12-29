// Speech taps feed lip sync from an audio or video element without owning its
// playback. `createMediaElementSource` reroutes an element's output through
// the audio graph, and an element can only be wrapped once. Each tap is
// therefore created once per element, stays connected to the speakers for the
// element's lifetime, and is shared by every stage that reads it. Showing,
// hiding or remounting an avatar only adds or drops a reader.
import { SPEECH_BAND_EDGES_HZ, type SpeechBands } from '../../../core/avatar'

export type SpeechContextState = 'running' | 'suspended' | 'closed' | 'unsupported'

const FFT_SIZE = 1024

let context: AudioContext | null = null
const taps = new WeakMap<HTMLMediaElement, SpeechTap>()

function audioContext(): AudioContext | null {
  if (context) return context
  const Context = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return null
  context = new Context()
  return context
}

/** The state of the shared audio context; `suspended` until a user gesture resumes it. */
export function speechContextState(): SpeechContextState {
  return context ? context.state as SpeechContextState : globalThis.AudioContext ? 'suspended' : 'unsupported'
}

/**
 * Resume the shared audio context. Call from a user gesture (a click on
 * "Speak replies", a play button); browsers refuse it otherwise.
 */
export async function resumeSpeech(): Promise<SpeechContextState> {
  const current = audioContext()
  if (!current) return 'unsupported'
  if (current.state === 'suspended') await current.resume()
  return current.state as SpeechContextState
}

/** Reads the loudness and band energy of what an element is playing. */
export class SpeechTap {
  private readonly analyser: AnalyserNode
  private readonly time: Float32Array<ArrayBuffer>
  private readonly frequency: Float32Array<ArrayBuffer>
  private readonly edges: [number, number]
  readonly element: HTMLMediaElement

  constructor(element: HTMLMediaElement, audio: AudioContext) {
    this.element = element
    const source = audio.createMediaElementSource(element)
    this.analyser = audio.createAnalyser()
    this.analyser.fftSize = FFT_SIZE
    this.analyser.smoothingTimeConstant = 0.3
    source.connect(this.analyser)
    // Keep playback audible: the element now plays only through this graph.
    this.analyser.connect(audio.destination)
    this.time = new Float32Array(this.analyser.fftSize)
    this.frequency = new Float32Array(this.analyser.frequencyBinCount)
    const hzPerBin = audio.sampleRate / this.analyser.fftSize
    this.edges = [Math.round(SPEECH_BAND_EDGES_HZ[0] / hzPerBin), Math.round(SPEECH_BAND_EDGES_HZ[1] / hzPerBin)]
  }

  /** Whether the listener can hear the element right now. */
  get audible(): boolean {
    const media = this.element
    return !media.paused && !media.ended && !media.seeking && !media.muted && media.volume > 0
      && media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && context?.state === 'running'
  }

  /** One sample of the speech being heard, or `null` when nothing is. */
  sample(): SpeechBands | null {
    if (!this.audible) return null
    this.analyser.getFloatTimeDomainData(this.time)
    let square = 0
    for (const value of this.time) square += value * value
    const rms = Math.sqrt(square / this.time.length) * Math.min(1, this.element.volume)
    this.analyser.getFloatFrequencyData(this.frequency)
    const bands: [number, number, number] = [0, 0, 0]
    // Bin 0 is DC; skip it.
    for (let bin = 1; bin < this.frequency.length; bin++) {
      const decibels = this.frequency[bin]!
      if (!Number.isFinite(decibels)) continue
      const power = 10 ** (decibels / 10)
      bands[bin < this.edges[0] ? 0 : bin < this.edges[1] ? 1 : 2] += power
    }
    return { rms, bands }
  }
}

/**
 * The tap for an element, created on first use. Returns `null` when the
 * browser has no Web Audio. Hosts should create it once they control the
 * element (before first play), so playback never switches route mid-utterance.
 */
export function speechTap(element: HTMLMediaElement): SpeechTap | null {
  const existing = taps.get(element)
  if (existing) return existing
  const audio = audioContext()
  if (!audio) return null
  const tap = new SpeechTap(element, audio)
  taps.set(element, tap)
  return tap
}
