/**
 * Avatar motion contracts. A host (the Gateway) owns the clip catalog and the
 * model; Tint presents them. Clips are VRM Animation (`.vrma`) files addressed
 * by URL and, when known, by content hash so the stage can refuse bytes that
 * changed underneath a catalog entry.
 */

/** How a clip is used: idles loop underneath, everything else plays once on top. */
export type AvatarClipKind = 'idle' | 'gesture' | 'emotion' | 'dance'

export type AvatarClip = {
  /** Stable catalog id, such as `wave` or `backflip`. */
  id: string
  /** Short present-tense label used in announcements, such as `waves`. */
  label: string
  description?: string
  kind: AvatarClipKind
  url: string
  /** Lowercase hex SHA-256 of the clip bytes, when the host knows it. */
  sha256?: string
}

/**
 * One request to perform a clip. `id` is unique per request (for example the
 * tool run that asked for it), so replaying history never repeats a motion.
 */
export type AvatarPerformance = {
  id: string
  clip: string
}

/** What the stage is doing, for status text and host callbacks. */
export type AvatarStageStatus =
  | { kind: 'empty' }
  | { kind: 'loading' }
  | { kind: 'ready'; playing: string | null }
  | { kind: 'error'; message: string }

/** Semantic affect; individual models may support only a subset. */
export type AvatarMood =
  | 'neutral' | 'happy' | 'angry' | 'sad' | 'relaxed' | 'surprised'
  | 'curious' | 'thinking' | 'playful' | 'attentive' | 'amused' | 'skeptical' | 'delighted' | 'embarrassed' | 'focused'
export type AvatarMouthWeights = Record<'aa' | 'ih' | 'ou' | 'ee' | 'oh', number>
export type AvatarFaceState = {
  mouth: AvatarMouthWeights
  blink: number
  /** Camera-relative offsets in radians. */
  gaze: { yaw: number; pitch: number }
  moods: Record<Exclude<AvatarMood, 'neutral'>, number>
}
