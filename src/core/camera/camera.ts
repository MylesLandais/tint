/**
 * One camera for every pannable, zoomable surface: graphs, maps and canvases.
 *
 * A camera is where you are looking. A viewport is the screen rectangle you
 * look through. Screen position = world position × zoom + (x, y), in CSS
 * pixels from the viewport's top-left corner. Surfaces whose world y-axis
 * points up flip it before projecting (see `flipY`).
 */
export type Camera = { x: number; y: number; zoom: number }
export type Point = { x: number; y: number }
export type Viewport = { width: number; height: number }
export type WorldBounds = { minX: number; minY: number; maxX: number; maxY: number }
export type ZoomLimits = { min: number; max: number }

export const DEFAULT_ZOOM_LIMITS: ZoomLimits = { min: 0.02, max: 8 }
/** Pointer travel, in CSS pixels, before a press becomes a drag rather than a click. */
export const DRAG_THRESHOLD = 3

export const IDENTITY_CAMERA: Camera = { x: 0, y: 0, zoom: 1 }

export function clampZoom(zoom: number, limits: ZoomLimits = DEFAULT_ZOOM_LIMITS): number {
  return Math.max(limits.min, Math.min(limits.max, zoom))
}

export function worldToScreen(world: Point, camera: Camera): Point {
  return { x: world.x * camera.zoom + camera.x, y: world.y * camera.zoom + camera.y }
}

export function screenToWorld(screen: Point, camera: Camera): Point {
  return { x: (screen.x - camera.x) / camera.zoom, y: (screen.y - camera.y) / camera.zoom }
}

/** Mirror a y-up world into the y-down plane the camera projects. Applying it twice is a no-op. */
export function flipY(world: Point, yAxisUp: boolean): Point {
  return yAxisUp ? { x: world.x, y: -world.y } : world
}

export function flipBoundsY(bounds: WorldBounds, yAxisUp: boolean): WorldBounds {
  return yAxisUp ? { minX: bounds.minX, maxX: bounds.maxX, minY: -bounds.maxY, maxY: -bounds.minY } : bounds
}

export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { x: camera.x + dx, y: camera.y + dy, zoom: camera.zoom }
}

/** Zoom by `factor`, keeping the world point under `focal` in place. Unchanged at a limit. */
export function zoomAt(camera: Camera, focal: Point, factor: number, limits: ZoomLimits = DEFAULT_ZOOM_LIMITS): Camera {
  const zoom = clampZoom(camera.zoom * factor, limits)
  if (zoom === camera.zoom) return camera
  const ratio = zoom / camera.zoom
  return { x: focal.x - (focal.x - camera.x) * ratio, y: focal.y - (focal.y - camera.y) * ratio, zoom }
}

/** The world point at the viewport's center. */
export function centerOf(camera: Camera, viewport: Viewport): Point {
  return screenToWorld({ x: viewport.width / 2, y: viewport.height / 2 }, camera)
}

/** A camera showing `world` at the viewport's center. */
export function centeredOn(world: Point, zoom: number, viewport: Viewport): Camera {
  return { x: viewport.width / 2 - world.x * zoom, y: viewport.height / 2 - world.y * zoom, zoom }
}

/** Fit `bounds` inside the viewport with `padding` pixels on each side. */
export function fitBounds(
  bounds: WorldBounds, viewport: Viewport,
  { padding = 48, limits = DEFAULT_ZOOM_LIMITS }: { padding?: number; limits?: ZoomLimits } = {},
): Camera {
  const spanX = Math.max(1, bounds.maxX - bounds.minX)
  const spanY = Math.max(1, bounds.maxY - bounds.minY)
  const zoom = clampZoom(Math.min(
    Math.max(1, viewport.width - padding * 2) / spanX,
    Math.max(1, viewport.height - padding * 2) / spanY,
  ), limits)
  return centeredOn({ x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }, zoom, viewport)
}

/** Keep the same world point centered when the viewport changes size. */
export function resizeViewport(camera: Camera, from: Viewport, to: Viewport): Camera {
  return centeredOn(centerOf(camera, from), camera.zoom, to)
}

/**
 * One zoom step from a wheel or trackpad event. Mouse notches and trackpad
 * deltas both scale smoothly; a single event never more than halves or doubles.
 */
export function wheelZoomFactor(event: { deltaY: number; deltaMode?: number }): number {
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1)
  return Math.max(0.5, Math.min(2, Math.exp(-pixels * 0.0015)))
}

/** A background drag that pans the camera. A press without movement stays a click. */
export type PanDrag = { pointerId: number; start: Point; origin: Camera; moved: boolean }

export function startPan(pointerId: number, start: Point, origin: Camera): PanDrag {
  return { pointerId, start, origin, moved: false }
}

export function movePan(drag: PanDrag, point: Point): { drag: PanDrag; camera: Camera } {
  const dx = point.x - drag.start.x
  const dy = point.y - drag.start.y
  const moved = drag.moved || Math.hypot(dx, dy) > DRAG_THRESHOLD
  return { drag: moved === drag.moved ? drag : { ...drag, moved }, camera: panBy(drag.origin, dx, dy) }
}
