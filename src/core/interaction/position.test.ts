import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { placeCanvasOverlay, positionOverlay } from './position'

describe('positionOverlay', () => {
  const overlay = { width: 80, height: 40 }
  const viewport = { width: 300, height: 200 }

  it('places below an anchor when there is room', () => {
    expect(positionOverlay({ top: 20, bottom: 40, left: 15, right: 35, width: 20, height: 20 }, overlay, viewport)).toEqual({ top: 48, left: 15, side: 'bottom' })
  })

  it('flips before clipping and clamps inside the viewport', () => {
    const position = positionOverlay({ top: 175, bottom: 195, left: 290, right: 300, width: 10, height: 20 }, overlay, viewport)
    expect(position).toEqual({ top: 127, left: 212, side: 'top' })
  })
})

describe('placeCanvasOverlay', () => {
  const anchor = { left: 80, top: 80, right: 120, bottom: 120, width: 40, height: 40 }
  const label = { width: 55, height: 24 }
  const viewport = { width: 200, height: 200 }

  it('reserves nearby labels and tools before using the other axis', () => {
    const below = placeCanvasOverlay(anchor, label, viewport)!
    expect(below.top).toBe(128)
    const above = placeCanvasOverlay(anchor, label, viewport, [below])!
    expect(above.bottom).toBe(72)
    expect(placeCanvasOverlay(anchor, label, viewport, [below, above])?.left).toBe(128)
  })

  it('yields to a dock for full, unmeasured or offscreen content', () => {
    expect(placeCanvasOverlay(anchor, viewport, viewport)).toBeNull()
    expect(placeCanvasOverlay(anchor, label, viewport, [{ ...anchor, top: 0, left: 0, right: 200, bottom: 200 }])).toBeNull()
    expect(placeCanvasOverlay(anchor, { width: NaN, height: 1 }, viewport)).toBeNull()
    expect(placeCanvasOverlay({ ...anchor, top: 220, bottom: 260 }, label, viewport)).toBeNull()
  })
})

it('only returns in-bounds placements clear of the anchor and reserved controls', () => {
  const rectangle = fc.record({
    left: fc.integer({ min: -30, max: 300 }), top: fc.integer({ min: -30, max: 250 }),
    width: fc.integer({ min: 1, max: 120 }), height: fc.integer({ min: 1, max: 100 }),
  }).map(r => ({ ...r, right: r.left + r.width, bottom: r.top + r.height }))
  fc.assert(fc.property(rectangle, fc.array(rectangle, { maxLength: 8 }), (anchor, reserved) => {
    const result = placeCanvasOverlay(anchor, { width: 80, height: 28 }, { width: 300, height: 250 }, reserved)
    if (!result) return
    expect(result.left >= 8 && result.top >= 8 && result.right <= 292 && result.bottom <= 242).toBe(true)
    for (const r of [anchor, ...reserved]) {
      expect(result.right + 8 <= r.left || result.bottom + 8 <= r.top ||
        result.top >= r.bottom + 8 || result.left >= r.right + 8).toBe(true)
    }
  }), { numRuns: 500 })
})
