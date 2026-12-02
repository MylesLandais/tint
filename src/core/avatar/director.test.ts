import { describe, expect, it } from 'vitest'
import type { AvatarClip } from './contracts'
import { AVATAR_QUEUE_LIMIT, createAvatarDirector, reduceAvatarDirector, type AvatarDirectorEvent, type AvatarDirectorState } from './director'

const clips: AvatarClip[] = [
  { id: 'idle', label: 'idles', kind: 'idle', url: '/idle.vrma' },
  { id: 'wave', label: 'waves', kind: 'gesture', url: '/wave.vrma' },
  { id: 'backflip', label: 'does a backflip', kind: 'dance', url: '/flip.vrma' },
]
const catalog = new Map(clips.map((clip) => [clip.id, clip]))

function run(events: AvatarDirectorEvent[], state: AvatarDirectorState = createAvatarDirector()) {
  const effects = []
  for (const event of events) {
    const result = reduceAvatarDirector(state, event, catalog, 'Maya')
    state = result.state
    effects.push(...result.effects)
  }
  return { state, effects }
}

describe('avatar director', () => {
  it('loops the idle clip, plays a performance once on top, then returns to idle', () => {
    const { state, effects } = run([
      { type: 'setIdle', clip: 'idle' },
      { type: 'perform', performance: { id: 'run-1', clip: 'wave' } },
      { type: 'finished', performance: 'run-1' },
    ])
    expect(effects.map((effect) => effect.type === 'play' ? `play ${effect.clip}${effect.loop ? ' loop' : ''}` : effect.type === 'announce' ? `say ${effect.text}` : effect.type))
      .toEqual(['play idle loop', 'play wave', 'say Maya waves', 'play idle loop'])
    expect(state.playing).toEqual({ clip: 'idle', performance: null })
  })

  it('never performs the same request twice, so replayed history stays still', () => {
    const { effects } = run([
      { type: 'perform', performance: { id: 'run-1', clip: 'wave' } },
      { type: 'finished', performance: 'run-1' },
      { type: 'perform', performance: { id: 'run-1', clip: 'wave' } },
    ])
    expect(effects.filter((effect) => effect.type === 'play')).toHaveLength(1)
  })

  it('queues performances behind the one playing, keeping only the newest few', () => {
    const events: AvatarDirectorEvent[] = [{ type: 'perform', performance: { id: 'p0', clip: 'wave' } }]
    for (let index = 1; index <= AVATAR_QUEUE_LIMIT + 2; index += 1) events.push({ type: 'perform', performance: { id: `p${index}`, clip: 'backflip' } })
    const { state } = run(events)
    expect(state.queue.map((item) => item.id)).toEqual(['p3', 'p4', 'p5'])
    const next = run([{ type: 'finished', performance: 'p0' }], state)
    expect(next.state.playing).toEqual({ clip: 'backflip', performance: 'p3' })
  })

  it('ignores a finished event for a performance that is not playing', () => {
    const { state } = run([{ type: 'perform', performance: { id: 'p1', clip: 'wave' } }, { type: 'finished', performance: 'other' }])
    expect(state.playing?.performance).toBe('p1')
  })

  it('rejects unknown clips without moving', () => {
    const { effects, state } = run([{ type: 'perform', performance: { id: 'p1', clip: 'moonwalk' } }])
    expect(effects).toEqual([{ type: 'reject', performance: 'p1', reason: 'Unknown clip moonwalk' }])
    expect(state.playing).toBeNull()
  })

  it('under reduced motion announces performances, holds the rest pose and drops the queue', () => {
    const playing = run([{ type: 'setIdle', clip: 'idle' }, { type: 'perform', performance: { id: 'p1', clip: 'wave' } }, { type: 'perform', performance: { id: 'p2', clip: 'backflip' } }])
    const reduced = run([{ type: 'setReducedMotion', value: true }, { type: 'perform', performance: { id: 'p3', clip: 'wave' } }], playing.state)
    expect(reduced.effects).toEqual([{ type: 'rest' }, { type: 'announce', clip: 'wave', text: 'Maya waves' }])
    expect(reduced.state.queue).toEqual([])
    expect(reduced.state.playing).toBeNull()
  })

  it('does not restart the idle loop when the same idle is set again', () => {
    const { effects } = run([{ type: 'setIdle', clip: 'idle' }, { type: 'setIdle', clip: 'idle' }])
    expect(effects.filter((effect) => effect.type === 'play')).toHaveLength(1)
  })

  it('keeps a performance playing when the idle clip changes, and returns to the new idle', () => {
    const { state, effects } = run([
      { type: 'perform', performance: { id: 'p1', clip: 'wave' } },
      { type: 'setIdle', clip: 'idle' },
      { type: 'finished', performance: 'p1' },
    ])
    expect(effects.at(-1)).toEqual({ type: 'play', clip: 'idle', loop: true, fadeSeconds: 0.35 })
    expect(state.playing).toEqual({ clip: 'idle', performance: null })
  })
})
