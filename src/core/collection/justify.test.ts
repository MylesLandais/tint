import { describe, expect, it } from 'vitest'
import { aspectOf, justify, justifiedStep } from './justify'

describe('justify', () => {
  it('fills every full row exactly and keeps aspect ratios', () => {
    const aspects = [1.5, 0.67, 1, 1.78, 1.33, 0.75, 1.5, 1]
    const rows = justify(aspects, { width: 1000, targetHeight: 200, gap: 8 })
    for (const row of rows.slice(0, -1)) {
      const used = row.boxes.reduce((sum, box) => sum + box.width, 0) + 8 * (row.boxes.length - 1)
      expect(used).toBe(1000)
      for (const box of row.boxes.slice(0, -1)) {
        expect(Math.abs(box.width / box.height - aspects[box.index])).toBeLessThan(0.02)
      }
    }
    expect(rows.flatMap((r) => r.boxes.map((b) => b.index))).toEqual(aspects.map((_, i) => i))
  })

  it('keeps rows near the target instead of shrinking them to slivers', () => {
    const rows = justify([1, 1, 1, 2.5], { width: 1000, targetHeight: 300, gap: 0 })
    // Three squares make a 333px row; adding the panorama would make 181px.
    expect(rows[0].boxes).toHaveLength(3)
    expect(rows[0].height).toBe(333)
  })

  it('never stretches the last row past the target', () => {
    const [row] = justify([1], { width: 1000, targetHeight: 200 })
    expect(row.height).toBe(200)
    expect(row.boxes[0].width).toBe(200)
  })

  it('treats unknown sizes as square and clamps extremes', () => {
    expect(aspectOf(null, null)).toBe(1)
    expect(aspectOf(4000, 100)).toBe(2.5)
    expect(aspectOf(100, 4000)).toBe(0.5)
    expect(justify([1], { width: 0, targetHeight: 200 })).toEqual([])
  })

  it('moves up and down to the nearest item in the adjacent row', () => {
    const rows = [
      { height: 100, boxes: [{ index: 0, width: 600, height: 100 }, { index: 1, width: 392, height: 100 }] },
      { height: 100, boxes: [{ index: 2, width: 300, height: 100 }, { index: 3, width: 692, height: 100 }] },
    ]
    expect(justifiedStep(rows, 1, 'ArrowDown', 8)).toBe(3)
    expect(justifiedStep(rows, 2, 'ArrowUp', 8)).toBe(0)
    expect(justifiedStep(rows, 3, 'ArrowDown', 8)).toBe(3)
    expect(justifiedStep(rows, 1, 'ArrowRight', 8)).toBe(2)
  })
})
