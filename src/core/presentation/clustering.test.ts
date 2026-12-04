import { describe, expect, it } from 'vitest'
import { clusterProjectedPoints, type ProjectedPoint, type SpatialPointItem } from './clustering'

function makePoint(id: string, x: number, y: number, color = '#7c8594', selected = false): ProjectedPoint {
  const item: SpatialPointItem = {
    kind: 'spatial',
    id,
    entityId: id,
    layerId: 'ores_basic',
    symbol: 'place',
    label: 'Iron Ore (Pure)',
    color,
    spatialRef: {
      kind: 'feature',
      featureId: id,
      revision: '1',
      frameRef: { id: 'frame.test', revision: '1' },
      partitionId: 'surface',
      geometry: { kind: 'point', position: [x * 10, y * 10] },
    },
  }
  return { item, world: [x * 10, y * 10], screen: { x, y }, selected }
}

describe('clusterProjectedPoints', () => {
  it('passes sparse maps through untouched without clustering', () => {
    const points = [makePoint('a', 100, 100), makePoint('b', 105, 102)]
    const result = clusterProjectedPoints(points, { viewportWidth: 800, viewportHeight: 600 })
    expect(result).toHaveLength(2)
    expect(result.every((r) => r.kind === 'single')).toBe(true)
  })

  it('clusters dense overlapping pins, preserves selected pins, and culls off-screen items', () => {
    const points: ProjectedPoint[] = []
    // 10 tight points around (200, 200)
    for (let i = 0; i < 10; i++) {
      points.push(makePoint(`tight-${i}`, 200 + (i % 3) * 4, 200 + Math.floor(i / 3) * 4))
    }
    // 10 tight points around (500, 400), with one selected
    for (let i = 0; i < 10; i++) {
      points.push(makePoint(`far-${i}`, 500 + (i % 3) * 4, 400 + Math.floor(i / 3) * 4, '#c86d3b', i === 0))
    }
    // 2 off-screen points
    points.push(makePoint('off-1', -400, -400))
    points.push(makePoint('off-2', 1400, 1200))

    const result = clusterProjectedPoints(points, {
      viewportWidth: 800,
      viewportHeight: 600,
      radiusPx: 36,
      minItemsToCluster: 10,
    })

    const singles = result.filter((r) => r.kind === 'single')
    const clusters = result.filter((r) => r.kind === 'cluster')

    expect(singles).toHaveLength(1)
    expect(singles[0].id).toBe('far-0')
    expect(clusters).toHaveLength(2)
    expect(clusters.map((c) => c.count).sort((a, b) => a - b)).toEqual([9, 10])
    expect(clusters[0].dominantColor).toBe('#7c8594')
  })

  it('splits clusters back into singles when points spread apart on zoom-in', () => {
    const points = Array.from({ length: 20 }, (_, i) => makePoint(`p-${i}`, (i % 5) * 120 + 60, Math.floor(i / 5) * 120 + 60))
    const result = clusterProjectedPoints(points, {
      viewportWidth: 800,
      viewportHeight: 600,
      radiusPx: 34,
      minItemsToCluster: 10,
    })
    expect(result).toHaveLength(20)
    expect(result.every((r) => r.kind === 'single')).toBe(true)
  })
})
