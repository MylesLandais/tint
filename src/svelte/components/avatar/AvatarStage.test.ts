import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AvatarClip } from '../../../core/avatar'
import AvatarStage from './AvatarStage.svelte'

// WebGL is not available in jsdom: the renderer is replaced by a recorder.
const engine = vi.hoisted(() => ({
  instances: [] as Array<Record<string, unknown> & { onFinished: (clip: string) => void }>,
  load: { reject: null as Error | null, pending: new Map<string, { resolve: () => void; reject: (error: Error) => void }>(), deferred: false },
}))

vi.mock('./engine', () => ({
  AvatarEngine: class {
    onFinished: (clip: string) => void = () => {}
    onModelInfo: (info: unknown) => void = () => {}
    inspection: unknown = null
    calls: string[] = []
    constructor() { engine.instances.push(this as never) }
    setFraming() {}
    setInteractive() {}
    setPaused(paused: boolean) { this.calls.push(`paused ${paused}`) }
    setMood(mood: string, intensity: number) { this.calls.push(`mood ${mood} ${intensity}`) }
    setSpeech(element: HTMLMediaElement | null) { this.calls.push(`speech ${element ? element.id : 'none'}`) }
    setReducedMotion(reduced: boolean) { this.calls.push(`reduced ${reduced}`) }
    setInspection(inspection: unknown) { this.inspection = inspection }
    preload() {}
    loadModel(url: string) {
      this.calls.push(`load ${url}`)
      if (engine.load.deferred) return new Promise<void>((resolve, reject) => { engine.load.pending.set(url, { resolve, reject }) })
      return engine.load.reject ? Promise.reject(engine.load.reject) : Promise.resolve()
    }
    play(clip: AvatarClip, loop: boolean) { this.calls.push(`play ${clip.id}${loop ? ' loop' : ''}`); return Promise.resolve() }
    rest() { this.calls.push('rest') }
    dispose() {}
  },
}))

const clips: AvatarClip[] = [
  { id: 'idle', label: 'idles', kind: 'idle', url: '/idle.vrma' },
  { id: 'wave', label: 'waves', kind: 'gesture', url: '/wave.vrma' },
]

function reducedMotion(matches: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches, addEventListener() {}, removeEventListener() {} })
}

beforeEach(() => {
  engine.instances.length = 0
  engine.load.reject = null
  engine.load.deferred = false
  engine.load.pending.clear()
  reducedMotion(false)
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} } as never
})
afterEach(() => vi.restoreAllMocks())

const calls = () => (engine.instances[0]?.calls as string[] | undefined) ?? []

describe('AvatarStage', () => {
  it('names the avatar and says when there is no model', () => {
    render(AvatarStage, { subject: 'Maya', modelUrl: null })
    expect(screen.getByRole('img', { name: 'Maya, 3D avatar' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('No avatar model for Maya.')
  })

  it('passes developer inspection to the engine and reports what the model offers', async () => {
    const onModelInfo = vi.fn()
    const inspection = { wireframe: true, springResponse: { hair: 0.5 } }
    render(AvatarStage, { subject: 'Maya', modelUrl: '/maya.vrm', inspection, onModelInfo })
    await waitFor(() => expect(engine.instances[0]?.inspection).toEqual(inspection))
    const info = { expressions: ['aa', 'happy'], springGroups: ['hair'], joints: 4, colliders: 2 }
    ;(engine.instances[0] as unknown as { onModelInfo: (info: unknown) => void }).onModelInfo(info)
    expect(onModelInfo).toHaveBeenCalledWith(info)
  })

  it('shows a load failure as text instead of an empty canvas', async () => {
    engine.load.reject = new Error('The model is not a VRM humanoid.')
    render(AvatarStage, { subject: 'Maya', modelUrl: '/broken.vrm' })
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Could not show Maya's avatar: The model is not a VRM humanoid."))
  })

  it('loops the idle, plays a live performance once, announces it and returns to idle', async () => {
    const onPerformanceEnd = vi.fn()
    const view = render(AvatarStage, { subject: 'Maya', modelUrl: '/maya.vrm', clips, idle: 'idle', onPerformanceEnd })
    await waitFor(() => expect(calls()).toContain('play idle loop'))
    await view.rerender({ subject: 'Maya', modelUrl: '/maya.vrm', clips, idle: 'idle', onPerformanceEnd, performance: { id: 'run-1', clip: 'wave' } })
    await waitFor(() => expect(calls()).toContain('play wave'))
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Maya waves.'))
    engine.instances[0]!.onFinished('wave')
    await waitFor(() => expect(onPerformanceEnd).toHaveBeenCalledWith('run-1'))
    console.log("CALLS", JSON.stringify(calls()))
    expect(calls().filter((call) => call === "play idle loop")).toHaveLength(2)
  })

  it('loads a model once, and ignores a superseded load that settles late', async () => {
    engine.load.deferred = true
    const view = render(AvatarStage, { subject: 'Maya', modelUrl: '/old.vrm' })
    await waitFor(() => expect(calls()).toContain('load /old.vrm'))
    await view.rerender({ subject: 'Maya', modelUrl: '/new.vrm' })
    await waitFor(() => expect(calls()).toContain('load /new.vrm'))
    engine.load.pending.get('/new.vrm')!.resolve()
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    engine.load.pending.get('/old.vrm')!.reject(new Error('late failure'))
    await view.rerender({ subject: 'Maya', modelUrl: '/new.vrm', idle: null })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByRole('status')).toBeNull()
    expect(calls().filter((call) => call.startsWith('load'))).toEqual(['load /old.vrm', 'load /new.vrm'])
  })

  it('offers a pause control while animating (WCAG 2.2.2)', async () => {
    render(AvatarStage, { subject: 'Maya', modelUrl: '/maya.vrm', clips, idle: 'idle' })
    const pause = await screen.findByRole('button', { name: 'Pause motion' })
    expect(pause).toHaveAttribute('aria-pressed', 'false')
    await fireEvent.click(pause)
    expect(screen.getByRole('button', { name: 'Play motion' })).toHaveAttribute('aria-pressed', 'true')
    expect(calls()).toContain('paused true')
  })

  it('passes mood and the speech element to the renderer', async () => {
    const view = render(AvatarStage, { subject: 'Maya', modelUrl: '/maya.vrm' })
    await waitFor(() => expect(calls()).toContain('mood neutral 1'))
    expect(calls()).toContain('speech none')
    const audio = document.createElement('audio')
    audio.id = 'reply'
    await view.rerender({ subject: 'Maya', modelUrl: '/maya.vrm', mood: 'happy', moodIntensity: 0.6, speech: audio })
    await waitFor(() => expect(calls()).toContain('mood happy 0.6'))
    expect(calls()).toContain('speech reply')
    await view.rerender({ subject: 'Maya', modelUrl: '/maya.vrm', mood: 'happy', moodIntensity: 0.6, speech: null })
    await waitFor(() => expect(calls().at(-1)).toBe('speech none'))
    expect(calls().filter((call) => call.startsWith('load'))).toEqual(['load /maya.vrm'])
  })

  it('offers a pause control for the face even with no clips', async () => {
    render(AvatarStage, { subject: 'Maya', modelUrl: '/maya.vrm' })
    expect(await screen.findByRole('button', { name: 'Pause motion' })).toBeInTheDocument()
  })

  it('under reduced motion announces a performance without playing it', async () => {
    reducedMotion(true)
    const onPerformanceEnd = vi.fn()
    const view = render(AvatarStage, { subject: 'Maya', modelUrl: '/maya.vrm', clips, idle: 'idle', onPerformanceEnd })
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    await view.rerender({ subject: 'Maya', modelUrl: '/maya.vrm', clips, idle: 'idle', onPerformanceEnd, performance: { id: 'run-2', clip: 'wave' } })
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Maya waves.'))
    expect(calls().some((call) => call.startsWith('play'))).toBe(false)
    expect(onPerformanceEnd).toHaveBeenCalledWith('run-2')
    expect(screen.queryByRole('button', { name: 'Pause motion' })).toBeNull()
  })
})
