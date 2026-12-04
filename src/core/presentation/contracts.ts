/**
 * Framework-neutral presentation, spatial, and canvas contracts.
 *
 * Implements the four-contract boundary from Tint Presentation Service v0.1.0:
 *   A. Domain identity & provenance references
 *   B. Presentation read projections (ViewQuery -> ViewSnapshot, EntityDetail)
 *   C. Application commands, receipts, conflicts, and cursor-based replay events
 *   D. Local renderer interaction (Camera, HitResult, SelectionRef, Presence)
 *
 * Pure TypeScript: zero React/Svelte imports and no renderer engine types.
 */

export const PRESENTATION_SCHEMA_VERSION = '0.1.0' as const

export type FrameRef = {
  id: string
  revision: string
}

export type FrameKind = 'cartesian-2d' | 'cartesian-3d' | 'geographic'

export type FrameAxis = {
  name: string
  direction: 'right' | 'left' | 'up' | 'down' | 'east' | 'north' | 'up-vertical'
  units: string
}

export type FrameBounds = {
  min: readonly [number, number] | readonly [number, number, number]
  max: readonly [number, number] | readonly [number, number, number]
}

export type GridMetadata = {
  shape: 'square' | 'dot' | 'hex'
  spacing: number
  orientation?: 'flat-top' | 'pointy-top'
  unitLabel?: string
}

export type SpatialFrame = {
  id: string
  revision: string
  kind: FrameKind
  dimension: 2 | 3
  axes: readonly FrameAxis[]
  bounds?: FrameBounds
  crs?: string
  verticalRef?: string
  grid?: GridMetadata
}

export type Position2D = readonly [number, number]
export type Position3D = readonly [number, number, number]
export type Position = Position2D | Position3D

export type Geometry =
  | { kind: 'point'; position: Position }
  | { kind: 'line_string'; positions: readonly Position[] }
  | { kind: 'polygon'; rings: readonly (readonly Position[])[] }

/** Tagged camera union — never collapses orthographic, map, and 3D cameras into one zoom number. */
export type CanvasCamera =
  | {
      kind: 'orthographic'
      pan: Position2D
      scale: number
      rotation?: number
    }
  | {
      kind: 'map'
      frameRef: FrameRef
      center: Position2D
      scale: number
      rotation?: number
    }
  | {
      kind: 'perspective'
      frameRef: FrameRef
      position: Position3D
      target: Position3D
      fovDeg: number
      near: number
      far: number
    }

export type HitPickKind = 'plane' | 'surface' | 'grid-snap' | 'feature'

export type HitResult = {
  screen: { x: number; y: number }
  world?: {
    frameRef: FrameRef
    partitionId: string
    position: Position
    pickKind: HitPickKind
  }
  renderItemId?: string
}

/**
 * Cross-view semantic selection reference.
 * Selecting a second representation of the same entity opens the same inspector
 * without pretending the two render items are identical.
 */
export type SelectionRef = {
  viewId: string
  renderItemId: string
  entityId: string
  anchorId?: string
  featureId?: string
  occurrenceId?: string
  placementId?: string
}

export type CanvasSelection = {
  items: readonly SelectionRef[]
  primary?: SelectionRef
}

export type CanvasTool =
  | 'select'
  | 'pan'
  | 'post'
  | 'objective'
  | 'draw-stroke'
  | 'draw-arrow'
  | 'draw-text'

export type EntityKind =
  | 'place'
  | 'post'
  | 'objective'
  | 'drawing'
  | 'actor'
  | 'journal'
  | 'asset_candidate'
  | 'source_snapshot'
  | 'secret'

export type ProvenanceOrigin = 'imported' | 'authored' | 'inferred' | 'fixture'

export type Provenance = {
  origin: ProvenanceOrigin
  sourceId?: string
  sourceRevision?: string
  upstreamId?: string
  attribution?: string
  independentlyVerified?: boolean
  status?: 'confirmed' | 'unconfirmed' | 'unknown'
  nameStatus?: 'source_reported' | 'unknown'
  verification?: 'source_reported' | 'unconfirmed'
}

export type EntitySummary = {
  id: string
  kind: EntityKind
  title: string
  subtitle?: string
  revision: string
  status?: string
  tags?: readonly string[]
  authorName?: string
  createdAt?: string
  thumbnailUrl?: string
  hasVideo?: boolean
  provenance?: Provenance
}

export type ProgressState = 'planned' | 'active' | 'blocked' | 'done'

export type ObjectiveProgress = {
  objectiveId: string
  ownerRef: { kind: 'individual' | 'group'; id: string; label: string }
  contextId: string
  state: ProgressState
  revision: string
  updatedBy?: string
  updatedAt?: string
}

export type AttachmentSummary = {
  id: string
  kind: 'image' | 'video'
  title: string
  url: string
  posterUrl?: string
  status: 'ready' | 'pending_ingestion'
  attribution?: string
  isFixture?: boolean
}

export type ThreadComment = {
  id: string
  authorName: string
  body: string
  createdAt: string
}

export type RelatedAnchor = {
  anchorId: string
  contextId: string
  partitionId: string
  frameRef: FrameRef
  geometry: Geometry
  targetPlaceId?: string
}

export type EntityDetail = EntitySummary & {
  body?: string
  attachments?: readonly AttachmentSummary[]
  comments?: readonly ThreadComment[]
  progress?: readonly ObjectiveProgress[]
  relatedAnchors?: readonly RelatedAnchor[]
  sourceRecordId?: string
  gamePosition?: Position2D
  realWorldCounterpart?: {
    name?: string
    latitude?: number
    longitude?: number
  }
  rawSource?: unknown
  relations?: readonly RelationSummary[]
}

export type RelationSummary = {
  id: string
  predicate:
    | 'has_world'
    | 'in_world'
    | 'derived_from'
    | 'about_place'
    | 'targets_place'
    | 'attachment_candidate'
    | 'contains'
    | 'connected_to'
  fromEntityId: string
  toEntityId: string
  provenance?: Provenance
}

export type SpatialRef =
  | {
      kind: 'anchor'
      anchorId: string
      revision: string
      frameRef: FrameRef
      partitionId: string
      geometry: Geometry
      targetPlaceId?: string
    }
  | {
      kind: 'feature'
      featureId: string
      revision: string
      frameRef: FrameRef
      partitionId: string
      geometry: Geometry
    }
  | {
      kind: 'occurrence'
      occurrenceId: string
      revision: string
      frameRef: FrameRef
      partitionId: string
      geometry: Geometry
    }
  | {
      kind: 'drawing'
      drawingId: string
      revision: string
      frameRef: FrameRef
      partitionId: string
      geometry: Geometry
      style: {
        kind: 'stroke' | 'arrow' | 'text' | 'region'
        color?: string
        label?: string
      }
    }

export type LayoutPlacement = {
  placementId: string
  revision: string
  position: Position2D
  size?: { width: number; height: number }
}

export type RenderItem =
  | {
      kind: 'spatial'
      id: string
      entityId: string
      layerId: string
      symbol: 'place' | 'post' | 'objective' | 'drawing' | 'occurrence' | 'secret'
      label: string
      shortLabel?: string
      recordId?: string
      spatialRef: SpatialRef
      badge?: string
      color?: string
      movable?: boolean
    }
  | {
      kind: 'graph-node'
      id: string
      entityId: string
      layerId: string
      label: string
      subtitle?: string
      entityKind: EntityKind
      placement: LayoutPlacement
      unlocated?: boolean
      movable?: boolean
    }

export type GraphLink = {
  id: string
  relationId: string
  predicate: RelationSummary['predicate']
  fromRenderItemId: string
  toRenderItemId: string
  label: string
}

export type RasterTileEntry = {
  /** Pyramid level. Older manifest URLs encode the level as the parent directory. */
  zoom?: number
  id: string
  url: string
  bounds: {
    min: Position2D
    max: Position2D
  }
  attribution?: {
    text: string
    url?: string
  }
}

export type RasterTileManifest = {
  schema_version: string
  id: string
  revision: string
  kind: 'raster_tiles'
  frame_ref: FrameRef
  availability: 'ready' | 'unavailable'
  attribution: {
    text: string
    url?: string
    license_url?: string
    changes?: string
  }
  descriptor: {
    frame_bounds: { min: Position2D; max: Position2D }
    y_axis: 'up' | 'down'
    tile_pixels: number
    initial_bounds: { min: Position2D; max: Position2D }
    coverage_bounds?: { min: Position2D; max: Position2D }
    detail_bounds?: { min: Position2D; max: Position2D }
    detail_view_bounds?: { min: Position2D; max: Position2D }
    source_revision: string
    source_url?: string
    registration?: string
    coverage?: string
    independent_game_validation?: boolean
    tiles: readonly RasterTileEntry[]
  }
}

export type MapSource = {
  id: string
  kind: 'raster-overview' | 'tile-pyramid' | 'dot-grid' | 'square-grid' | 'blank' | 'model-3d'
  label: string
  frameRef: FrameRef
  status: 'ready' | 'standin_vector' | 'pending_ingestion' | 'unavailable'
  manifestUrl?: string
  sourceRevision?: string
  attribution?: string
  attributionUrl?: string
  initialBounds?: { min: Position2D; max: Position2D }
  coverageBounds?: { min: Position2D; max: Position2D }
  detailViewBounds?: { min: Position2D; max: Position2D }
  tileConfig?: {
    tileSizePx: number
    logicalZ0SizePx: number
    logicalZ0TilesPerSide: number
    minZoom: number
    maxZoom: number
    filenameTemplate: string
  }
  grid?: GridMetadata
}

export type LayerSpec = {
  id: string
  label: string
  defaultVisible: boolean
  itemCount: number
}

export type ViewKind = 'map' | 'graph' | 'canvas'

export type ViewSpec = {
  id: string
  revision: string
  kind: ViewKind
  title: string
  subtitle?: string
  worldId: string
  contextId: string
  partitionId: string
  frameRef: FrameRef
}

export type SnapshotPosition = {
  snapshotId: string
  eventCursor: string
  authEpoch: string
}

export type PageInfo = {
  cursor: string | null
  hasMore: boolean
  totalAuthorized: number
}

export type CapabilityMap = {
  createAnnotation: boolean
  moveAnchor: boolean
  removeAnchor: boolean
  moveLayout: boolean
  setObjectiveProgress: boolean
  draw: boolean
}

export type ViewNotice = {
  code: 'PENDING_PUBLISHER_PACK' | 'UNSUPPORTED_RENDERER' | 'READ_ONLY' | 'FIXTURE_DATA'
  severity: 'info' | 'warning'
  message: string
}

export type ViewSnapshot = {
  schemaVersion: typeof PRESENTATION_SCHEMA_VERSION
  projectionId: string
  view: ViewSpec
  frames: readonly SpatialFrame[]
  sources: readonly MapSource[]
  layers: readonly LayerSpec[]
  items: readonly RenderItem[]
  entities: Readonly<Record<string, EntitySummary>>
  relations: readonly RelationSummary[]
  links: readonly GraphLink[]
  snapshot: SnapshotPosition
  page: PageInfo
  capabilities: CapabilityMap
  notices: readonly ViewNotice[]
}

export type ViewQuery = {
  viewId: string
  bounds?: {
    frameRef: FrameRef
    min: Position2D
    max: Position2D
  }
  layerIds?: readonly string[]
  limit?: number
  cursor?: string | null
}

export type PresentationCommand =
  | {
      operationId: string
      type: 'annotation.create'
      payload: {
        viewId: string
        title: string
        body: string
        frameRef: FrameRef
        partitionId: string
        geometry: { kind: 'point'; position: Position2D }
        targetPlaceId?: string
        attachmentIds?: readonly string[]
        attachments?: readonly AttachmentSummary[]
        kind?: 'post' | 'objective'
        progressOwner?: { kind: 'individual' | 'group'; id: string; label: string }
      }
    }
  | {
      operationId: string
      type: 'anchor.move'
      payload: {
        anchorId: string
        expectedRevision: string
        frameRef: FrameRef
        partitionId: string
        geometry: { kind: 'point'; position: Position2D }
      }
    }
  | {
      operationId: string
      type: 'anchor.remove'
      payload: {
        anchorId: string
        expectedRevision: string
      }
    }
  | {
      operationId: string
      type: 'layout.move'
      payload: {
        viewId: string
        placementId: string
        expectedRevision: string
        position: Position2D
      }
    }
  | {
      operationId: string
      type: 'objective.progress.set'
      payload: {
        objectiveId: string
        ownerRef: { kind: 'individual' | 'group'; id: string; label: string }
        contextId: string
        expectedRevision: string
        state: ProgressState
      }
    }
  | {
      operationId: string
      type: 'drawing.create'
      payload: {
        viewId: string
        frameRef: FrameRef
        partitionId: string
        style: { kind: 'stroke' | 'arrow' | 'text'; color?: string; label?: string }
        geometry: Geometry
      }
    }
  | {
      operationId: string
      type: 'drawing.remove'
      payload: {
        drawingId: string
        expectedRevision: string
      }
    }

export type CommandErrorCode =
  | 'STORAGE_ERROR'
  | 'FORBIDDEN'
  | 'REVISION_CONFLICT'
  | 'OPERATION_CONFLICT'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'

export type CommandReceipt =
  | {
      ok: true
      operationId: string
      deduplicated?: boolean
      entityId?: string
      anchorId?: string
      placementId?: string
      drawingId?: string
      revision: string
      eventCursor: string
    }
  | {
      ok: false
      operationId: string
      code: CommandErrorCode
      message: string
      currentRevision?: string
    }

export type PresentationEvent = {
  cursor: string
  viewId: string
  kind: 'projection.invalidated' | 'command.accepted'
  commandType?: PresentationCommand['type']
  entityId?: string
  actorId: string
  at: string
}

export type EventBatch = {
  events: readonly PresentationEvent[]
  nextCursor: string
  resetRequired?: boolean
}

export type PresenceParticipant = {
  id: string
  name: string
  color?: string
  viewId: string
  cursor?: Position2D
  selectedEntityId?: string
  draftStroke?: readonly Position2D[]
  status?: 'viewing' | 'drawing'
}

export type DemoPrincipalId = 'crew.editor' | 'crew.viewer' | 'campaign.player' | 'campaign.gm'

export type PresentationClient = {
  getPrincipal(): string
  setPrincipal?(principalId: DemoPrincipalId): void
  listViews(): Promise<readonly ViewSpec[]>
  queryView(query: ViewQuery): Promise<ViewSnapshot>
  getEntity(entityId: string): Promise<EntityDetail | null>
  dispatchCommand(command: PresentationCommand): Promise<CommandReceipt>
  pollEvents(viewId: string, afterCursor: string): Promise<EventBatch>
  subscribe(listener: (event: PresentationEvent) => void): () => void
}
