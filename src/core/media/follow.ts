export type FollowMediaOptions = {
  /** Position in the follower, in seconds, that matches the leader's start. */
  offset?: number
  /** Largest tolerated difference in seconds before the follower is moved. */
  tolerance?: number
}

/**
 * Keep one media element at the position, speed and play state of another.
 *
 * Used where one timeline has several files: a second audio track, or an
 * original beside its edited version. The leader owns the transport. The
 * follower's volume stays with the caller. Returns a function that stops
 * following and pauses the follower.
 */
export function followMedia(
  leader: HTMLMediaElement,
  follower: HTMLMediaElement,
  { offset = 0, tolerance = 0.08 }: FollowMediaOptions = {},
): () => void {
  const target = () => Math.max(0, leader.currentTime + offset)
  const align = (force = false) => {
    if (force || Math.abs(follower.currentTime - target()) > tolerance) follower.currentTime = target()
  }
  const start = () => {
    align(true)
    // A follower that cannot play must not stop the leader.
    try { void Promise.resolve(follower.play()).catch(() => undefined) } catch { /* Not playable. */ }
  }
  const stop = () => { if (!follower.paused) follower.pause() }
  const listeners: [keyof HTMLMediaElementEventMap, () => void][] = [
    ['play', start],
    // The leader is waiting for data; playing on would separate the two.
    ['waiting', stop],
    ['playing', start],
    ['pause', () => { stop(); align(true) }],
    ['ended', stop],
    ['seeking', () => align(true)],
    ['timeupdate', () => align()],
    ['ratechange', () => { follower.playbackRate = leader.playbackRate }],
  ]
  for (const [name, listener] of listeners) leader.addEventListener(name, listener)
  // Setting a position before metadata arrives can be ignored by the browser.
  const ready = () => align(true)
  follower.addEventListener('loadedmetadata', ready)
  follower.playbackRate = leader.playbackRate
  if (leader.paused) align(true)
  else start()
  return () => {
    for (const [name, listener] of listeners) leader.removeEventListener(name, listener)
    follower.removeEventListener('loadedmetadata', ready)
    stop()
  }
}
