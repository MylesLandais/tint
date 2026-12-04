/**
 * Runtime validation for spatial frames, geometry, and command envelopes.
 * Compile-time TypeScript types do not validate wire bytes or user input.
 */
import type { FrameBounds, Geometry, Position, PresentationCommand, SpatialFrame } from './contracts'

export type ValidationResult = { ok: true } | { ok: false; message: string }

export function isFinitePosition(pos: Position, expectedDimension?: 2 | 3): boolean {
  if (!Array.isArray(pos)) return false
  if (pos.length !== 2 && pos.length !== 3) return false
  if (expectedDimension !== undefined && pos.length !== expectedDimension) return false
  return pos.every((value) => typeof value === 'number' && Number.isFinite(value))
}

export function isWithinBounds(pos: Position, bounds?: FrameBounds): boolean {
  if (!bounds) return true
  for (let i = 0; i < pos.length; i++) {
    const min = bounds.min[i]
    const max = bounds.max[i]
    if (min !== undefined && pos[i] < min) return false
    if (max !== undefined && pos[i] > max) return false
  }
  return true
}

export function validateGeometry(geometry: Geometry, frame: SpatialFrame): ValidationResult {
  if (!geometry || typeof geometry !== 'object') {
    return { ok: false, message: 'Geometry is required.' }
  }

  if (geometry.kind === 'point') {
    if (!isFinitePosition(geometry.position, frame.dimension)) {
      return { ok: false, message: `Point position must have ${frame.dimension} finite numbers.` }
    }
    if (!isWithinBounds(geometry.position, frame.bounds)) {
      return { ok: false, message: 'Point lies outside the declared frame bounds.' }
    }
    return { ok: true }
  }

  if (geometry.kind === 'line_string') {
    if (!Array.isArray(geometry.positions) || geometry.positions.length < 2) {
      return { ok: false, message: 'Line string requires at least two positions.' }
    }
    for (const pos of geometry.positions) {
      if (!isFinitePosition(pos, frame.dimension)) {
        return { ok: false, message: 'Line string contains non-finite coordinates.' }
      }
      if (!isWithinBounds(pos, frame.bounds)) {
        return { ok: false, message: 'Line string lies outside the declared frame bounds.' }
      }
    }
    return { ok: true }
  }

  if (geometry.kind === 'polygon') {
    if (!Array.isArray(geometry.rings) || geometry.rings.length === 0) {
      return { ok: false, message: 'Polygon requires at least one exterior ring.' }
    }
    for (const ring of geometry.rings) {
      if (!Array.isArray(ring) || ring.length < 4) {
        return { ok: false, message: 'Polygon ring requires at least 4 positions (closed).' }
      }
      for (const pos of ring) {
        if (!isFinitePosition(pos, frame.dimension)) {
          return { ok: false, message: 'Polygon contains non-finite coordinates.' }
        }
        if (!isWithinBounds(pos, frame.bounds)) {
          return { ok: false, message: 'Polygon lies outside the declared frame bounds.' }
        }
      }
      const first = ring[0]
      const last = ring[ring.length - 1]
      if (first.length !== last.length || first.some((v: number, idx: number) => v !== last[idx])) {
        return { ok: false, message: 'Polygon ring must be closed (first position equals last).' }
      }
    }
    return { ok: true }
  }

  return { ok: false, message: 'Unsupported geometry kind.' }
}

export function geometryBounds(geometry: Geometry): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts: Position[] =
    geometry.kind === 'point'
      ? [geometry.position]
      : geometry.kind === 'line_string'
        ? [...geometry.positions]
        : geometry.rings.flat()

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const p of pts) {
    if (p[0] < minX) minX = p[0]
    if (p[1] < minY) minY = p[1]
    if (p[0] > maxX) maxX = p[0]
    if (p[1] > maxY) maxY = p[1]
  }
  return { minX, minY, maxX, maxY }
}

export function intersectsBounds(
  geometry: Geometry,
  min: readonly [number, number],
  max: readonly [number, number],
): boolean {
  const box = geometryBounds(geometry)
  return !(box.maxX < min[0] || box.minX > max[0] || box.maxY < min[1] || box.minY > max[1])
}

export function validateCommandEnvelope(command: PresentationCommand): ValidationResult {
  if (!command || typeof command !== 'object') {
    return { ok: false, message: 'Command object is required.' }
  }
  if (typeof command.operationId !== 'string' || command.operationId.trim() === '') {
    return { ok: false, message: 'Command requires a non-empty operationId.' }
  }
  if (!command.payload || typeof command.payload !== 'object') {
    return { ok: false, message: 'Command payload is required.' }
  }
  return { ok: true }
}
