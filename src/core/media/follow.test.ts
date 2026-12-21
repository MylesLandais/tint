import { describe, expect, it } from 'vitest'
import { followMedia } from './follow'

class FakeMedia extends EventTarget {
  currentTime = 0
  playbackRate = 1
  paused = true
  play() { this.paused = false; return Promise.resolve() }
  pause() { this.paused = true }
  emit(name: string) { this.dispatchEvent(new Event(name)) }
}
const element = (media: FakeMedia) => media as unknown as HTMLMediaElement

describe('followMedia', () => {
  it('follows play, pause, seeking and speed at an offset', () => {
    const leader = new FakeMedia(), follower = new FakeMedia()
    followMedia(element(leader), element(follower), { offset: 10 })
    expect(follower.currentTime).toBe(10)
    leader.currentTime = 2
    leader.emit('play')
    expect([follower.paused, follower.currentTime]).toEqual([false, 12])
    leader.playbackRate = 1.5
    leader.emit('ratechange')
    expect(follower.playbackRate).toBe(1.5)
    leader.currentTime = 4
    leader.emit('seeking')
    expect(follower.currentTime).toBe(14)
    leader.emit('pause')
    expect(follower.paused).toBe(true)
  })

  it('corrects only drift beyond the tolerance', () => {
    const leader = new FakeMedia(), follower = new FakeMedia()
    followMedia(element(leader), element(follower), { tolerance: 0.1 })
    leader.currentTime = 1
    follower.currentTime = 1.05
    leader.emit('timeupdate')
    expect(follower.currentTime).toBe(1.05)
    follower.currentTime = 1.3
    leader.emit('timeupdate')
    expect(follower.currentTime).toBe(1)
  })

  it('waits while the leader has no data and stops when released', () => {
    const leader = new FakeMedia(), follower = new FakeMedia()
    const release = followMedia(element(leader), element(follower))
    leader.emit('play')
    leader.emit('waiting')
    expect(follower.paused).toBe(true)
    leader.emit('playing')
    expect(follower.paused).toBe(false)
    release()
    expect(follower.paused).toBe(true)
    leader.emit('play')
    expect(follower.paused).toBe(true)
  })
})
