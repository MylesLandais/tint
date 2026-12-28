export type OverlaySide = 'top' | 'right' | 'bottom' | 'left'
export type Rect = { top: number; right: number; bottom: number; left: number; width: number; height: number }
export type Size = { width: number; height: number }

/** Fixed-position coordinates for a portaled overlay, with a preferred-side flip. */
export function positionOverlay(
  anchor: Rect,
  overlay: Size,
  viewport: Size,
  preferredSide: OverlaySide = 'bottom',
  gap = 8,
  margin = 8,
): { top: number; left: number; side: OverlaySide } {
  let side = preferredSide
  if (side === 'bottom' && anchor.bottom + gap + overlay.height > viewport.height - margin && anchor.top - gap - overlay.height >= margin) side = 'top'
  else if (side === 'top' && anchor.top - gap - overlay.height < margin && anchor.bottom + gap + overlay.height <= viewport.height - margin) side = 'bottom'
  else if (side === 'right' && anchor.right + gap + overlay.width > viewport.width - margin && anchor.left - gap - overlay.width >= margin) side = 'left'
  else if (side === 'left' && anchor.left - gap - overlay.width < margin && anchor.right + gap + overlay.width <= viewport.width - margin) side = 'right'

  const rawTop = side === 'bottom' ? anchor.bottom + gap : side === 'top' ? anchor.top - overlay.height - gap : anchor.top
  const rawLeft = side === 'right' ? anchor.right + gap : side === 'left' ? anchor.left - overlay.width - gap : anchor.left
  return {
    top: Math.max(margin, Math.min(rawTop, viewport.height - overlay.height - margin)),
    left: Math.max(margin, Math.min(rawLeft, viewport.width - overlay.width - margin)),
    side,
  }
}

/** Place a label or preview in viewport-local pixels. Try the preferred side,
 * its opposite, then the other axis. A null result means use the inspector.
 * Never hide the anchor or another reserved rectangle to force a fit. */
export function placeCanvasOverlay(
  anchor: Rect,
  overlay: Size,
  viewport: Size,
  reserved: readonly Rect[] = [],
  preferred: OverlaySide = 'bottom',
  gap = 8,
): Rect | null {
  const validSize = ({ width, height }: Size) =>
    Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
  if (!validSize(viewport) || !validSize(overlay) || !Number.isFinite(gap) || gap < 0 ||
      overlay.width + 2 * gap > viewport.width || overlay.height + 2 * gap > viewport.height) return null

  const obstacles = [anchor, ...reserved]
  if (obstacles.some(r => ![r.left, r.right, r.top, r.bottom].every(Number.isFinite) ||
      r.left > r.right || r.top > r.bottom)) return null
  if (anchor.right < 0 || anchor.left > viewport.width || anchor.bottom < 0 || anchor.top > viewport.height) return null

  const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
  const cross = preferred === 'top' || preferred === 'bottom' ? 'right' : 'bottom'
  for (const side of [preferred, opposite[preferred], cross, opposite[cross]] as const) {
    const { left, top } = positionOverlay(anchor, overlay, viewport, side, gap, gap)
    const right = left + overlay.width
    const bottom = top + overlay.height
    if (obstacles.every(r => right + gap <= r.left || left >= r.right + gap ||
      bottom + gap <= r.top || top >= r.bottom + gap)) {
      return { ...overlay, left, top, right, bottom }
    }
  }
  return null
}
