import type { AvatarClip, AvatarPerformance } from './contracts'

/**
 * The avatar director: a pure state machine that decides which clip plays.
 * An idle clip loops underneath; performances play once on top, queue behind
 * each other, and return to idle when they finish. The renderer executes the
 * effects; it never decides what to play.
 */

/** At most this many performances wait behind the one playing. */
export const AVATAR_QUEUE_LIMIT = 3
/** Performance ids remembered so a replayed event is not performed twice. */
export const AVATAR_SEEN_LIMIT = 128
/** Crossfade between clips, in seconds. */
export const AVATAR_CROSSFADE_SECONDS = 0.35

export type AvatarDirectorState = {
  idle: string | null
  playing: { clip: string; performance: string | null } | null
  queue: readonly AvatarPerformance[]
  seen: readonly string[]
  reducedMotion: boolean
}

export type AvatarDirectorEvent =
  | { type: 'perform'; performance: AvatarPerformance }
  | { type: 'finished'; performance: string }
  | { type: 'setIdle'; clip: string | null }
  | { type: 'setReducedMotion'; value: boolean }

export type AvatarDirectorEffect =
  | { type: 'play'; clip: string; loop: boolean; fadeSeconds: number }
  | { type: 'rest' }
  | { type: 'announce'; clip: string; text: string }
  | { type: 'reject'; performance: string; reason: string }

export function createAvatarDirector(reducedMotion = false): AvatarDirectorState {
  return { idle: null, playing: null, queue: [], seen: [], reducedMotion }
}

function remember(seen: readonly string[], id: string): readonly string[] {
  const next = [...seen, id]
  return next.length > AVATAR_SEEN_LIMIT ? next.slice(next.length - AVATAR_SEEN_LIMIT) : next
}

/** Play the idle loop, or hold the rest pose when there is none or motion is reduced. */
function settle(state: AvatarDirectorState): { state: AvatarDirectorState; effects: AvatarDirectorEffect[] } {
  if (state.idle && !state.reducedMotion) {
    return {
      state: { ...state, playing: { clip: state.idle, performance: null } },
      effects: [{ type: 'play', clip: state.idle, loop: true, fadeSeconds: AVATAR_CROSSFADE_SECONDS }],
    }
  }
  return { state: { ...state, playing: null }, effects: [{ type: 'rest' }] }
}

function start(
  state: AvatarDirectorState,
  performance: AvatarPerformance,
  clip: AvatarClip,
  subject: string,
): { state: AvatarDirectorState; effects: AvatarDirectorEffect[] } {
  return {
    state: { ...state, playing: { clip: clip.id, performance: performance.id } },
    effects: [
      { type: 'play', clip: clip.id, loop: false, fadeSeconds: AVATAR_CROSSFADE_SECONDS },
      { type: 'announce', clip: clip.id, text: `${subject} ${clip.label}` },
    ],
  }
}

/**
 * Apply one event. `catalog` resolves clip ids; `subject` names the avatar in
 * announcements ("Maya waves").
 */
export function reduceAvatarDirector(
  state: AvatarDirectorState,
  event: AvatarDirectorEvent,
  catalog: ReadonlyMap<string, AvatarClip>,
  subject: string,
): { state: AvatarDirectorState; effects: AvatarDirectorEffect[] } {
  switch (event.type) {
    case 'setIdle': {
      const clip = event.clip && catalog.has(event.clip) ? event.clip : null
      // Re-setting the same idle must not restart the loop mid-motion.
      if (clip === state.idle && (state.playing !== null || !clip || state.reducedMotion)) return { state, effects: [] }
      const next = { ...state, idle: clip }
      // A performance in progress keeps playing; it returns to the new idle.
      return state.playing?.performance ? { state: next, effects: [] } : settle(next)
    }
    case 'setReducedMotion': {
      if (event.value === state.reducedMotion) return { state, effects: [] }
      const next = { ...state, reducedMotion: event.value, queue: event.value ? [] : state.queue }
      return event.value || !state.playing?.performance ? settle(next) : { state: next, effects: [] }
    }
    case 'perform': {
      const { performance } = event
      if (state.seen.includes(performance.id)) return { state, effects: [] }
      const seen = remember(state.seen, performance.id)
      const clip = catalog.get(performance.clip)
      if (!clip) {
        return { state: { ...state, seen }, effects: [{ type: 'reject', performance: performance.id, reason: `Unknown clip ${performance.clip}` }] }
      }
      // Reduced motion: say what happened, do not move.
      if (state.reducedMotion) {
        return { state: { ...state, seen }, effects: [{ type: 'announce', clip: clip.id, text: `${subject} ${clip.label}` }] }
      }
      if (state.playing?.performance) {
        const queue = [...state.queue, performance]
        return { state: { ...state, seen, queue: queue.slice(Math.max(0, queue.length - AVATAR_QUEUE_LIMIT)) }, effects: [] }
      }
      return start({ ...state, seen }, performance, clip, subject)
    }
    case 'finished': {
      if (state.playing?.performance !== event.performance) return { state, effects: [] }
      const [next, ...rest] = state.queue
      const remaining = { ...state, queue: rest }
      const clip = next ? catalog.get(next.clip) : undefined
      return next && clip ? start(remaining, next, clip, subject) : settle(remaining)
    }
  }
}
