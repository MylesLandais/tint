import { describe, expect, it } from 'vitest'
import { projectSurfacePoint } from './surface'

describe('projectSurfacePoint (RenderSurface coordinate mapping)', () => {
  it('maps center and corners accurately when pillarboxed in a wide container', () => {
    // 16:9 content (1280x720) inside a 1600x720 box -> 160px pillarbox on each side
    const rect = { left: 100, top: 50, width: 1600, height: 720 }
    expect(projectSurfacePoint(rect, 1280, 720, 100 + 800, 50 + 360)).toEqual({ x: 0.5, y: 0.5 })
    expect(projectSurfacePoint(rect, 1280, 720, 100 + 160, 50)).toEqual({ x: 0, y: 0 })
    expect(projectSurfacePoint(rect, 1280, 720, 100 + 1440, 50 + 720)).toEqual({ x: 1, y: 1 })
    // Clamps points outside letterbox bars cleanly to [0, 1]
    expect(projectSurfacePoint(rect, 1280, 720, 100, 50)).toEqual({ x: 0, y: 0 })
    expect(projectSurfacePoint(rect, 1280, 720, 1700, 770)).toEqual({ x: 1, y: 1 })
  })

  it('maps accurately when letterboxed in a tall container', () => {
    // 16:9 content inside 640x720 box -> rendered height 360, top/bottom 180px bars
    const rect = { left: 0, top: 0, width: 640, height: 720 }
    expect(projectSurfacePoint(rect, 1280, 720, 320, 360)).toEqual({ x: 0.5, y: 0.5 })
    expect(projectSurfacePoint(rect, 1280, 720, 0, 180)).toEqual({ x: 0, y: 0 })
    expect(projectSurfacePoint(rect, 1280, 720, 640, 540)).toEqual({ x: 1, y: 1 })
  })

  it('returns null for degenerate container dimensions', () => {
    expect(projectSurfacePoint({ left: 0, top: 0, width: 0, height: 720 }, 1280, 720, 10, 10)).toBeNull()
    expect(projectSurfacePoint({ left: 0, top: 0, width: 640, height: -5 }, 1280, 720, 10, 10)).toBeNull()
  })
})
