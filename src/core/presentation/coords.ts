/**
 * Pure coordinate transforms and camera projection math.
 *
 * Keeps canonical frame coordinates, GTADB tile addressing, and screen pixels
 * explicitly distinct. Adapts the GTADB/NoManPlay tile-addressing contract:
 *   - centered 32,768-unit square: [-16384, 16384]
 *   - 256px tiles, 1,024px logical Z0 plane (4x4 tiles at Z0)
 *   - tiles_per_side = 2^(z + 2), filenames `{z}/{z},{y},{x}.jpg`
 */
import type { GraphViewport } from '../graph/document'
import {
  fitBounds, screenToWorld as cameraScreenToWorld, worldToScreen as cameraWorldToScreen, zoomAt, type Camera,
} from '../camera'
import type { CanvasCamera, Position2D } from './contracts'

export const GTADB_FRAME_HALF_SPAN = 16384
export const GTADB_BASE_DIVISOR = 32
export const GTADB_TILE_SIZE_PX = 256
export const GTADB_MIN_ZOOM = 0
export const GTADB_MAX_ZOOM = 6

/** Convert GTADB game XY coordinates to the 1024x1024 logical Z0 plane. */
export function gtadbToLogicalPlane(game: Position2D): Position2D {
  return [
    (game[0] + GTADB_FRAME_HALF_SPAN) / GTADB_BASE_DIVISOR,
    (GTADB_FRAME_HALF_SPAN - game[1]) / GTADB_BASE_DIVISOR,
  ]
}

/** Inverse of `gtadbToLogicalPlane` without forced integer rounding. */
export function logicalPlaneToGtadb(plane: Position2D): Position2D {
  return [
    plane[0] * GTADB_BASE_DIVISOR - GTADB_FRAME_HALF_SPAN,
    GTADB_FRAME_HALF_SPAN - plane[1] * GTADB_BASE_DIVISOR,
  ]
}

/** Number of tiles per side at GTADB zoom level `z` (`4 * 2^z`). */
export function gtadbTilesPerSide(z: number): number {
  return 1 << (z + 2)
}

/** Format a GTADB tile path (`{z}/{z},{y},{x}.jpg`), or `null` if out of bounds. */
export function gtadbTilePath(z: number, x: number, y: number): string | null {
  if (!Number.isInteger(z) || z < GTADB_MIN_ZOOM || z > GTADB_MAX_ZOOM) return null
  const limit = gtadbTilesPerSide(z)
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= limit || y >= limit) {
    return null
  }
  return `${z}/${z},${y},${x}.jpg`
}

/** Lossless conversion from Tint's existing GraphViewport into the tagged Camera union. */
export function cameraFromGraphViewport(viewport: GraphViewport): Extract<CanvasCamera, { kind: 'orthographic' }> {
  return {
    kind: 'orthographic',
    pan: [viewport.x, viewport.y],
    scale: viewport.zoom,
    rotation: 0,
  }
}

/** Lossless conversion from an orthographic Camera back to GraphViewport. */
export function graphViewportFromCamera(camera: Extract<CanvasCamera, { kind: 'orthographic' }>): GraphViewport {
  return {
    x: camera.pan[0],
    y: camera.pan[1],
    zoom: camera.scale,
  }
}

/**
 * @deprecated Use `Camera` from `@nebula/tint/camera`. Same projection:
 * `panX`/`panY`/`scale` are the camera's `x`/`y`/`zoom`.
 */
export type OrthoTransform = {
  panX: number
  panY: number
  scale: number
}

const toCamera = (transform: OrthoTransform): Camera => ({ x: transform.panX, y: transform.panY, zoom: transform.scale })
const fromCamera = (camera: Camera): OrthoTransform => ({ panX: camera.x, panY: camera.y, scale: camera.zoom })

/** Project canonical 2D coordinates into viewport CSS pixels. */
export function worldToScreen(world: Position2D, transform: OrthoTransform): { x: number; y: number } {
  return cameraWorldToScreen({ x: world[0], y: world[1] }, toCamera(transform))
}

/** Unproject viewport CSS pixels back to canonical 2D coordinates. */
export function screenToWorld(screen: { x: number; y: number }, transform: OrthoTransform): Position2D {
  const world = cameraScreenToWorld(screen, toCamera(transform))
  return [world.x, world.y]
}

/** Zoom smoothly around a focal screen point without drifting the point under the cursor. */
export function zoomAroundScreenPoint(
  transform: OrthoTransform,
  focal: { x: number; y: number },
  nextScale: number,
  minScale = 0.02,
  maxScale = 8,
): OrthoTransform {
  return fromCamera(zoomAt(toCamera(transform), focal, nextScale / transform.scale, { min: minScale, max: maxScale }))
}

/** Compute an orthographic transform that fits a world bounding box inside a viewport. */
export function fitWorldBounds(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  viewport: { width: number; height: number },
  padding = 48,
): OrthoTransform {
  return fromCamera(fitBounds(bounds, viewport, { padding, limits: { min: 0, max: Number.POSITIVE_INFINITY } }))
}
