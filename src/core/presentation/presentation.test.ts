import { describe, expect, it } from 'vitest'
import {
  cameraFromGraphViewport,
  createMockPresentationClient,
  FRAMES,
  graphViewportFromCamera,
  gtadbTilePath,
  gtadbToLogicalPlane,
  logicalPlaneToGtadb,
  screenToWorld,
  validateGeometry,
  validateCommandEnvelope,
  worldToScreen,
  zoomAroundScreenPoint,
} from './index'

describe('presentation coordinates & camera transforms', () => {
  it('round-trips GTADB game coordinates and logical Z0 plane', () => {
    const samples: [number, number][] = [
      [0, 0],
      [1520, 2680],
      [-5100, 3900],
      [-16384, -16384],
      [16384, 16384],
    ]
    for (const pt of samples) {
      const plane = gtadbToLogicalPlane(pt)
      const back = logicalPlaneToGtadb(plane)
      expect(back[0]).toBeCloseTo(pt[0], 6)
      expect(back[1]).toBeCloseTo(pt[1], 6)
    }
  })

  it('formats GTADB tile paths with {z}/{z},{y},{x}.jpg and enforces bounds', () => {
    expect(gtadbTilePath(0, 0, 0)).toBe('0/0,0,0.jpg')
    expect(gtadbTilePath(0, 3, 2)).toBe('0/0,2,3.jpg')
    expect(gtadbTilePath(0, 4, 0)).toBeNull()
    expect(gtadbTilePath(6, 255, 255)).toBe('6/6,255,255.jpg')
    expect(gtadbTilePath(7, 0, 0)).toBeNull()
    expect(gtadbTilePath(-1, 0, 0)).toBeNull()
  })

  it('round-trips world/screen orthographic transforms and keeps focal point stable on zoom', () => {
    const transform = { panX: 140, panY: -80, scale: 1.5 }
    const screen = worldToScreen([420, 610], transform)
    const back = screenToWorld(screen, transform)
    expect(back[0]).toBeCloseTo(420, 6)
    expect(back[1]).toBeCloseTo(610, 6)

    const focal = { x: 300, y: 200 }
    const worldBefore = screenToWorld(focal, transform)
    const zoomed = zoomAroundScreenPoint(transform, focal, 3.0)
    const worldAfter = screenToWorld(focal, zoomed)
    expect(worldAfter[0]).toBeCloseTo(worldBefore[0], 6)
    expect(worldAfter[1]).toBeCloseTo(worldBefore[1], 6)
  })

  it('round-trips GraphViewport with orthographic CanvasCamera', () => {
    const vp = { x: -120, y: 45, zoom: 1.25 }
    const cam = cameraFromGraphViewport(vp)
    expect(cam.kind).toBe('orthographic')
    expect(graphViewportFromCamera(cam)).toEqual(vp)
  })
})

describe('geometry validation', () => {
  const gtadbFrame = FRAMES.find((f) => f.id === 'frame.gta6.gtadb')!

  it('rejects non-finite coordinates, out-of-bounds points, and unclosed polygons', () => {
    expect(validateGeometry({ kind: 'point', position: [Number.NaN, 0] }, gtadbFrame).ok).toBe(false)
    expect(validateGeometry({ kind: 'point', position: [Number.POSITIVE_INFINITY, 0] }, gtadbFrame).ok).toBe(false)
    expect(validateGeometry({ kind: 'point', position: [20000, 0] }, gtadbFrame).ok).toBe(false)
    expect(validateGeometry({ kind: 'point', position: [1520, 2680] }, gtadbFrame).ok).toBe(true)

    expect(
      validateGeometry(
        { kind: 'polygon', rings: [[[0, 0], [10, 0], [10, 10], [0, 10]]] },
        gtadbFrame,
      ).ok,
    ).toBe(false)
    expect(
      validateGeometry(
        { kind: 'polygon', rings: [[[0, 0], [10, 0], [10, 10], [0, 0]]] },
        gtadbFrame,
      ).ok,
    ).toBe(true)
  })
})

describe('createMockPresentationClient invariants', () => {
  it('excludes anchors from other playthrough contexts', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const snap = await client.queryView({ viewId: 'gta6.map' })
    expect(snap.items.some((item) => item.id === 'item.gta6.anchor.other-context')).toBe(false)
    expect(snap.items.some((item) => item.id === 'item.gta6.place.L1')).toBe(true)
  })

  it('keeps map anchor.move and graph layout.move completely independent', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const mapBefore = await client.queryView({ viewId: 'gta6.map' })
    const graphBefore = await client.queryView({ viewId: 'gta6.graph' })

    const landingAnchor = mapBefore.items.find((i) => i.id === 'item.gta6.anchor.landing')
    const landingNode = graphBefore.items.find((i) => i.id === 'graph.node.post.landing')
    expect(landingAnchor?.kind).toBe('spatial')
    expect(landingNode?.kind).toBe('graph-node')

    // Move map anchor
    const r1 = await client.dispatchCommand({
      operationId: 'op-move-anchor-1',
      type: 'anchor.move',
      payload: {
        anchorId: 'anchor.demo.landing',
        expectedRevision: '1',
        frameRef: { id: 'frame.gta6.gtadb', revision: '1' },
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [1900, 3000] },
      },
    })
    expect(r1.ok).toBe(true)

    // Graph layout did not move
    const graphAfterAnchor = await client.queryView({ viewId: 'gta6.graph' })
    const nodeAfterAnchor = graphAfterAnchor.items.find((i) => i.id === 'graph.node.post.landing')
    expect(nodeAfterAnchor?.kind === 'graph-node' && nodeAfterAnchor.placement.position).toEqual([60, 60])

    // Move graph layout
    const r2 = await client.dispatchCommand({
      operationId: 'op-move-layout-1',
      type: 'layout.move',
      payload: {
        viewId: 'gta6.graph',
        placementId: 'pl.post.landing',
        expectedRevision: '1',
        position: [120, 140],
      },
    })
    expect(r2.ok).toBe(true)

    // Map anchor stayed at [1900, 3000]
    const mapAfterLayout = await client.queryView({ viewId: 'gta6.map' })
    const anchorAfterLayout = mapAfterLayout.items.find((i) => i.id === 'item.gta6.anchor.landing')
    expect(
      anchorAfterLayout?.kind === 'spatial' &&
        anchorAfterLayout.spatialRef.geometry.kind === 'point' &&
        anchorAfterLayout.spatialRef.geometry.position,
    ).toEqual([1900, 3000])
  })

  it('preserves the underlying Post when removing its spatial anchor', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const receipt = await client.dispatchCommand({
      operationId: 'op-remove-anchor-1',
      type: 'anchor.remove',
      payload: { anchorId: 'anchor.demo.sunset', expectedRevision: '1' },
    })
    expect(receipt.ok).toBe(true)

    const mapAfter = await client.queryView({ viewId: 'gta6.map' })
    expect(mapAfter.items.some((i) => i.id === 'item.gta6.anchor.sunset')).toBe(false)

    // Underlying Post entity is still intact and still present in the graph
    const post = await client.getEntity('post.demo.sunset')
    expect(post?.title).toBe('Ocean Beach boardwalk scout')
  })

  it('preserves exact pinned GTADB landmark records (L1, L2, L15, L52) without invented names', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const l1 = await client.getEntity('place.gtadb.L1')
    const l2 = await client.getEntity('place.gtadb.L2')
    const l15 = await client.getEntity('place.gtadb.L15')
    const l52 = await client.getEntity('place.gtadb.L52')

    expect(l1?.title).toBe('Vice Regal Hotel, Washington Beach, Vice Beach')
    expect(l1?.gamePosition).toEqual([1409.40126306379, 2803.2135475894142])
    expect(l1?.tags).toEqual(['hotel'])

    expect(l2?.title).toBe('Aichi, Washington Beach, Vice Beach')
    expect(l2?.gamePosition).toEqual([1491.644642010651, 2633.3023385608108])
    expect(l2?.tags).toEqual(['residential'])

    expect(l15?.title).toBe('?, Washington Beach, Vice Beach')
    expect(l15?.gamePosition).toEqual([1973.4422339268026, 1715.5651119095949])
    expect(l15?.tags).toEqual(['construction'])
    expect(l15?.provenance?.nameStatus).toBe('unknown')
    expect(l15?.provenance?.verification).toBe('unconfirmed')

    expect(l52?.title).toBe('Diamond Sands Hotel, Shore Dr, Ocean Beach, Vice Beach')
    expect(l52?.gamePosition).toEqual([1896.4217545099118, 277.93680572404116])
    expect(l52?.tags).toEqual(['hotel', 'unconfirmed'])
    expect(l52?.provenance?.verification).toBe('unconfirmed')
  })

  it('distinguishes idempotent replay, OPERATION_CONFLICT, and REVISION_CONFLICT', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const cmd = {
      operationId: 'op-idem-1',
      type: 'anchor.move' as const,
      payload: {
        anchorId: 'anchor.demo.landing',
        expectedRevision: '1',
        frameRef: { id: 'frame.gta6.gtadb', revision: '1' },
        partitionId: 'overworld',
        geometry: { kind: 'point' as const, position: [1600, 2700] as const },
      },
    }
    const first = await client.dispatchCommand(cmd)
    expect(first.ok).toBe(true)

    // Exact replay returns deduplicated receipt
    const replay = await client.dispatchCommand(cmd)
    expect(replay.ok).toBe(true)
    if (replay.ok) expect(replay.deduplicated).toBe(true)

    // Same operationId with different payload -> OPERATION_CONFLICT
    const conflictOp = await client.dispatchCommand({
      ...cmd,
      payload: { ...cmd.payload, geometry: { kind: 'point', position: [1700, 2700] } },
    })
    expect(conflictOp.ok).toBe(false)
    if (!conflictOp.ok) expect(conflictOp.code).toBe('OPERATION_CONFLICT')

    // New operationId with stale expectedRevision -> REVISION_CONFLICT
    const staleRev = await client.dispatchCommand({
      ...cmd,
      operationId: 'op-stale-1',
      payload: { ...cmd.payload, expectedRevision: '1' },
    })
    expect(staleRev.ok).toBe(false)
    if (!staleRev.ok) {
      expect(staleRev.code).toBe('REVISION_CONFLICT')
      expect(staleRev.currentRevision).toBe('2')
    }
  })

  it('enforces read-only FORBIDDEN for crew.viewer and filters GM-only secrets for campaign.player', async () => {
    const client = createMockPresentationClient({ principal: 'crew.viewer' })
    const forbidden = await client.dispatchCommand({
      operationId: 'op-viewer-create',
      type: 'annotation.create',
      payload: {
        viewId: 'gta6.map',
        title: 'Unauthorized post',
        body: 'Should fail',
        frameRef: { id: 'frame.gta6.gtadb', revision: '1' },
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [100, 100] },
      },
    })
    expect(forbidden.ok).toBe(false)
    if (!forbidden.ok) expect(forbidden.code).toBe('FORBIDDEN')

    // Campaign player must not see GM-only secret in snapshot OR entity detail
    client.setPrincipal?.('campaign.player')
    const playerSnap = await client.queryView({ viewId: 'campaign.tavern.upper' })
    expect(playerSnap.items.some((i) => i.entityId === 'secret.campaign.trapdoor')).toBe(false)
    expect(await client.getEntity('secret.campaign.trapdoor')).toBeNull()

    // Campaign GM sees it
    client.setPrincipal?.('campaign.gm')
    const gmSnap = await client.queryView({ viewId: 'campaign.tavern.upper' })
    expect(gmSnap.items.some((i) => i.entityId === 'secret.campaign.trapdoor')).toBe(true)
    expect((await client.getEntity('secret.campaign.trapdoor'))?.title).toContain('Trapdoor')
  })

  it('pairs snapshots with coherent event cursors for replay', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const snap = await client.queryView({ viewId: 'gta6.map' })

    const created = await client.dispatchCommand({
      operationId: 'op-replay-1',
      type: 'annotation.create',
      payload: {
        viewId: 'gta6.map',
        title: 'Harbor meetup',
        body: 'Boat spawn spotted here',
        frameRef: { id: 'frame.gta6.gtadb', revision: '1' },
        partitionId: 'overworld',
        geometry: { kind: 'point', position: [-1800, 400] },
      },
    })
    expect(created.ok).toBe(true)

    const batch = await client.pollEvents('gta6.map', snap.snapshot.eventCursor)
    expect(batch.events.length).toBe(1)
    expect(batch.events[0].commandType).toBe('annotation.create')
  })
})

describe('presentation wire commands', () => {
  it('rejects malformed and unknown operations before dispatch dereferences their payloads', () => {
    for (const type of ['annotation.create', 'anchor.move', 'layout.move', 'drawing.create', 'unknown']) {
      expect(validateCommandEnvelope({ type, operationId: 'client-1', payload: { viewId: 'gta6.map' } }).ok).toBe(false)
    }
  })
})
