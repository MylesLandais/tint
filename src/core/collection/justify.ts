// Justified rows for the `justified` gallery variant: every full row fills
// the width exactly, rows stay near a target height, and each item keeps its
// aspect ratio. Pure functions; the gallery measures and renders.

export type JustifiedBox = { index: number; width: number; height: number }
export type JustifiedRow = { height: number; boxes: JustifiedBox[] }

export type JustifyOptions = {
  /** Container width in pixels. */
  width: number
  /** Preferred row height in pixels. */
  targetHeight: number
  gap?: number
  /** Clamp extreme aspects so one panorama or sliver cannot wreck a row. */
  minAspect?: number
  maxAspect?: number
}

/** Width over height, clamped; unknown or invalid sizes are square. */
export function aspectOf(width: number | null | undefined, height: number | null | undefined, min = 0.5, max = 2.5): number {
  const aspect = width && height && width > 0 && height > 0 ? width / height : 1
  return Number.isFinite(aspect) ? Math.min(max, Math.max(min, aspect)) : 1
}

/**
 * Break items into rows. A row closes at whichever break leaves its height
 * nearest the target, so rows neither balloon nor shrink to slivers. The last
 * row is never stretched taller than the target to fill the width.
 */
export function justify(aspects: readonly number[], options: JustifyOptions): JustifiedRow[] {
  const { width, targetHeight, gap = 4, minAspect = 0.5, maxAspect = 2.5 } = options
  if (width <= 0 || targetHeight <= 0 || aspects.length === 0) return []
  const clamped = aspects.map((a) => (Number.isFinite(a) && a > 0 ? Math.min(maxAspect, Math.max(minAspect, a)) : 1))
  const heightOf = (start: number, end: number) => {
    let sum = 0
    for (let i = start; i < end; i++) sum += clamped[i]
    return (width - gap * (end - start - 1)) / sum
  }

  const rows: JustifiedRow[] = []
  const emit = (start: number, end: number, fill: boolean) => {
    const height = fill ? heightOf(start, end) : Math.min(targetHeight, heightOf(start, end))
    const available = width - gap * (end - start - 1)
    const boxes: JustifiedBox[] = []
    let used = 0
    for (let i = start; i < end; i++) {
      // The last box of a filled row takes the rounding remainder, so the row
      // ends flush with the container.
      const w = fill && i === end - 1 ? available - used : Math.round(clamped[i] * height)
      used += w
      boxes.push({ index: i, width: Math.max(1, w), height: Math.round(height) })
    }
    rows.push({ height: Math.round(height), boxes })
  }

  let start = 0
  for (let end = start + 1; end <= clamped.length; end++) {
    const height = heightOf(start, end)
    if (height > targetHeight) continue
    // Adding item `end - 1` took the row at or below target. Keep it if that
    // is closer to the target than closing the row before it.
    const before = end - 1 > start ? heightOf(start, end - 1) : Infinity
    const close = Math.abs(height - targetHeight) <= Math.abs(before - targetHeight) ? end : end - 1
    emit(start, close, true)
    start = close
    end = start
  }
  if (start < clamped.length) emit(start, clamped.length, false)
  return rows
}

/** Next item for arrow-key navigation through justified rows. Up and down
 *  move to the item in the adjacent row whose centre is nearest. */
export function justifiedStep(rows: readonly JustifiedRow[], index: number, key: string, gap = 4): number | null {
  const count = rows.reduce((n, r) => n + r.boxes.length, 0)
  if (count === 0) return null
  const at = Math.min(Math.max(index, 0), count - 1)
  switch (key) {
    case 'ArrowRight': return Math.min(count - 1, at + 1)
    case 'ArrowLeft': return Math.max(0, at - 1)
    case 'Home': return 0
    case 'End': return count - 1
    case 'ArrowUp':
    case 'ArrowDown': {
      const rowAt = rows.findIndex((r) => r.boxes.some((b) => b.index === at))
      const target = rows[rowAt + (key === 'ArrowDown' ? 1 : -1)]
      if (!target) return at
      const centre = (row: JustifiedRow, i: number) =>
        row.boxes.slice(0, i).reduce((x, b) => x + b.width + gap, 0) + row.boxes[i].width / 2
      const from = centre(rows[rowAt], rows[rowAt].boxes.findIndex((b) => b.index === at))
      let best = target.boxes[0]
      let distance = Infinity
      target.boxes.forEach((box, i) => {
        const d = Math.abs(centre(target, i) - from)
        if (d < distance) [best, distance] = [box, d]
      })
      return best.index
    }
    default: return null
  }
}
