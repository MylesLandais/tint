import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// jsdom has no Web Audio: a recorder stands in for the graph.
const graph = vi.hoisted(() => ({ sources: 0, connections: [] as string[], state: 'suspended' as AudioContextState }))

class FakeAnalyser {
  fftSize = 2048
  smoothingTimeConstant = 0.8
  get frequencyBinCount() { return this.fftSize / 2 }
  connect(target: { name?: string }) { graph.connections.push(`analyser->${target.name ?? 'node'}`) }
  getFloatTimeDomainData(out: Float32Array) { out.fill(0.5) }
  // Every bin at -20 dB: power 0.01.
  getFloatFrequencyData(out: Float32Array) { out.fill(-20) }
}

class FakeContext {
  sampleRate = 48000
  destination = { name: 'speakers' }
  get state() { return graph.state }
  async resume() { graph.state = 'running' }
  createMediaElementSource() { graph.sources++; return { connect: () => graph.connections.push('source->analyser') } }
  createAnalyser() { return new FakeAnalyser() }
}

function playing(element: HTMLMediaElement) {
  Object.defineProperty(element, 'paused', { value: false, configurable: true })
  Object.defineProperty(element, 'readyState', { value: 4, configurable: true })
}

beforeEach(() => {
  vi.resetModules()
  graph.sources = 0
  graph.connections.length = 0
  graph.state = 'suspended'
  globalThis.AudioContext = FakeContext as never
})
afterEach(() => { delete (globalThis as { AudioContext?: unknown }).AudioContext })

describe('speechTap', () => {
  it('wraps an element once and keeps it routed to the speakers', async () => {
    const { speechTap } = await import('./speech')
    const audio = document.createElement('audio')
    const first = speechTap(audio)
    expect(speechTap(audio)).toBe(first)
    expect(graph.sources).toBe(1)
    expect(graph.connections).toEqual(['source->analyser', 'analyser->speakers'])
  })

  it('reports nothing until the context runs and the element is audible', async () => {
    const { resumeSpeech, speechTap } = await import('./speech')
    const audio = document.createElement('audio')
    const tap = speechTap(audio)!
    playing(audio)
    expect(tap.sample()).toBeNull()
    expect(await resumeSpeech()).toBe('running')
    const sample = tap.sample()!
    expect(sample.rms).toBeCloseTo(0.5)
    // 1024 FFT at 48 kHz: 46.875 Hz per bin; bins 1..9, 10..37, 38..511.
    expect(sample.bands[0]).toBeCloseTo(0.09)
    expect(sample.bands[1]).toBeCloseTo(0.28)
    expect(sample.bands[2]).toBeCloseTo(4.74)
    audio.muted = true
    expect(tap.sample()).toBeNull()
  })

  it('returns no tap when the browser has no Web Audio', async () => {
    delete (globalThis as { AudioContext?: unknown }).AudioContext
    const { speechContextState, speechTap } = await import('./speech')
    expect(speechTap(document.createElement('audio'))).toBeNull()
    expect(speechContextState()).toBe('unsupported')
  })
})
