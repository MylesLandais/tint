import type { Position2D, RenderItem } from './contracts'

export type SpatialPointItem = Extract<RenderItem, { kind: 'spatial' }>

export type ProjectedPoint = {
  item: SpatialPointItem
  world: Position2D
  screen: { x: number; y: number }
  selected?: boolean
  dragging?: boolean
}

export type PointCluster =
  | {
      kind: 'single'
      id: string
      item: SpatialPointItem
      world: Position2D
      screen: { x: number; y: number }
      selected: boolean
    }
  | {
      kind: 'cluster'
      id: string
      count: number
      items: SpatialPointItem[]
      screen: { x: number; y: number }
      worldBounds: { min: Position2D; max: Position2D }
      dominantColor?: string
      summary: string
    }

export type ClusterOptions = {
  viewportWidth: number
  viewportHeight: number
  /** Screen-space merge radius in pixels (default 34). */
  radiusPx?: number
  /** Only activate clustering when total point count reaches this threshold (default 18). */
  minItemsToCluster?: number
  /** Padding around viewport in pixels for culling off-screen pins (default 64). */
  cullPaddingPx?: number
  /** Disable clustering entirely when false. */
  enabled?: boolean
}

function summarizeCluster(items: readonly SpatialPointItem[]): string {
  const counts = new Map<string, number>()
  for (const item of items) {
    const label = item.shortLabel ?? item.label
    // Strip purity suffix like " (Pure)" so summary groups cleanly by resource/type
    const base = label.replace(/\s*\((Pure|Normal|Impure)\)\s*$/i, '')
    counts.set(base, (counts.get(base) ?? 0) + 1)
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, n]) => (n > 1 ? `${name} ×${n}` : name))
  const extra = counts.size > 3 ? ` +${counts.size - 3} more` : ''
  return `${items.length} items · ${top.join(', ')}${extra}`
}

/**
 * Fast O(N) screen-space spatial-grid clustering for dense 2D map views.
 * - Sparse maps (< minItemsToCluster) pass through as individual pins untouched.
 * - Selected or actively dragged items are never swallowed into a cluster.
 * - Off-screen items outside the padded viewport are culled when clustering is active.
 */
export function clusterProjectedPoints(
  points: readonly ProjectedPoint[],
  options: ClusterOptions,
): PointCluster[] {
  const {
    viewportWidth,
    viewportHeight,
    radiusPx = 34,
    minItemsToCluster = 18,
    cullPaddingPx = 64,
    enabled = true,
  } = options

  if (!enabled || points.length < minItemsToCluster || radiusPx <= 0) {
    return points.map((p) => ({
      kind: 'single',
      id: p.item.id,
      item: p.item,
      world: p.world,
      screen: p.screen,
      selected: Boolean(p.selected),
    }))
  }

  const out: PointCluster[] = []
  const clusterable: ProjectedPoint[] = []

  for (const p of points) {
    const inView =
      p.screen.x >= -cullPaddingPx &&
      p.screen.x <= viewportWidth + cullPaddingPx &&
      p.screen.y >= -cullPaddingPx &&
      p.screen.y <= viewportHeight + cullPaddingPx

    if (p.selected || p.dragging) {
      out.push({
        kind: 'single',
        id: p.item.id,
        item: p.item,
        world: p.world,
        screen: p.screen,
        selected: Boolean(p.selected),
      })
      continue
    }

    if (!inView) continue
    clusterable.push(p)
  }

  type Acc = {
    sumX: number
    sumY: number
    minWX: number
    maxWX: number
    minWY: number
    maxWY: number
    members: ProjectedPoint[]
  }

  const cellSize = radiusPx
  const radiusSq = radiusPx * radiusPx
  const grid = new Map<string, Acc[]>()
  const clusters: Acc[] = []

  for (const p of clusterable) {
    const cx = Math.floor(p.screen.x / cellSize)
    const cy = Math.floor(p.screen.y / cellSize)

    let best: Acc | null = null
    let bestDistSq = radiusSq

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${cx + dx},${cy + dy}`)
        if (!bucket) continue
        for (const acc of bucket) {
          const ax = acc.sumX / acc.members.length
          const ay = acc.sumY / acc.members.length
          const distSq = (p.screen.x - ax) ** 2 + (p.screen.y - ay) ** 2
          if (distSq <= bestDistSq) {
            bestDistSq = distSq
            best = acc
          }
        }
      }
    }

    if (best) {
      best.sumX += p.screen.x
      best.sumY += p.screen.y
      best.minWX = Math.min(best.minWX, p.world[0])
      best.maxWX = Math.max(best.maxWX, p.world[0])
      best.minWY = Math.min(best.minWY, p.world[1])
      best.maxWY = Math.max(best.maxWY, p.world[1])
      best.members.push(p)
    } else {
      const acc: Acc = {
        sumX: p.screen.x,
        sumY: p.screen.y,
        minWX: p.world[0],
        maxWX: p.world[0],
        minWY: p.world[1],
        maxWY: p.world[1],
        members: [p],
      }
      clusters.push(acc)
      const key = `${cx},${cy}`
      const bucket = grid.get(key)
      if (bucket) bucket.push(acc)
      else grid.set(key, [acc])
    }
  }

  for (const acc of clusters) {
    if (acc.members.length === 1) {
      const m = acc.members[0]
      out.push({
        kind: 'single',
        id: m.item.id,
        item: m.item,
        world: m.world,
        screen: m.screen,
        selected: false,
      })
    } else {
      const items = acc.members.map((m) => m.item)
      const firstColor = items[0].color
      const uniformColor = firstColor && items.every((i) => i.color === firstColor) ? firstColor : undefined
      out.push({
        kind: 'cluster',
        id: `cluster:${items[0].id}:${items.length}`,
        count: items.length,
        items,
        screen: {
          x: acc.sumX / acc.members.length,
          y: acc.sumY / acc.members.length,
        },
        worldBounds: {
          min: [acc.minWX, acc.minWY],
          max: [acc.maxWX, acc.maxWY],
        },
        dominantColor: uniformColor,
        summary: summarizeCluster(items),
      })
    }
  }

  return out
}
