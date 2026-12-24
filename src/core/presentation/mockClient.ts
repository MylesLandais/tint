/**
 * In-memory Mock Presentation Client & Service.
 *
 * Implements Tint Presentation Developer Spec v0.1.0 (Sections 9–13) so Tint
 * Canvas/Map/Graph components can develop and test against realistic queries,
 * authorization, idempotent commands, optimistic concurrency conflicts, and
 * coherent snapshot + event cursor replay without any external server.
 */
import {
  PRESENTATION_SCHEMA_VERSION,
  type CapabilityMap,
  type CommandReceipt,
  type DemoPrincipalId,
  type EntityDetail,
  type EntitySummary,
  type EventBatch,
  type GraphLink,
  type LayerSpec,
  type ObjectiveProgress,
  type PresentationClient,
  type PresentationCommand,
  type PresentationEvent,
  type ProgressState,
  type RelationSummary,
  type RenderItem,
  type ViewNotice,
  type ViewQuery,
  type ViewSnapshot,
  type ViewSpec,
} from './contracts'
import {
  DEMO_ATTACHMENTS,
  FRAMES,
  MAP_SOURCES,
  VIEWS,
  createSeedData,
  type SeedEntityRecord,
  type SeedSpatialRecord,
} from './gta6Fixture'
import { checkPersistentAttachments, openLocalCache } from './localCache'
import { intersectsBounds, validateCommandEnvelope, validateGeometry } from './validation'

type StoredOperation = {
  payloadHash: string
  receipt: CommandReceipt
}

const LAYER_LABELS: Record<string, string> = {
  places: 'Reference places',
  posts: 'Crew posts',
  objectives: 'Objectives',
  drawings: 'Drawings',
  sources: 'Source provenance',
  actors: 'Tokens & actors',
  secrets: 'GM secrets',
}

function stableHash(value: unknown): string {
  return JSON.stringify(value)
}

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function canSeeGmOnly(principal: DemoPrincipalId): boolean {
  return principal === 'campaign.gm'
}

function capabilitiesFor(principal: DemoPrincipalId, view: ViewSpec): CapabilityMap {
  const canWrite = principal === 'crew.editor' || principal === 'campaign.gm'
  return {
    createAnnotation: canWrite,
    moveAnchor: canWrite && view.kind !== 'graph',
    removeAnchor: canWrite && view.kind !== 'graph',
    moveLayout: canWrite && view.kind === 'graph',
    setObjectiveProgress: canWrite || principal === 'campaign.player',
    draw: canWrite && view.kind !== 'graph',
  }
}

export type CreateMockPresentationClientOptions = {
  principal?: DemoPrincipalId
  /** Optional browser localStorage key for persisting authored edits (never overwrites source places). */
  storageKey?: string
}

type PersistedOverlay = {
  nextIdSeq: number
  anchorPositions: Record<string, { revision: string; position: [number, number] }>
  removedAnchors: string[]
  removedDrawings: string[]
  layoutPositions: Record<string, { revision: string; position: [number, number] }>
  createdEntities: SeedEntityRecord[]
  createdSpatial: SeedSpatialRecord[]
  createdRelations: RelationSummary[]
  createdProgress: ObjectiveProgress[]
  progressUpdates: Record<string, { state: ProgressState; revision: string; updatedBy: string; updatedAt: string }>
}

function emptyOverlay(): PersistedOverlay {
  return {
    nextIdSeq: 1,
    anchorPositions: {},
    removedAnchors: [],
    removedDrawings: [],
    layoutPositions: {},
    createdEntities: [],
    createdSpatial: [],
    createdRelations: [],
    createdProgress: [],
    progressUpdates: {},
  }
}

function readOverlay(raw?: string | null): PersistedOverlay | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedOverlay>
    return {
      nextIdSeq: typeof parsed.nextIdSeq === 'number' && parsed.nextIdSeq >= 1 ? parsed.nextIdSeq : 1,
      anchorPositions: parsed.anchorPositions ?? {},
      removedAnchors: Array.isArray(parsed.removedAnchors) ? parsed.removedAnchors : [],
      removedDrawings: Array.isArray(parsed.removedDrawings) ? parsed.removedDrawings : [],
      layoutPositions: parsed.layoutPositions ?? {},
      createdEntities: Array.isArray(parsed.createdEntities) ? parsed.createdEntities : [],
      createdSpatial: Array.isArray(parsed.createdSpatial) ? parsed.createdSpatial : [],
      createdRelations: Array.isArray(parsed.createdRelations) ? parsed.createdRelations : [],
      createdProgress: Array.isArray(parsed.createdProgress) ? parsed.createdProgress : [],
      progressUpdates: parsed.progressUpdates ?? {},
    }
  } catch {
    return null
  }
}

function projectOverlay(overlay: PersistedOverlay) {
  const seed = createSeedData()

  const entityMap = new Map(seed.entities.map((entry) => [entry.detail.id, entry]))
  for (const created of overlay.createdEntities) {
    // Never overwrite pinned source geography records
    if (!created.detail.id.startsWith('place.gtadb.')) {
      entityMap.set(created.detail.id, clonePlain(created))
    }
  }

  const removedAnchorSet = new Set(overlay.removedAnchors)
  const removedDrawingSet = new Set(overlay.removedDrawings)
  const combinedSpatial = [...seed.spatial, ...overlay.createdSpatial.map((s) => clonePlain(s))]
  const spatialItems = combinedSpatial
    .filter((item) => {
      if (item.spatialRef.kind === 'anchor' && removedAnchorSet.has(item.spatialRef.anchorId)) return false
      if (item.spatialRef.kind === 'drawing' && removedDrawingSet.has(item.spatialRef.drawingId)) return false
      return true
    })
    .map((item) => {
      if (item.spatialRef.kind === 'anchor') {
        const saved = overlay.anchorPositions[item.spatialRef.anchorId]
        if (saved && item.spatialRef.geometry.kind === 'point') {
          return {
            ...item,
            spatialRef: {
              ...item.spatialRef,
              revision: saved.revision,
              geometry: { kind: 'point' as const, position: saved.position },
            },
          }
        }
      }
      return item
    })
  const layoutItems = seed.layouts.map((item) => {
    const saved = overlay.layoutPositions[item.placement.placementId]
    if (saved) {
      return {
        ...item,
        placement: {
          ...item.placement,
          revision: saved.revision,
          position: saved.position,
        },
      }
    }
    return item
  })
  const relations = [...seed.relations, ...overlay.createdRelations.map((r) => clonePlain(r))]
  const progressRecords = [...seed.progress, ...overlay.createdProgress.map((p) => clonePlain(p))]
  for (const prog of progressRecords) {
    const key = `${prog.objectiveId}:${prog.ownerRef.kind}:${prog.ownerRef.id}:${prog.contextId}`
    const upd = overlay.progressUpdates[key]
    if (upd) {
      prog.state = upd.state
      prog.revision = upd.revision
      prog.updatedBy = upd.updatedBy
      prog.updatedAt = upd.updatedAt
      if (prog.ownerRef.kind === 'group') {
        const ent = entityMap.get(prog.objectiveId)
        if (ent) ent.detail.status = prog.state
        for (const item of spatialItems) {
          if (item.entityId === prog.objectiveId) item.badge = prog.state
        }
      }
    }
  }
  return { entityMap, spatialItems, layoutItems, relations, progressRecords }
}

export function createMockPresentationClient(
  options: CreateMockPresentationClientOptions = {},
): PresentationClient {
  let principal: DemoPrincipalId = options.principal ?? 'crew.editor'
  let authEpoch = 1
  let snapshotSeq = 1
  let eventSeq = 0

  const cache = options.storageKey ? openLocalCache(options.storageKey) : null
  let overlay = readOverlay(cache?.saved) ?? emptyOverlay()
  let { entityMap, spatialItems, layoutItems, relations, progressRecords } = projectOverlay(overlay)
  const operations = new Map<string, StoredOperation>()
  const events: PresentationEvent[] = []
  const listeners = new Set<(event: PresentationEvent) => void>()

  function saveOverlay(operationId: string): CommandReceipt | null {
    const error = cache?.write(overlay, operationId)
    if (!error) return null

    // No event or receipt has been emitted yet. Restore the last acknowledged state.
    overlay = readOverlay(cache?.saved) ?? emptyOverlay()
    const previous = projectOverlay(overlay)
    entityMap = previous.entityMap
    spatialItems = previous.spatialItems
    layoutItems = previous.layoutItems
    relations = previous.relations
    progressRecords = previous.progressRecords
    return error
  }

  function nextCursor(): string {
    eventSeq += 1
    return `ev_${eventSeq}`
  }

  function emitEvent(viewId: string, commandType?: PresentationCommand['type'], entityId?: string): string {
    const cursor = nextCursor()
    const event: PresentationEvent = {
      cursor,
      viewId,
      kind: commandType ? 'command.accepted' : 'projection.invalidated',
      commandType,
      entityId,
      actorId: principal,
      at: new Date().toISOString(),
    }
    events.push(event)
    for (const listener of listeners) listener(event)
    return cursor
  }

  function findFrame(id: string, revision: string) {
    return FRAMES.find((frame) => frame.id === id && frame.revision === revision)
  }

  function summaryOf(detail: EntityDetail): EntitySummary {
    return {
      id: detail.id,
      kind: detail.kind,
      title: detail.title,
      subtitle: detail.subtitle,
      revision: detail.revision,
      status: detail.status,
      tags: detail.tags,
      authorName: detail.authorName,
      createdAt: detail.createdAt,
      thumbnailUrl: detail.thumbnailUrl,
      hasVideo: detail.hasVideo,
      provenance: detail.provenance,
    }
  }

  function authorizedForEntity(entityId: string): boolean {
    const rec = entityMap.get(entityId)
    if (!rec) return false
    if (rec.gmOnly && !canSeeGmOnly(principal)) return false
    return true
  }

  return {
    getPrincipal() {
      return principal
    },

    setPrincipal(next: DemoPrincipalId) {
      if (principal === next) return
      principal = next
      authEpoch += 1
      for (const view of VIEWS) {
        emitEvent(view.id)
      }
    },

    async listViews(): Promise<readonly ViewSpec[]> {
      return VIEWS
    },

    async queryView(query: ViewQuery): Promise<ViewSnapshot> {
      const view = VIEWS.find((v) => v.id === query.viewId)
      if (!view) throw new Error(`Unknown view: ${query.viewId}`)
      const frame = findFrame(view.frameRef.id, view.frameRef.revision)
      if (!frame) throw new Error(`Unknown frame: ${view.frameRef.id}@${view.frameRef.revision}`)

      const activeLayers = query.layerIds ? new Set(query.layerIds) : null
      const layerCounts = new Map<string, number>()
      const allAuthorizedItems: RenderItem[] = []

      if (view.kind === 'graph') {
        for (const rec of layoutItems) {
          if (rec.viewId !== view.id) continue
          if (rec.gmOnly && !canSeeGmOnly(principal)) continue
          if (!authorizedForEntity(rec.entityId)) continue
          const entity = entityMap.get(rec.entityId)!.detail
          layerCounts.set(rec.layerId, (layerCounts.get(rec.layerId) ?? 0) + 1)
          if (activeLayers && !activeLayers.has(rec.layerId)) continue
          allAuthorizedItems.push({
            kind: 'graph-node',
            id: rec.id,
            entityId: rec.entityId,
            layerId: rec.layerId,
            label: entity.title,
            subtitle: entity.subtitle,
            entityKind: entity.kind,
            placement: { ...rec.placement, position: [...rec.placement.position] as [number, number] },
            unlocated: rec.unlocated,
            movable: true,
          })
        }
      } else {
        for (const rec of spatialItems) {
          if (rec.viewId !== view.id) continue
          if (rec.gmOnly && !canSeeGmOnly(principal)) continue
          if (rec.contextId && rec.contextId !== view.contextId) continue
          if (!authorizedForEntity(rec.entityId)) continue
          if (
            rec.spatialRef.frameRef.id !== view.frameRef.id ||
            rec.spatialRef.frameRef.revision !== view.frameRef.revision
          ) {
            continue
          }
          if (query.bounds) {
            if (
              query.bounds.frameRef.id !== view.frameRef.id ||
              query.bounds.frameRef.revision !== view.frameRef.revision
            ) {
              throw new Error('Query bounds frameRef does not match view frameRef.')
            }
            if (!intersectsBounds(rec.spatialRef.geometry, query.bounds.min, query.bounds.max)) {
              continue
            }
          }
          layerCounts.set(rec.layerId, (layerCounts.get(rec.layerId) ?? 0) + 1)
          if (activeLayers && !activeLayers.has(rec.layerId)) continue
          allAuthorizedItems.push({
            kind: 'spatial',
            id: rec.id,
            entityId: rec.entityId,
            layerId: rec.layerId,
            symbol: rec.symbol,
            label: rec.label,
            shortLabel: rec.shortLabel,
            recordId: rec.recordId,
            badge: rec.badge,
            movable: rec.movable,
            spatialRef: clonePlain(rec.spatialRef),
          })
        }
      }

      const limit = Math.max(1, Math.min(500, query.limit ?? 200))
      const offset = query.cursor ? Math.max(0, Number.parseInt(query.cursor.replace(/^p_/, ''), 10) || 0) : 0
      const pageItems = allAuthorizedItems.slice(offset, offset + limit)
      const hasMore = offset + limit < allAuthorizedItems.length

      const entities: Record<string, EntitySummary> = {}
      const itemByEntity = new Map<string, string>()
      for (const item of pageItems) {
        const rec = entityMap.get(item.entityId)
        if (rec) entities[item.entityId] = summaryOf(rec.detail)
        if (!itemByEntity.has(item.entityId)) itemByEntity.set(item.entityId, item.id)
      }

      const pageRelations = relations.filter(
        (rel) =>
          rel.fromEntityId in entities &&
          rel.toEntityId in entities &&
          authorizedForEntity(rel.fromEntityId) &&
          authorizedForEntity(rel.toEntityId),
      )

      const links: GraphLink[] =
        view.kind === 'graph'
          ? pageRelations
              .map((rel) => {
                const fromRenderItemId = itemByEntity.get(rel.fromEntityId)
                const toRenderItemId = itemByEntity.get(rel.toEntityId)
                if (!fromRenderItemId || !toRenderItemId) return null
                return {
                  id: `link.${rel.id}`,
                  relationId: rel.id,
                  predicate: rel.predicate,
                  fromRenderItemId,
                  toRenderItemId,
                  label: rel.predicate.replace(/_/g, ' '),
                }
              })
              .filter((link): link is GraphLink => link !== null)
          : []

      const layers: LayerSpec[] = [...layerCounts.entries()].map(([id, itemCount]) => ({
        id,
        label: LAYER_LABELS[id] ?? id,
        defaultVisible: true,
        itemCount,
      }))

      const capabilities = capabilitiesFor(principal, view)
      const notices: ViewNotice[] = []
      if (!capabilities.createAnnotation) {
        notices.push({
          code: 'READ_ONLY',
          severity: 'warning',
          message: `Signed in as ${principal} (read-only). Mutations are rejected server-side.`,
        })
      }

      snapshotSeq += 1
      return {
        schemaVersion: PRESENTATION_SCHEMA_VERSION,
        projectionId: `proj_${view.id}_${snapshotSeq}`,
        view,
        frames: [frame],
        sources: MAP_SOURCES[view.id] ?? [],
        layers,
        items: pageItems,
        entities,
        relations: pageRelations,
        links,
        snapshot: {
          snapshotId: `snap_${snapshotSeq}`,
          eventCursor: `ev_${eventSeq}`,
          authEpoch: `ep_${authEpoch}`,
        },
        page: {
          cursor: hasMore ? `p_${offset + limit}` : null,
          hasMore,
          totalAuthorized: allAuthorizedItems.length,
        },
        capabilities,
        notices,
      }
    },

    async getEntity(entityId: string): Promise<EntityDetail | null> {
      if (!authorizedForEntity(entityId)) return null
      const rec = entityMap.get(entityId)!
      const detail = structuredClone(rec.detail)
      detail.progress = progressRecords
        .filter((p) => p.objectiveId === entityId)
        .map((p) => structuredClone(p))
      detail.relatedAnchors = spatialItems
        .filter((item) => item.entityId === entityId && item.spatialRef.kind === 'anchor' && (!item.gmOnly || canSeeGmOnly(principal)))
        .map((item) => {
          const ref = item.spatialRef as Extract<typeof item.spatialRef, { kind: 'anchor' }>
          return {
            anchorId: ref.anchorId,
            contextId: item.contextId ?? 'default',
            partitionId: ref.partitionId,
            frameRef: ref.frameRef,
            geometry: structuredClone(ref.geometry),
            targetPlaceId: ref.targetPlaceId,
          }
        })
      detail.relations = relations.filter(
        (rel) =>
          (rel.fromEntityId === entityId || rel.toEntityId === entityId) &&
          authorizedForEntity(rel.fromEntityId) &&
          authorizedForEntity(rel.toEntityId),
      )
      return detail
    },

    async dispatchCommand(command: PresentationCommand): Promise<CommandReceipt> {
      const envCheck = validateCommandEnvelope(command)
      if (!envCheck.ok) {
        return { ok: false, operationId: command?.operationId ?? '', code: 'VALIDATION_ERROR', message: envCheck.message }
      }

      if (cache) {
        const attachmentError = checkPersistentAttachments(command)
        if (attachmentError) return attachmentError
      }

      // Idempotency & operation conflict check scoped per principal
      const opKey = `${principal}::${command.operationId}`
      const payloadHash = stableHash({ type: command.type, payload: command.payload })
      const prior = operations.get(opKey)
      if (prior) {
        if (prior.payloadHash !== payloadHash) {
          return {
            ok: false,
            operationId: command.operationId,
            code: 'OPERATION_CONFLICT',
            message: `Operation ID "${command.operationId}" was already used with a different payload.`,
          }
        }
        return prior.receipt.ok ? { ...prior.receipt, deduplicated: true } : prior.receipt
      }

      const recordAndReturn = (receipt: CommandReceipt): CommandReceipt => {
        operations.set(opKey, { payloadHash, receipt })
        return receipt
      }

      if (command.type === 'annotation.create') {
        const view = VIEWS.find((v) => v.id === command.payload.viewId)
        if (!view) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'View not found.' })
        }
        if (!capabilitiesFor(principal, view).createAnnotation) {
          return recordAndReturn({
            ok: false,
            operationId: command.operationId,
            code: 'FORBIDDEN',
            message: `${principal} does not have permission to create annotations.`,
          })
        }
        const frame = findFrame(command.payload.frameRef.id, command.payload.frameRef.revision)
        if (!frame || frame.id !== view.frameRef.id || frame.revision !== view.frameRef.revision) {
          return recordAndReturn({
            ok: false,
            operationId: command.operationId,
            code: 'VALIDATION_ERROR',
            message: 'Frame reference does not match the target view frame.',
          })
        }
        const geomCheck = validateGeometry(command.payload.geometry, frame)
        if (!geomCheck.ok) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: geomCheck.message })
        }
        const title = command.payload.title.trim()
        if (!title) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Title is required.' })
        }

        const seq = ++overlay.nextIdSeq
        const isObjective = command.payload.kind === 'objective'
        const entityId = isObjective ? `objective.user.${seq}` : `post.user.${seq}`
        const anchorId = `anchor.user.${seq}`
        const presetAttachments = (command.payload.attachmentIds ?? [])
          .map((id) => DEMO_ATTACHMENTS[id])
          .filter((a): a is NonNullable<typeof a> => Boolean(a))
        const uploadedAttachments = command.payload.attachments ? [...command.payload.attachments] : []
        const attachments = [...presetAttachments, ...uploadedAttachments]

        const createdEntity: SeedEntityRecord = {
          worldId: view.worldId,
          contextId: view.contextId,
          detail: {
            id: entityId,
            kind: isObjective ? 'objective' : 'post',
            title,
            subtitle: `${principal} · ${isObjective ? 'objective' : 'post'}`,
            revision: '1',
            status: isObjective ? 'planned' : undefined,
            authorName: principal,
            createdAt: new Date().toISOString(),
            thumbnailUrl: attachments[0]?.posterUrl ?? attachments[0]?.url,
            hasVideo: attachments.some((a) => a.kind === 'video'),
            provenance: { origin: 'authored' },
            body: command.payload.body.trim() || title,
            attachments,
            comments: [],
          },
        }
        entityMap.set(entityId, createdEntity)
        overlay.createdEntities.push(clonePlain(createdEntity))

        if (isObjective) {
          const owner = command.payload.progressOwner ?? {
            kind: 'group',
            id: 'group.crew.alpha',
            label: 'Crew Alpha (Shared)',
          }
          const createdProg: ObjectiveProgress = {
            objectiveId: entityId,
            ownerRef: owner,
            contextId: view.contextId,
            state: 'planned',
            revision: '1',
            updatedBy: principal,
            updatedAt: new Date().toISOString(),
          }
          progressRecords.push(createdProg)
          overlay.createdProgress.push(clonePlain(createdProg))
        }

        const createdSpatialItem: SeedSpatialRecord = {
          id: `item.${anchorId}`,
          viewId: view.id,
          entityId,
          layerId: isObjective ? 'objectives' : 'posts',
          symbol: isObjective ? 'objective' : 'post',
          label: title,
          badge: isObjective ? 'planned' : attachments.some((a) => a.kind === 'video') ? 'Clip' : undefined,
          movable: true,
          contextId: view.contextId,
          spatialRef: {
            kind: 'anchor',
            anchorId,
            revision: '1',
            frameRef: clonePlain(command.payload.frameRef),
            partitionId: command.payload.partitionId,
            geometry: clonePlain(command.payload.geometry),
            targetPlaceId: command.payload.targetPlaceId,
          },
        }
        spatialItems.push(createdSpatialItem)
        overlay.createdSpatial.push(clonePlain(createdSpatialItem))

        if (command.payload.targetPlaceId && entityMap.has(command.payload.targetPlaceId)) {
          const createdRel: RelationSummary = {
            id: `rel.user.${seq}`,
            predicate: isObjective ? 'targets_place' : 'about_place',
            fromEntityId: entityId,
            toEntityId: command.payload.targetPlaceId,
            provenance: { origin: 'authored' },
          }
          relations.push(createdRel)
          overlay.createdRelations.push(clonePlain(createdRel))
        }

        const storageError = saveOverlay(command.operationId)
        if (storageError) return storageError
        const eventCursor = emitEvent(view.id, command.type, entityId)
        return recordAndReturn({ ok: true, operationId: command.operationId, entityId, anchorId, revision: '1', eventCursor })
      }

      if (command.type === 'anchor.move') {
        const item = spatialItems.find(
          (entry) => entry.spatialRef.kind === 'anchor' && entry.spatialRef.anchorId === command.payload.anchorId,
        )
        if (!item || item.spatialRef.kind !== 'anchor') {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Anchor not found.' })
        }
        const view = VIEWS.find((v) => v.id === item.viewId)!
        if (!capabilitiesFor(principal, view).moveAnchor) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'FORBIDDEN', message: `${principal} cannot move anchors.` })
        }
        if (item.spatialRef.revision !== command.payload.expectedRevision) {
          return recordAndReturn({
            ok: false,
            operationId: command.operationId,
            code: 'REVISION_CONFLICT',
            message: `Anchor revision mismatch (expected ${command.payload.expectedRevision}, current ${item.spatialRef.revision}).`,
            currentRevision: item.spatialRef.revision,
          })
        }
        const frame = findFrame(command.payload.frameRef.id, command.payload.frameRef.revision)
        if (!frame || frame.id !== item.spatialRef.frameRef.id || frame.revision !== item.spatialRef.frameRef.revision) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Frame mismatch.' })
        }
        const geomCheck = validateGeometry(command.payload.geometry, frame)
        if (!geomCheck.ok) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: geomCheck.message })
        }

        const nextRev = String(Number(item.spatialRef.revision) + 1)
        item.spatialRef = {
          ...item.spatialRef,
          revision: nextRev,
          partitionId: command.payload.partitionId,
          geometry: command.payload.geometry,
        }
        overlay.anchorPositions[item.spatialRef.anchorId] = {
          revision: nextRev,
          position: [command.payload.geometry.position[0], command.payload.geometry.position[1]],
        }
        const storageError = saveOverlay(command.operationId)
        if (storageError) return storageError
        const eventCursor = emitEvent(item.viewId, command.type, item.entityId)
        return recordAndReturn({
          ok: true,
          operationId: command.operationId,
          entityId: item.entityId,
          anchorId: item.spatialRef.anchorId,
          revision: nextRev,
          eventCursor,
        })
      }

      if (command.type === 'anchor.remove') {
        const index = spatialItems.findIndex(
          (entry) => entry.spatialRef.kind === 'anchor' && entry.spatialRef.anchorId === command.payload.anchorId,
        )
        if (index === -1) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Anchor not found.' })
        }
        const item = spatialItems[index]
        if (item.spatialRef.kind !== 'anchor') {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Target is not an anchor.' })
        }
        const view = VIEWS.find((v) => v.id === item.viewId)!
        if (!capabilitiesFor(principal, view).removeAnchor) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'FORBIDDEN', message: `${principal} cannot remove anchors.` })
        }
        if (item.spatialRef.revision !== command.payload.expectedRevision) {
          return recordAndReturn({
            ok: false,
            operationId: command.operationId,
            code: 'REVISION_CONFLICT',
            message: 'Anchor revision mismatch.',
            currentRevision: item.spatialRef.revision,
          })
        }

        // Remove only the spatial anchor; the underlying Post/Objective entity remains intact!
        spatialItems.splice(index, 1)
        if (!overlay.removedAnchors.includes(command.payload.anchorId)) {
          overlay.removedAnchors.push(command.payload.anchorId)
          const storageError = saveOverlay(command.operationId)
          if (storageError) return storageError
        }
        const eventCursor = emitEvent(item.viewId, command.type, item.entityId)
        return recordAndReturn({
          ok: true,
          operationId: command.operationId,
          entityId: item.entityId,
          anchorId: command.payload.anchorId,
          revision: String(Number(command.payload.expectedRevision) + 1),
          eventCursor,
        })
      }

      if (command.type === 'layout.move') {
        const rec = layoutItems.find(
          (entry) => entry.viewId === command.payload.viewId && entry.placement.placementId === command.payload.placementId,
        )
        if (!rec) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Layout placement not found.' })
        }
        const view = VIEWS.find((v) => v.id === rec.viewId)!
        if (!capabilitiesFor(principal, view).moveLayout) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'FORBIDDEN', message: `${principal} cannot move graph placements.` })
        }
        if (rec.placement.revision !== command.payload.expectedRevision) {
          return recordAndReturn({
            ok: false,
            operationId: command.operationId,
            code: 'REVISION_CONFLICT',
            message: 'Layout placement revision mismatch.',
            currentRevision: rec.placement.revision,
          })
        }
        if (!Number.isFinite(command.payload.position[0]) || !Number.isFinite(command.payload.position[1])) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Position must be finite.' })
        }

        const nextRev = String(Number(rec.placement.revision) + 1)
        rec.placement = {
          ...rec.placement,
          revision: nextRev,
          position: [command.payload.position[0], command.payload.position[1]],
        }
        overlay.layoutPositions[rec.placement.placementId] = {
          revision: nextRev,
          position: [command.payload.position[0], command.payload.position[1]],
        }
        const storageError = saveOverlay(command.operationId)
        if (storageError) return storageError
        const eventCursor = emitEvent(rec.viewId, command.type, rec.entityId)
        return recordAndReturn({
          ok: true,
          operationId: command.operationId,
          entityId: rec.entityId,
          placementId: rec.placement.placementId,
          revision: nextRev,
          eventCursor,
        })
      }

      if (command.type === 'objective.progress.set') {
        const entity = entityMap.get(command.payload.objectiveId)
        if (!entity || entity.detail.kind !== 'objective') {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Objective not found.' })
        }
        if (principal === 'crew.viewer') {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'FORBIDDEN', message: 'Viewers cannot update progress.' })
        }
        const existing = progressRecords.find(
          (p) =>
            p.objectiveId === command.payload.objectiveId &&
            p.ownerRef.kind === command.payload.ownerRef.kind &&
            p.ownerRef.id === command.payload.ownerRef.id &&
            p.contextId === command.payload.contextId,
        )
        if (existing) {
          if (existing.revision !== command.payload.expectedRevision) {
            return recordAndReturn({
              ok: false,
              operationId: command.operationId,
              code: 'REVISION_CONFLICT',
              message: 'Progress revision mismatch.',
              currentRevision: existing.revision,
            })
          }
          existing.state = command.payload.state
          existing.revision = String(Number(existing.revision) + 1)
          existing.updatedBy = principal
          existing.updatedAt = new Date().toISOString()
          // Reflect shared group progress on the objective summary badge
          if (existing.ownerRef.kind === 'group') {
            entity.detail.status = existing.state
            for (const item of spatialItems) {
              if (item.entityId === existing.objectiveId) item.badge = existing.state
            }
          }
          const progKey = `${existing.objectiveId}:${existing.ownerRef.kind}:${existing.ownerRef.id}:${existing.contextId}`
          overlay.progressUpdates[progKey] = {
            state: existing.state,
            revision: existing.revision,
            updatedBy: existing.updatedBy,
            updatedAt: existing.updatedAt,
          }
          const storageError = saveOverlay(command.operationId)
          if (storageError) return storageError
          const eventCursor = emitEvent('gta6.map', command.type, existing.objectiveId)
          return recordAndReturn({
            ok: true,
            operationId: command.operationId,
            entityId: existing.objectiveId,
            revision: existing.revision,
            eventCursor,
          })
        }

        const created = {
          objectiveId: command.payload.objectiveId,
          ownerRef: command.payload.ownerRef,
          contextId: command.payload.contextId,
          state: command.payload.state,
          revision: '1',
          updatedBy: principal,
          updatedAt: new Date().toISOString(),
        }
        progressRecords.push(created)
        overlay.createdProgress.push(clonePlain(created))
        const storageError = saveOverlay(command.operationId)
        if (storageError) return storageError
        const eventCursor = emitEvent('gta6.map', command.type, created.objectiveId)
        return recordAndReturn({ ok: true, operationId: command.operationId, entityId: created.objectiveId, revision: '1', eventCursor })
      }

      if (command.type === 'drawing.create') {
        const view = VIEWS.find((v) => v.id === command.payload.viewId)
        if (!view) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'View not found.' })
        }
        if (!capabilitiesFor(principal, view).draw) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'FORBIDDEN', message: `${principal} cannot draw on this view.` })
        }
        const frame = findFrame(command.payload.frameRef.id, command.payload.frameRef.revision)
        if (!frame || frame.id !== view.frameRef.id || frame.revision !== view.frameRef.revision) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: 'Frame mismatch.' })
        }
        const geomCheck = validateGeometry(command.payload.geometry, frame)
        if (!geomCheck.ok) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'VALIDATION_ERROR', message: geomCheck.message })
        }

        const seq = ++overlay.nextIdSeq
        const drawingId = `drawing.user.${seq}`
        const label = command.payload.style.label?.trim() || `${command.payload.style.kind} #${seq}`
        const createdDrawingEntity: SeedEntityRecord = {
          worldId: view.worldId,
          contextId: view.contextId,
          detail: {
            id: drawingId,
            kind: 'drawing',
            title: label,
            subtitle: `${principal} · ${command.payload.style.kind}`,
            revision: '1',
            authorName: principal,
            createdAt: new Date().toISOString(),
            provenance: { origin: 'authored' },
            body: `Authored ${command.payload.style.kind} element in ${view.title}.`,
          },
        }
        entityMap.set(drawingId, createdDrawingEntity)
        overlay.createdEntities.push(clonePlain(createdDrawingEntity))

        const createdDrawingSpatial: SeedSpatialRecord = {
          id: `item.${drawingId}`,
          viewId: view.id,
          entityId: drawingId,
          layerId: 'drawings',
          symbol: 'drawing',
          label,
          movable: false,
          contextId: view.contextId,
          spatialRef: {
            kind: 'drawing',
            drawingId,
            revision: '1',
            frameRef: clonePlain(command.payload.frameRef),
            partitionId: command.payload.partitionId,
            geometry: clonePlain(command.payload.geometry),
            style: clonePlain(command.payload.style),
          },
        }
        spatialItems.push(createdDrawingSpatial)
        overlay.createdSpatial.push(clonePlain(createdDrawingSpatial))
        const storageError = saveOverlay(command.operationId)
        if (storageError) return storageError
        const eventCursor = emitEvent(view.id, command.type, drawingId)
        return recordAndReturn({ ok: true, operationId: command.operationId, entityId: drawingId, drawingId, revision: '1', eventCursor })
      }

      if (command.type === 'drawing.remove') {
        const index = spatialItems.findIndex(
          (entry) => entry.spatialRef.kind === 'drawing' && entry.spatialRef.drawingId === command.payload.drawingId,
        )
        if (index === -1) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'NOT_FOUND', message: 'Drawing not found.' })
        }
        const item = spatialItems[index]
        const view = VIEWS.find((v) => v.id === item.viewId)!
        if (!capabilitiesFor(principal, view).draw) {
          return recordAndReturn({ ok: false, operationId: command.operationId, code: 'FORBIDDEN', message: `${principal} cannot remove drawings.` })
        }
        if (item.spatialRef.revision !== command.payload.expectedRevision) {
          return recordAndReturn({
            ok: false,
            operationId: command.operationId,
            code: 'REVISION_CONFLICT',
            message: 'Drawing revision mismatch.',
            currentRevision: item.spatialRef.revision,
          })
        }
        spatialItems.splice(index, 1)
        if (!overlay.removedDrawings.includes(command.payload.drawingId)) {
          overlay.removedDrawings.push(command.payload.drawingId)
        }
        const storageError = saveOverlay(command.operationId)
        if (storageError) return storageError
        const eventCursor = emitEvent(item.viewId, command.type, item.entityId)
        return recordAndReturn({
          ok: true,
          operationId: command.operationId,
          entityId: item.entityId,
          drawingId: command.payload.drawingId,
          revision: String(Number(command.payload.expectedRevision) + 1),
          eventCursor,
        })
      }

      return recordAndReturn({ ok: false, operationId: (command as { operationId: string }).operationId, code: 'VALIDATION_ERROR', message: 'Unknown command type.' })
    },

    async pollEvents(viewId: string, afterCursor: string): Promise<EventBatch> {
      const afterNum = Number.parseInt(afterCursor.replace(/^ev_/, ''), 10) || 0
      const matching = events.filter((ev) => {
        const num = Number.parseInt(ev.cursor.replace(/^ev_/, ''), 10) || 0
        if (num <= afterNum) return false
        if (ev.viewId !== viewId) return false
        if (ev.entityId && !authorizedForEntity(ev.entityId)) return false
        return true
      })
      const next = matching.at(-1)?.cursor ?? afterCursor
      return { events: matching, nextCursor: next }
    },

    subscribe(listener: (event: PresentationEvent) => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
