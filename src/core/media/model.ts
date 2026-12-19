/** Display time for a media element, including its unloaded/live states. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const minutes = Math.floor(seconds / 60)
  const remaining = Math.floor(seconds % 60)
  return `${minutes}:${remaining.toString().padStart(2, '0')}`
}

export function clampPercent(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
}

export function clampUnit(value: number): number {
  return clampPercent(value * 100) / 100
}

/** A horizontal range rises left-to-right; a vertical range rises bottom-to-top. */
export function pointerPercent(
  position: number,
  start: number,
  length: number,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): number {
  if (!Number.isFinite(length) || length <= 0) return 0
  return clampPercent(((orientation === 'vertical' ? start + length - position : position - start) / length) * 100)
}

export function normalizePeaks(samples: readonly number[]): number[] {
  let highest = 1
  for (const sample of samples) {
    if (Number.isFinite(sample)) highest = Math.max(highest, sample)
  }
  return samples.map((sample) => clampUnit(sample / highest))
}

export function playbackProgress(currentTime: number, duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? clampPercent((currentTime / duration) * 100) : 0
}

export function remainingTime(currentTime: number, duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? Math.max(duration - currentTime, 0) : 0
}

export type PlaybackQueueStatus = 'idle' | 'playing' | 'paused' | 'ended'

export function queueItemStatus(index: number, currentIndex: number, status: PlaybackQueueStatus): string {
  if (index === currentIndex) {
    return status === 'playing' ? 'Playing' : status === 'paused' ? 'Paused' : status === 'ended' ? 'Finished' : 'Current'
  }
  return currentIndex >= 0 && index < currentIndex ? 'Played' : 'Up next'
}

/** Media positions are seconds. Percentages are confined to the slider boundary. */
export type MediaChapter = { start: number; title: string }

export function chapterStops(chapters: readonly MediaChapter[], duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return []
  const seen = new Set<number>()
  return chapters.filter(({ start, title }) => {
    if (!Number.isFinite(start) || start < 0 || start >= duration || seen.has(start) || !title.trim()) return false
    seen.add(start)
    return true
  }).sort((a, b) => a.start - b.start)
}

export function chapterIndex(chapters: readonly MediaChapter[], seconds: number) {
  let low = 0
  let high = chapters.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (chapters[mid].start <= seconds + 0.0001) low = mid + 1
    else high = mid
  }
  return low - 1
}

export function adjacentChapter(chapters: readonly MediaChapter[], seconds: number, forward: boolean) {
  // Close to a boundary, go back one chapter. Farther in, replay the current one.
  // Limit the grace period on short chapters so none are skipped.
  const index = chapterIndex(chapters, seconds)
  if (forward) return chapters[index + 1]?.start
  const current = chapters[index]
  if (!current) return 0
  const next = chapters[index + 1]
  const grace = next ? Math.min(10, (next.start - current.start) / 2) : 10
  return seconds - current.start >= grace ? current.start : chapters[index - 1]?.start ?? 0
}

export function bufferedSpans(ranges: TimeRanges | undefined, duration: number) {
  const spans: { start: number; width: number }[] = []
  if (!ranges || !Number.isFinite(duration) || duration <= 0) return spans
  for (let i = 0; i < ranges.length; i++) {
    const start = playbackProgress(ranges.start(i), duration)
    const end = playbackProgress(ranges.end(i), duration)
    if (end > start) spans.push({ start, width: end - start })
  }
  return spans
}
