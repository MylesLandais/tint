import {
  PRESENTATION_SCHEMA_VERSION,
  validateCommandEnvelope,
  validateGeometry,
  type CommandReceipt,
  type EntityDetail,
  type EntitySummary,
  type LayerSpec,
  type MapSource,
  type ObjectiveProgress,
  type PresentationCommand,
  type ProgressState,
  type RenderItem,
  type SpatialFrame,
  type ViewSnapshot,
  type ViewSpec,
} from '../../core/presentation'
import { checkPersistentAttachments, openLocalCache } from '../../core/presentation/localCache'
import type { DataFilterItem, DataFilterModel } from '../../core/table/filterTypes'

export type RawSatisfactoryNode = {
  id: string
  pathName?: string
  kind: 'resource' | 'drop_pod' | 'artifact' | 'spawn'
  layerId: string
  resource: string
  code: string
  purity: 'impure' | 'normal' | 'pure'
  color: string
  x: number
  y: number
  z: number
  obstructed?: boolean
  requirement?: string
}

export type SatisfactoryNodesDataset = {
  source: string
  build: string
  frame_ref: { id: string; revision: string }
  units: string
  count: number
  nodes: RawSatisfactoryNode[]
}

function matchesFilterItem(raw: RawSatisfactoryNode, item: DataFilterItem): boolean {
  const val = item.value
  if (item.field === 'resource') {
    const actual = raw.resource
    const target = String(val)
    if (item.operator === 'equals') return actual === target
    if (item.operator === 'notEquals') return actual !== target
    if (item.operator === 'contains') return actual.toLowerCase().includes(target.toLowerCase())
    return true
  }
  if (item.field === 'purity') {
    if (raw.kind !== 'resource') return item.operator === 'notEquals'
    const actual = raw.purity
    const target = String(val)
    if (item.operator === 'equals') return actual === target
    if (item.operator === 'notEquals') return actual !== target
    if (item.operator === 'contains') return actual.includes(target)
    return true
  }
  if (item.field === 'elevation') {
    const num = Number(val)
    if (!Number.isFinite(num)) return true
    if (item.operator === 'gt') return raw.z > num
    if (item.operator === 'gte') return raw.z >= num
    if (item.operator === 'lt') return raw.z < num
    if (item.operator === 'lte') return raw.z <= num
    if (item.operator === 'equals') return Math.round(raw.z) === Math.round(num)
    if (item.operator === 'notEquals') return Math.round(raw.z) !== Math.round(num)
    return true
  }
  return true
}

type AuthoredStore = {
  nextSeq: number
  entities: EntityDetail[]
  spatial: Extract<RenderItem, { kind: 'spatial' }>[]
  progress: ObjectiveProgress[]
}

const FRAME: SpatialFrame = {
  id: 'frame.satisfactory.massage2ab',
  revision: '1',
  kind: 'cartesian-2d',
  dimension: 2,
  axes: [
    { name: 'x', direction: 'right', units: 'meters' },
    { name: 'y', direction: 'down', units: 'meters' },
  ],
  bounds: { min: [-3246.98832031, -3750], max: [4253.01832031, 3750] },
}

const VIEW: ViewSpec = {
  id: 'satisfactory.map',
  revision: '1',
  kind: 'map',
  title: 'Satisfactory — MASSAGE-2(A-B)b',
  subtitle: 'Resource nodes, crash sites, artifacts & factory planning',
  worldId: 'world.satisfactory.massage2ab',
  contextId: 'context.pioneer.alpha',
  partitionId: 'surface',
  frameRef: { id: FRAME.id, revision: FRAME.revision },
}

const SOURCE: MapSource = {
  id: 'source.satisfactory.massage2ab.map',
  kind: 'tile-pyramid',
  label: 'Satisfactory Wiki & SCIM 1.0',
  frameRef: { id: FRAME.id, revision: FRAME.revision },
  status: 'ready',
  manifestUrl: 'satisfactory-reference/reference-map.json',
  sourceRevision: 'SCIM-1.0',
  attribution: 'Satisfactory Wiki (Map.jpg) & Satisfactory Calculator (SCIM 1.0 Stable node data)',
  attributionUrl: 'https://satisfactory.wiki.gg/wiki/Map',
  initialBounds: { min: [-2600, -2800], max: [3200, 2900] },
  coverageBounds: { min: [-3246.98832031, -3750], max: [4253.01832031, 3750] },
  detailViewBounds: { min: [-1300, 1200], max: [700, 3000] },
}

const LAYER_META: readonly { id: string; label: string }[] = [
  { id: 'ores_basic', label: 'Basic Ores (Fe / Cu / Ls)' },
  { id: 'energy', label: 'Energy (Coal / Oil / U / Gy)' },
  { id: 'ores_advanced', label: 'Advanced (Ca / Qz / S / Bx / SAM)' },
  { id: 'drop_pods', label: 'Crash Sites (Hard Drives)' },
  { id: 'artifacts', label: 'Somersloops' },
  { id: 'spawns', label: 'Starting Biomes' },
  { id: 'posts', label: 'Factory Notes' },
  { id: 'objectives', label: 'Build Objectives' },
  { id: 'drawings', label: 'Logistics Routes' },
]

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function loadStore(raw: string | null): AuthoredStore {
  try {
    if (!raw) return { nextSeq: 1, entities: [], spatial: [], progress: [] }
    const parsed = JSON.parse(raw) as Partial<AuthoredStore>
    return {
      nextSeq: typeof parsed.nextSeq === 'number' ? parsed.nextSeq : 1,
      entities: Array.isArray(parsed.entities) ? parsed.entities : [],
      spatial: Array.isArray(parsed.spatial) ? parsed.spatial : [],
      progress: Array.isArray(parsed.progress) ? parsed.progress : [],
    }
  } catch {
    return { nextSeq: 1, entities: [], spatial: [], progress: [] }
  }
}

export function createSatisfactoryClient(
  dataset: SatisfactoryNodesDataset,
  storageKey = 'tint.demos.satisfactory.v1',
) {
  const cache = openLocalCache(storageKey)
  let store = loadStore(cache.saved)
  let snapshotSeq = 1
  let eventSeq = 0

  const nodeEntityMap = new Map<string, EntityDetail>()
  const nodeItems: Array<{ raw: RawSatisfactoryNode; item: Extract<RenderItem, { kind: 'spatial' }> }> = []

  for (const n of dataset.nodes) {
    const purityLabel = n.kind === 'resource' ? ` (${n.purity[0].toUpperCase()}${n.purity.slice(1)})` : ''
    const title = `${n.resource}${purityLabel}`
    const subtitle =
      n.kind === 'resource'
        ? `Elevation ${Math.round(n.z)} m · ${n.purity} node${n.obstructed ? ' · obstructed' : ''}`
        : n.kind === 'drop_pod'
          ? `Unlock: ${n.requirement ?? 'None'} · Elevation ${Math.round(n.z)} m`
          : n.kind === 'spawn'
            ? n.requirement ?? 'Starting area'
            : `Alien artifact · Elevation ${Math.round(n.z)} m`

    const detail: EntityDetail = {
      id: n.id,
      kind: 'place',
      title,
      subtitle,
      revision: '1',
      status: n.kind === 'resource' ? n.purity : n.kind,
      tags: [
        n.resource.toLowerCase(),
        ...(n.kind === 'resource' ? [n.purity] : [n.kind]),
        ...(n.obstructed ? ['obstructed'] : []),
      ],
      sourceRecordId: n.code,
      gamePosition: [n.x, n.y],
      provenance: {
        origin: 'imported',
        sourceId: 'scim',
        sourceRevision: dataset.build,
        upstreamId: n.pathName ?? n.id,
        attribution: dataset.source,
        independentlyVerified: false,
        status: 'confirmed',
        nameStatus: 'source_reported',
        verification: 'source_reported',
      },
      body:
        n.kind === 'drop_pod'
          ? `Crash site containing a Hard Drive. Requirement: ${n.requirement ?? 'None'}. Coordinates: (${n.x} m, ${n.y} m, Z ${n.z} m).`
          : n.kind === 'resource'
            ? `${n.purity[0].toUpperCase()}${n.purity.slice(1)} ${n.resource} node at (${n.x} m, ${n.y} m, elevation ${n.z} m).`
            : `${n.resource} at (${n.x} m, ${n.y} m, elevation ${n.z} m).`,
      rawSource: n,
    }
    nodeEntityMap.set(n.id, detail)

    nodeItems.push({
      raw: n,
      item: {
        kind: 'spatial',
        id: `item.${n.id}`,
        entityId: n.id,
        layerId: n.layerId,
        symbol: 'place',
        label: title,
        shortLabel: title,
        recordId: n.code,
        color: n.color,
        movable: false,
        spatialRef: {
          kind: 'feature',
          featureId: n.id,
          revision: '1',
          frameRef: { id: FRAME.id, revision: FRAME.revision },
          partitionId: 'surface',
          geometry: { kind: 'point', position: [n.x, n.y] },
        },
      },
    })
  }

  function buildSnapshot(filterModel: DataFilterModel, readOnly: boolean): ViewSnapshot {
    const filteredNodeItems = nodeItems
      .filter(({ raw }) => filterModel.items.every((item) => matchesFilterItem(raw, item)))
      .map(({ item }) => item)

    const allItems: RenderItem[] = [...filteredNodeItems, ...store.spatial.map((s) => clonePlain(s))]
    const counts = new Map<string, number>()
    for (const item of allItems) {
      counts.set(item.layerId, (counts.get(item.layerId) ?? 0) + 1)
    }

    const layers: LayerSpec[] = LAYER_META.map((meta) => ({
      id: meta.id,
      label: meta.label,
      defaultVisible: true,
      itemCount: counts.get(meta.id) ?? 0,
    }))

    const entities: Record<string, EntitySummary> = {}
    for (const item of allItems) {
      const detail = nodeEntityMap.get(item.entityId) ?? store.entities.find((e) => e.id === item.entityId)
      if (detail) {
        entities[detail.id] = {
          id: detail.id,
          kind: detail.kind,
          title: detail.title,
          subtitle: detail.subtitle,
          revision: detail.revision,
          status: detail.status,
          tags: detail.tags,
          thumbnailUrl: detail.thumbnailUrl,
          hasVideo: detail.hasVideo,
          provenance: detail.provenance,
        }
      }
    }

    snapshotSeq += 1
    return {
      schemaVersion: PRESENTATION_SCHEMA_VERSION,
      projectionId: `proj.sat.${snapshotSeq}`,
      view: VIEW,
      frames: [FRAME],
      sources: [SOURCE],
      layers,
      items: allItems,
      entities,
      relations: [],
      links: [],
      snapshot: {
        snapshotId: `snap.sat.${snapshotSeq}`,
        eventCursor: `ev_${eventSeq}`,
        authEpoch: '1',
      },
      page: { cursor: null, hasMore: false, totalAuthorized: allItems.length },
      capabilities: {
        createAnnotation: !readOnly,
        moveAnchor: !readOnly,
        removeAnchor: !readOnly,
        moveLayout: false,
        setObjectiveProgress: !readOnly,
        draw: !readOnly,
      },
      notices: [],
    }
  }

  function getEntity(entityId: string): EntityDetail | null {
    const base = nodeEntityMap.get(entityId) ?? store.entities.find((e) => e.id === entityId)
    if (!base) return null
    const relatedAnchors = store.spatial
      .filter((s) => s.entityId === entityId && s.spatialRef.kind === 'anchor')
      .map((s) => s.spatialRef)
      .filter((ref): ref is Extract<typeof ref, { kind: 'anchor' }> => ref.kind === 'anchor')
      .map((ref) => ({
        anchorId: ref.anchorId,
        contextId: VIEW.contextId,
        frameRef: ref.frameRef,
        partitionId: ref.partitionId,
        geometry: ref.geometry,
      }))
    const progress = store.progress.filter((p) => p.objectiveId === entityId)
    return {
      ...clonePlain(base),
      relatedAnchors: relatedAnchors.length > 0 ? relatedAnchors : undefined,
      progress: progress.length > 0 ? clonePlain(progress) : undefined,
    }
  }

  function applyCommand(command: PresentationCommand): CommandReceipt {
    const eventCursor = `ev_${eventSeq + 1}`

    if (command.type === 'annotation.create') {
      const seq = ++store.nextSeq
      const isObj = command.payload.kind === 'objective'
      const entityId = isObj ? `sat.obj.${seq}` : `sat.post.${seq}`
      const anchorId = `sat.anchor.${seq}`
      const attachments = command.payload.attachments ? clonePlain([...command.payload.attachments]) : []
      const title = command.payload.title.trim()

      store.entities.push({
        id: entityId,
        kind: isObj ? 'objective' : 'post',
        title,
        subtitle: `Pioneer · ${isObj ? 'build objective' : 'factory note'}`,
        revision: '1',
        status: isObj ? 'planned' : undefined,
        authorName: 'Pioneer',
        createdAt: new Date().toISOString(),
        thumbnailUrl: attachments[0]?.posterUrl ?? attachments[0]?.url,
        hasVideo: attachments.some((a) => a.kind === 'video'),
        provenance: { origin: 'authored' },
        body: command.payload.body.trim() || title,
        attachments,
        comments: [],
      })

      if (isObj) {
        store.progress.push({
          objectiveId: entityId,
          ownerRef: command.payload.progressOwner ?? { kind: 'group', id: 'pioneers', label: 'Factory Team' },
          contextId: VIEW.contextId,
          state: 'planned',
          revision: '1',
          updatedBy: 'Pioneer',
          updatedAt: new Date().toISOString(),
        })
      }

      store.spatial.push({
        kind: 'spatial',
        id: `item.${anchorId}`,
        entityId,
        layerId: isObj ? 'objectives' : 'posts',
        symbol: isObj ? 'objective' : 'post',
        label: title,
        badge: isObj ? 'planned' : undefined,
        movable: true,
        spatialRef: {
          kind: 'anchor',
          anchorId,
          revision: '1',
          frameRef: clonePlain(command.payload.frameRef),
          partitionId: command.payload.partitionId,
          geometry: clonePlain(command.payload.geometry),
        },
      })

      return { ok: true, operationId: command.operationId, entityId, anchorId, revision: '1', eventCursor }
    }

    if (command.type === 'anchor.move') {
      const item = store.spatial.find(
        (s) => s.spatialRef.kind === 'anchor' && s.spatialRef.anchorId === command.payload.anchorId,
      )
      if (!item || item.spatialRef.kind !== 'anchor') {
        return { ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Anchor not found.' }
      }
      const nextRev = String(Number(item.spatialRef.revision) + 1)
      item.spatialRef = {
        ...item.spatialRef,
        revision: nextRev,
        geometry: clonePlain(command.payload.geometry),
      }

      return { ok: true, operationId: command.operationId, entityId: item.entityId, anchorId: item.spatialRef.anchorId, revision: nextRev, eventCursor }
    }

    if (command.type === 'anchor.remove') {
      const idx = store.spatial.findIndex(
        (s) => s.spatialRef.kind === 'anchor' && s.spatialRef.anchorId === command.payload.anchorId,
      )
      if (idx === -1) {
        return { ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Anchor not found.' }
      }
      const [removed] = store.spatial.splice(idx, 1)

      return { ok: true, operationId: command.operationId, entityId: removed.entityId, anchorId: command.payload.anchorId, revision: '2', eventCursor }
    }

    if (command.type === 'drawing.create') {
      const seq = ++store.nextSeq
      const drawingId = `sat.draw.${seq}`
      const label = command.payload.style.label?.trim() || `${command.payload.style.kind} #${seq}`
      store.entities.push({
        id: drawingId,
        kind: 'drawing',
        title: label,
        subtitle: `Pioneer · ${command.payload.style.kind}`,
        revision: '1',
        authorName: 'Pioneer',
        createdAt: new Date().toISOString(),
        provenance: { origin: 'authored' },
        body: `Planned logistics ${command.payload.style.kind} route.`,
      })
      store.spatial.push({
        kind: 'spatial',
        id: `item.${drawingId}`,
        entityId: drawingId,
        layerId: 'drawings',
        symbol: 'drawing',
        label,
        movable: false,
        spatialRef: {
          kind: 'drawing',
          drawingId,
          revision: '1',
          frameRef: clonePlain(command.payload.frameRef),
          partitionId: command.payload.partitionId,
          geometry: clonePlain(command.payload.geometry),
          style: clonePlain(command.payload.style),
        },
      })

      return { ok: true, operationId: command.operationId, entityId: drawingId, drawingId, revision: '1', eventCursor }
    }

    if (command.type === 'drawing.remove') {
      const idx = store.spatial.findIndex(
        (s) => s.spatialRef.kind === 'drawing' && s.spatialRef.drawingId === command.payload.drawingId,
      )
      if (idx === -1) {
        return { ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Drawing not found.' }
      }
      const [removed] = store.spatial.splice(idx, 1)

      return { ok: true, operationId: command.operationId, entityId: removed.entityId, drawingId: command.payload.drawingId, revision: '2', eventCursor }
    }

    if (command.type === 'objective.progress.set') {
      const prog = store.progress.find(
        (p) => p.objectiveId === command.payload.objectiveId && p.ownerRef.id === command.payload.ownerRef.id,
      )
      if (prog) {
        prog.state = command.payload.state as ProgressState
        prog.revision = String(Number(prog.revision) + 1)
        prog.updatedAt = new Date().toISOString()

        return { ok: true, operationId: command.operationId, entityId: prog.objectiveId, revision: prog.revision, eventCursor }
      }
    }

    return { ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Unsupported command.' }
  }

  function dispatchCommand(command: PresentationCommand): CommandReceipt {
    const envelope = validateCommandEnvelope(command)
    if (!envelope.ok) return { ok: false, operationId: command?.operationId ?? '', code: 'VALIDATION_ERROR', message: envelope.message }
    if ('geometry' in command.payload) {
      const { frameRef, geometry } = command.payload
      if (frameRef.id !== FRAME.id || frameRef.revision !== FRAME.revision) {
        return { ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Unknown map frame.' }
      }
      const shape = validateGeometry(geometry, FRAME)
      if (!shape.ok) return { ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: shape.message }
    }
    const attachmentError = checkPersistentAttachments(command)
    if (attachmentError) return attachmentError
    const receipt = applyCommand(command)
    if (!receipt.ok) return receipt
    const storageError = cache.write(store, command.operationId)
    if (storageError) {
      store = loadStore(cache.saved)
      return storageError
    }
    eventSeq += 1
    return receipt
  }

  return { buildSnapshot, getEntity, dispatchCommand }
}
