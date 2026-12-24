import { describe, expect, it } from 'vitest'
import {
  centerOf, centeredOn, fitBounds, flipBoundsY, flipY, movePan, panBy, resizeViewport,
  screenToWorld, startPan, wheelZoomFactor, worldToScreen, zoomAt, type Camera,
} from './camera'

// A fixed spread of cameras and points, including fractional and negative values.
const cameras: Camera[] = [
  { x: 0, y: 0, zoom: 1 }, { x: -4200.5, y: 310.25, zoom: 0.05 }, { x: 77, y: -999, zoom: 5.9 },
  { x: 12.125, y: 4800, zoom: 0.333 },
]
const points = [{ x: 0, y: 0 }, { x: -5000, y: 2500.75 }, { x: 4999.5, y: -0.001 }, { x: 13, y: 37 }]
const factors = [0.2, 0.9, 1.1, 2.5, 5]
const close = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('camera', () => {
  it('projection and unprojection are inverses', () => {
    for (const camera of cameras) for (const world of points) {
      close(screenToWorld(worldToScreen(world, camera), camera), world)
    }
  })

  it('zooming keeps the world point under the focal point fixed and respects limits', () => {
    const limits = { min: 0.05, max: 6 }
    for (const camera of cameras) for (const focal of points) for (const factor of factors) {
      const next = zoomAt(camera, focal, factor, limits)
      expect(next.zoom).toBeGreaterThanOrEqual(limits.min)
      expect(next.zoom).toBeLessThanOrEqual(limits.max)
      close(screenToWorld(focal, next), screenToWorld(focal, camera))
    }
    const atLimit: Camera = { x: 1, y: 2, zoom: 2 }
    expect(zoomAt(atLimit, { x: 0, y: 0 }, 1.5, { min: 0.25, max: 2 })).toBe(atLimit)
  })

  it('fits bounds inside the padded viewport, centered', () => {
    const viewport = { width: 800, height: 600 }
    const camera = fitBounds({ minX: 100, minY: 200, maxX: 500, maxY: 400 }, viewport, { padding: 50 })
    expect(camera.zoom).toBeCloseTo(1.75)
    close(centerOf(camera, viewport), { x: 300, y: 300 })
    close(worldToScreen({ x: 100, y: 300 }, camera), { x: 50, y: 300 })
  })

  it('keeps the centered point when the viewport resizes', () => {
    const camera = centeredOn({ x: 40, y: -10 }, 2, { width: 400, height: 300 })
    close(centerOf(resizeViewport(camera, { width: 400, height: 300 }, { width: 900, height: 500 }), { width: 900, height: 500 }), { x: 40, y: -10 })
  })

  it('flips a y-up world so up is up on screen', () => {
    const camera = centeredOn({ x: 0, y: 0 }, 1, { width: 200, height: 200 })
    expect(worldToScreen(flipY({ x: 0, y: 50 }, true), camera).y).toBe(50)
    expect(flipBoundsY({ minX: 0, maxX: 1, minY: 10, maxY: 20 }, true)).toEqual({ minX: 0, maxX: 1, minY: -20, maxY: -10 })
  })

  it('pans by the pointer travel and becomes a drag past the threshold', () => {
    const drag = startPan(1, { x: 10, y: 10 }, { x: 0, y: 0, zoom: 1 })
    const small = movePan(drag, { x: 12, y: 11 })
    expect(small.drag.moved).toBe(false)
    const far = movePan(small.drag, { x: 30, y: 4 })
    expect(far.drag.moved).toBe(true)
    expect(far.camera).toEqual(panBy({ x: 0, y: 0, zoom: 1 }, 20, -6))
  })

  it('scales wheel input smoothly and bounds one event', () => {
    expect(wheelZoomFactor({ deltaY: -100 })).toBeGreaterThan(1)
    expect(wheelZoomFactor({ deltaY: 100 })).toBeLessThan(1)
    expect(wheelZoomFactor({ deltaY: 3, deltaMode: 1 })).toBeCloseTo(wheelZoomFactor({ deltaY: 48 }))
    expect(wheelZoomFactor({ deltaY: -100_000 })).toBe(2)
  })
})
