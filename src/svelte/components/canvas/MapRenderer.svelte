<script lang="ts">
  import { untrack } from 'svelte'
  import {
    clusterProjectedPoints,
    type CanvasTool,
    type Geometry,
    type MapSource,
    type PointCluster,
    type Position2D,
    type PresenceParticipant,
    type ProjectedPoint,
    type RasterTileEntry,
    type RasterTileManifest,
    type RenderItem,
    type SelectionRef,
    type SpatialFrame,
  } from '../../../core/presentation'
  import PresenceOverlay from './PresenceOverlay.svelte'

  type SpatialItem = Extract<RenderItem, { kind: 'spatial' }>
  type FitMode = 'initial' | 'overview' | 'detail'
  type TileLoadState = 'loading' | 'ready' | 'error'

  type Camera2D = {
    centerX: number
    centerY: number
    pixelsPerUnit: number
  }

  type Props = {
    viewId: string
    label: string
    frame: SpatialFrame
    sources: readonly MapSource[]
    items: readonly SpatialItem[]
    selectedEntityId?: string
    selectedItemId?: string
    tool: CanvasTool
    canMoveAnchor: boolean
    pendingPosition?: Position2D | null
    presence?: readonly PresenceParticipant[]
    onSelect: (ref: SelectionRef | null) => void
    onMoveAnchor: (anchorId: string, expectedRevision: string, position: Position2D) => void
    onPlaceAt: (position: Position2D) => void
    onCreateDrawing: (style: { kind: 'stroke' | 'arrow'; label?: string }, geometry: Geometry) => void
    onCursorMove?: (world: Position2D | undefined) => void
  }

  let {
    viewId,
    label,
    frame,
    sources,
    items,
    selectedEntityId,
    selectedItemId,
    tool,
    canMoveAnchor,
    pendingPosition = null,
    presence = [],
    onSelect,
    onMoveAnchor,
    onPlaceAt,
    onCreateDrawing,
    onCursorMove,
  }: Props = $props()

  const keyboardHelpId = $props.id()
  let stageEl: HTMLDivElement | null = null
  let stageSize = $state({ width: 800, height: 520 })
  let camera = $state<Camera2D>({ centerX: 1250, centerY: 2000, pixelsPerUnit: 0.12 })

  // Tile manifest & load tracking
  let manifest = $state.raw<RasterTileManifest | null>(null)
  let manifestDigest = $state('')
  let manifestError = $state<string | null>(null)
  let manifestLoading = $state(false)
  let tileStates = $state<Record<string, TileLoadState>>({})
  let tileRetries = $state<Record<string, number>>({})
  let detailsButton = $state<HTMLButtonElement>()
  let detailsOpen = $state(false)
  let copiedDigest = $state(false)
  let loadSeq = 0

  // Interaction state
  let panDrag: { pointerId: number; startX: number; startY: number; origin: Camera2D; moved: boolean } | null = null
  let itemDrag: {
    pointerId: number
    itemId: string
    anchorId: string
    revision: string
    originScreen: { x: number; y: number }
    moved: boolean
  } | null = null
  let dragPreview = $state<Record<string, Position2D>>({})
  let activeStroke = $state<Position2D[]>([])
  let drawingPointerId: number | null = null

  let primarySource = $derived(sources[0])
  let isTileSource = $derived(primarySource?.kind === 'tile-pyramid' && Boolean(primarySource?.manifestUrl))
  let yAxisUp = $derived(
    manifest ? manifest.descriptor.y_axis === 'up' : frame.axes.some((axis) => axis.name === 'y' && axis.direction === 'up'),
  )

  function resolveAssetUrl(raw: string): string {
    const base = new URL(import.meta.env.BASE_URL || '/', document.baseURI)
    if (raw.startsWith('/') && !raw.startsWith('//')) {
      return new URL(raw.slice(1), base).href
    }
    return new URL(raw, base).href
  }

  function tileZoomOf(tile: RasterTileEntry): number {
    const parts = tile.url.split('/')
    return tile.zoom ?? (Number(parts[parts.length - 2]) || 0)
  }

  function projectWorld(world: Position2D): { x: number; y: number } {
    const x = stageSize.width / 2 + (world[0] - camera.centerX) * camera.pixelsPerUnit
    const y = yAxisUp
      ? stageSize.height / 2 - (world[1] - camera.centerY) * camera.pixelsPerUnit
      : stageSize.height / 2 + (world[1] - camera.centerY) * camera.pixelsPerUnit
    return { x, y }
  }

  function unprojectScreen(screen: { x: number; y: number }): Position2D {
    const wx = camera.centerX + (screen.x - stageSize.width / 2) / camera.pixelsPerUnit
    const wy = yAxisUp
      ? camera.centerY - (screen.y - stageSize.height / 2) / camera.pixelsPerUnit
      : camera.centerY + (screen.y - stageSize.height / 2) / camera.pixelsPerUnit
    return [wx, wy]
  }

  function localPoint(event: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = stageEl?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function fitBox(bounds: { min: Position2D; max: Position2D }, padding = 48) {
    const spanX = Math.max(1, bounds.max[0] - bounds.min[0])
    const spanY = Math.max(1, bounds.max[1] - bounds.min[1])
    const availW = Math.max(1, stageSize.width - padding * 2)
    const availH = Math.max(1, stageSize.height - padding * 2)
    camera = {
      centerX: (bounds.min[0] + bounds.max[0]) / 2,
      centerY: (bounds.min[1] + bounds.max[1]) / 2,
      pixelsPerUnit: Math.min(availW / spanX, availH / spanY),
    }
  }

  export function fitView(mode: FitMode = 'initial') {
    const desc = manifest?.descriptor
    if (desc) {
      if (mode === 'overview' && desc.coverage_bounds) {
        fitBox(desc.coverage_bounds, 36)
        return
      }
      if (mode === 'detail' && desc.detail_view_bounds) {
        fitBox(desc.detail_view_bounds, 48)
        return
      }
      fitBox(desc.initial_bounds, 48)
      return
    }
    if (primarySource?.initialBounds) {
      if (mode === 'overview' && primarySource.coverageBounds) {
        fitBox(primarySource.coverageBounds, 36)
        return
      }
      if (mode === 'detail' && primarySource.detailViewBounds) {
        fitBox(primarySource.detailViewBounds, 48)
        return
      }
      fitBox(primarySource.initialBounds, 48)
      return
    }
    if (frame.bounds) {
      fitBox({ min: [frame.bounds.min[0], frame.bounds.min[1]], max: [frame.bounds.max[0], frame.bounds.max[1]] }, 36)
      return
    }
    camera = { centerX: 0, centerY: 0, pixelsPerUnit: 1 }
  }

  export function zoomBy(factor: number, focal?: { x: number; y: number }) {
    const at = focal ?? { x: stageSize.width / 2, y: stageSize.height / 2 }
    const before = unprojectScreen(at)
    const minScale = isTileSource ? 0.0125 : 0.2
    const maxScale = isTileSource ? 3.5 : 16
    const nextScale = Math.max(minScale, Math.min(maxScale, camera.pixelsPerUnit * factor))
    camera = { ...camera, pixelsPerUnit: nextScale }
    const after = unprojectScreen(at)
    camera = {
      centerX: camera.centerX + (before[0] - after[0]),
      centerY: camera.centerY + (before[1] - after[1]),
      pixelsPerUnit: nextScale,
    }
  }

  async function loadManifest(url: string) {
    const seq = ++loadSeq
    manifestLoading = true
    manifestError = null
    tileStates = {}
    tileRetries = {}
    try {
      const response = await fetch(resolveAssetUrl(url))
      if (!response.ok) {
        throw new Error(`${url} HTTP ${response.status}`)
      }
      const bytes = await response.arrayBuffer()
      const decoded = JSON.parse(new TextDecoder().decode(bytes)) as RasterTileManifest
      if (
        decoded.kind !== 'raster_tiles' ||
        (decoded.descriptor?.y_axis !== 'up' && decoded.descriptor?.y_axis !== 'down') ||
        !Array.isArray(decoded.descriptor?.tiles)
      ) {
        throw new Error('Unsupported or malformed raster tile manifest.')
      }
      if (decoded.frame_ref.id !== frame.id || decoded.frame_ref.revision !== frame.revision) {
        throw new Error(`Manifest frame ${decoded.frame_ref.id}@${decoded.frame_ref.revision} does not match ${frame.id}@${frame.revision}.`)
      }
      let hex = ''
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const hashBuffer = await crypto.subtle.digest('SHA-256', bytes)
        hex = Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, '0')).join('')
      }
      if (seq !== loadSeq) return
      manifest = decoded
      manifestDigest = hex
      manifestLoading = false
      fitView('initial')
    } catch (err) {
      if (seq !== loadSeq) return
      manifest = null
      manifestDigest = ''
      manifestLoading = false
      manifestError = err instanceof Error ? err.message : String(err)
    }
  }

  export function retryLoad() {
    if (manifestError && primarySource?.manifestUrl) {
      void loadManifest(primarySource.manifestUrl)
      return
    }
    const nextStates = { ...tileStates }
    for (const [id, state] of Object.entries(nextStates)) {
      if (state === 'error') {
        nextStates[id] = 'loading'
        tileRetries[id] = (tileRetries[id] ?? 0) + 1
      }
    }
    tileStates = nextStates
  }

  $effect(() => {
    const url = primarySource?.manifestUrl
    if (primarySource?.kind === 'tile-pyramid' && url) {
      untrack(() => {
        void loadManifest(url)
      })
    } else {
      loadSeq++
      manifest = null
      manifestDigest = ''
      manifestError = null
      manifestLoading = false
      tileStates = {}
      untrack(() => fitView('initial'))
    }
  })

  $effect(() => {
    if (!stageEl || typeof ResizeObserver === 'undefined') return
    let measured = false
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) {
        stageSize = { width: rect.width, height: rect.height }
        if (!measured) {
          measured = true
          fitView('initial')
        }
      }
    })
    ro.observe(stageEl)
    return () => ro.disconnect()
  })

  const levelSpans = $derived.by(() => {
    const spans = new Map<number, number>()
    for (const tile of manifest?.descriptor.tiles ?? []) {
      const zoom = tileZoomOf(tile)
      if (!spans.has(zoom)) spans.set(zoom, tile.bounds.max[0] - tile.bounds.min[0])
    }
    return Array.from(spans.entries()).sort(([left], [right]) => left - right)
  })

  // Compute visible listed tiles for the current viewport
  let visibleTiles = $derived.by(() => {
    if (!manifest) return [] as RasterTileEntry[]
    const tl = unprojectScreen({ x: 0, y: 0 })
    const br = unprojectScreen({ x: stageSize.width, y: stageSize.height })
    const minX = Math.min(tl[0], br[0])
    const maxX = Math.max(tl[0], br[0])
    const minY = Math.min(tl[1], br[1])
    const maxY = Math.max(tl[1], br[1])
    let highestLevel = levelSpans[0]?.[0]
    for (let i = 1; i < levelSpans.length; i++) {
      if (camera.pixelsPerUnit * levelSpans[i - 1][1] < manifest.descriptor.tile_pixels * 0.88) break
      highestLevel = levelSpans[i][0]
    }

    return manifest.descriptor.tiles
      .filter((tile) => {
        if (tileZoomOf(tile) > highestLevel) return false
        return (
          tile.bounds.min[0] < maxX &&
          tile.bounds.max[0] > minX &&
          tile.bounds.min[1] < maxY &&
          tile.bounds.max[1] > minY
        )
      })
      .sort((a, b) => tileZoomOf(a) - tileZoomOf(b) || a.id.localeCompare(b.id))
  })

  let failedVisibleTiles = $derived(
    visibleTiles.filter((tile) => tileStates[tile.id] === 'error'),
  )
  let loadingVisibleTiles = $derived(
    visibleTiles.filter((tile) => tileStates[tile.id] !== 'ready' && tileStates[tile.id] !== 'error'),
  )

  let sourceStatus = $derived.by(() => {
    if (!isTileSource) return { state: 'ready' as const, text: primarySource?.label ?? frame.id }
    if (manifestError) return { state: 'error' as const, text: `Map unavailable: ${manifestError}` }
    if (manifestLoading) return { state: 'loading' as const, text: 'Loading tile manifest…' }
    if (failedVisibleTiles.length > 0) {
      return {
        state: 'degraded' as const,
        text: `Degraded map · ${failedVisibleTiles.length} visible tile${failedVisibleTiles.length === 1 ? '' : 's'} failed`,
      }
    }
    if (loadingVisibleTiles.length > 0) {
      return {
        state: 'loading' as const,
        text: `Loading ${loadingVisibleTiles.length} of ${visibleTiles.length} visible tiles…`,
      }
    }
    if (visibleTiles.length === 0) {
      return { state: 'unavailable' as const, text: 'No packaged tiles cover this viewport' }
    }
    return {
      state: 'ready' as const,
      text: `Ready · ${visibleTiles.length} listed tiles visible · x right / ${yAxisUp ? 'y up' : 'y down'}`,
    }
  })

  function markTile(id: string, state: TileLoadState) {
    if (tileStates[id] === state) return
    tileStates = { ...tileStates, [id]: state }
  }

  function tileUrl(tile: RasterTileEntry): string {
    const manifestUrl = resolveAssetUrl(primarySource?.manifestUrl ?? '')
    // Existing packaged manifests use application-root tile paths; a remote
    // manifest resolves absolute and relative references against its own URL.
    const localRoot = tile.url.startsWith('/') && !tile.url.startsWith('//')
      && new URL(manifestUrl).origin === window.location.origin
    const url = new URL(localRoot ? resolveAssetUrl(tile.url) : tile.url, manifestUrl)
    if (tileRetries[tile.id]) url.searchParams.set('retry', String(tileRetries[tile.id]))
    return url.href
  }

  export function closeSourceDetails(): boolean {
    if (!detailsOpen) return false
    detailsOpen = false
    detailsButton?.focus()
    return true
  }

  function copyDigest() {
    if (!manifestDigest || typeof navigator === 'undefined') return
    void navigator.clipboard?.writeText(manifestDigest).then(() => {
      copiedDigest = true
      setTimeout(() => { copiedDigest = false }, 1600)
    })
  }

  function handleWheel(event: WheelEvent) {
    event.preventDefault()
    const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18
    zoomBy(factor, localPoint(event))
  }

  export function focusStage() {
    activeStroke = []
    stageEl?.focus({ preventScroll: true })
  }

  function handleStageKeyDown(event: KeyboardEvent) {
    if (event.target !== stageEl || event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === 'Escape') {
      activeStroke = []
      return
    }
    const offset = (event.shiftKey ? 64 : 16) / camera.pixelsPerUnit
    const dx = event.key === 'ArrowRight' ? offset : event.key === 'ArrowLeft' ? -offset : 0
    const dy = event.key === 'ArrowDown' ? offset : event.key === 'ArrowUp' ? -offset : 0
    if (dx || dy) {
      event.preventDefault()
      camera = { ...camera, centerX: camera.centerX + dx, centerY: camera.centerY + (yAxisUp ? -dy : dy) }
      if (activeStroke.length && drawingPointerId === null) {
        const point: Position2D = [camera.centerX, camera.centerY]
        activeStroke = tool === 'draw-arrow' ? [activeStroke[0], point] : [...activeStroke, point]
      }
      return
    }
    if (event.key !== 'Enter' || event.repeat) return
    const point: Position2D = [camera.centerX, camera.centerY]
    if (tool === 'post' || tool === 'objective') {
      event.preventDefault()
      onPlaceAt(point)
    } else if (tool === 'draw-stroke' || tool === 'draw-arrow') {
      event.preventDefault()
      if (!activeStroke.length) {
        activeStroke = [point]
      } else if (activeStroke.length > 1) {
        onCreateDrawing({ kind: tool === 'draw-arrow' ? 'arrow' : 'stroke' }, { kind: 'line_string', positions: activeStroke })
        activeStroke = []
      }
    }
  }

  function handleStagePointerDown(event: PointerEvent) {
    if (event.button !== 0 && event.button !== 1) return
    const target = event.target as HTMLElement | null
    if (target?.closest('.status-bar, .source-details, .fatal-overlay')) return
    const pt = localPoint(event)
    const world = unprojectScreen(pt)

    if (tool === 'post' || tool === 'objective') {
      if (event.button === 0) onPlaceAt(world)
      return
    }

    if ((tool === 'draw-stroke' || tool === 'draw-arrow') && event.button === 0) {
      drawingPointerId = event.pointerId
      activeStroke = [world]
      stageEl?.setPointerCapture(event.pointerId)
      return
    }

    panDrag = { pointerId: event.pointerId, startX: pt.x, startY: pt.y, origin: { ...camera }, moved: false }
    stageEl?.setPointerCapture(event.pointerId)
  }

  function handleStagePointerMove(event: PointerEvent) {
    const pt = localPoint(event)
    const world = unprojectScreen(pt)
    onCursorMove?.(world)

    if (drawingPointerId === event.pointerId) {
      if (tool === 'draw-arrow') {
        activeStroke = [activeStroke[0], world]
      } else {
        const last = activeStroke.at(-1)
        const minStep = 6 / Math.max(0.01, camera.pixelsPerUnit)
        if (!last || Math.hypot(world[0] - last[0], world[1] - last[1]) > minStep) {
          activeStroke = [...activeStroke, world]
        }
      }
      return
    }

    if (itemDrag && itemDrag.pointerId === event.pointerId) {
      const dx = pt.x - itemDrag.originScreen.x
      const dy = pt.y - itemDrag.originScreen.y
      if (!itemDrag.moved && Math.hypot(dx, dy) > 4) itemDrag.moved = true
      if (itemDrag.moved) {
        dragPreview = { ...dragPreview, [itemDrag.itemId]: world }
      }
      return
    }

    if (panDrag && panDrag.pointerId === event.pointerId) {
      const dx = pt.x - panDrag.startX
      const dy = pt.y - panDrag.startY
      if (!panDrag.moved && Math.hypot(dx, dy) > 3) panDrag.moved = true
      camera = {
        pixelsPerUnit: panDrag.origin.pixelsPerUnit,
        centerX: panDrag.origin.centerX - dx / panDrag.origin.pixelsPerUnit,
        centerY: yAxisUp
          ? panDrag.origin.centerY + dy / panDrag.origin.pixelsPerUnit
          : panDrag.origin.centerY - dy / panDrag.origin.pixelsPerUnit,
      }
    }
  }

  function handleStagePointerUp(event: PointerEvent) {
    if (drawingPointerId === event.pointerId) {
      drawingPointerId = null
      if (activeStroke.length >= 2) {
        onCreateDrawing(
          { kind: tool === 'draw-arrow' ? 'arrow' : 'stroke' },
          { kind: 'line_string', positions: activeStroke },
        )
      }
      activeStroke = []
      return
    }

    if (itemDrag && itemDrag.pointerId === event.pointerId) {
      const finished = itemDrag
      itemDrag = null
      const nextPos = dragPreview[finished.itemId]
      const { [finished.itemId]: _, ...rest } = dragPreview
      dragPreview = rest
      if (finished.moved && nextPos) {
        onMoveAnchor(finished.anchorId, finished.revision, nextPos)
      }
      return
    }

    if (panDrag && panDrag.pointerId === event.pointerId) {
      const wasClick = !panDrag.moved
      panDrag = null
      if (wasClick && tool === 'select') onSelect(null)
    }
  }

  function selectItem(item: SpatialItem) {
    const ref = item.spatialRef
    onSelect({
      viewId,
      renderItemId: item.id,
      entityId: item.entityId,
      anchorId: ref.kind === 'anchor' ? ref.anchorId : undefined,
      featureId: ref.kind === 'feature' ? ref.featureId : undefined,
      occurrenceId: ref.kind === 'occurrence' ? ref.occurrenceId : undefined,
    })
  }

  function handleMarkerPointerDown(event: PointerEvent, item: SpatialItem) {
    event.stopPropagation()
    selectItem(item)
    if (
      tool === 'select' &&
      canMoveAnchor &&
      item.movable &&
      item.spatialRef.kind === 'anchor' &&
      item.spatialRef.geometry.kind === 'point'
    ) {
      itemDrag = {
        pointerId: event.pointerId,
        itemId: item.id,
        anchorId: item.spatialRef.anchorId,
        revision: item.spatialRef.revision,
        originScreen: localPoint(event),
        moved: false,
      }
      stageEl?.setPointerCapture(event.pointerId)
    }
  }

  function screenPath(positions: readonly (readonly number[])[]): string {
    return positions
      .map((p, idx) => {
        const s = projectWorld([p[0], p[1]])
        return `${idx === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`
      })
      .join(' ')
  }

  let pointItems = $derived(items.filter((item) => item.spatialRef.geometry.kind === 'point'))
  let drawingItems = $derived(items.filter((item) => item.spatialRef.geometry.kind === 'line_string'))

  let clusteredMarkers = $derived.by(() => {
    const projected: ProjectedPoint[] = []
    for (const item of pointItems) {
      if (item.spatialRef.geometry.kind !== 'point') continue
      const pos: Position2D = dragPreview[item.id] ?? [
        item.spatialRef.geometry.position[0],
        item.spatialRef.geometry.position[1],
      ]
      projected.push({
        item,
        world: pos,
        screen: projectWorld(pos),
        selected: item.entityId === selectedEntityId || item.id === selectedItemId,
        dragging: itemDrag?.itemId === item.id,
      })
    }
    return clusterProjectedPoints(projected, {
      viewportWidth: stageSize.width,
      viewportHeight: stageSize.height,
      radiusPx: 38,
      minItemsToCluster: 18,
    })
  })

  function expandCluster(cluster: Extract<PointCluster, { kind: 'cluster' }>) {
    const { min, max } = cluster.worldBounds
    const spanX = Math.max(1, max[0] - min[0])
    const spanY = Math.max(1, max[1] - min[1])
    const centerX = (min[0] + max[0]) / 2
    const centerY = (min[1] + max[1]) / 2
    const availW = Math.max(1, stageSize.width - 140)
    const availH = Math.max(1, stageSize.height - 140)
    const fitScale = Math.min(availW / spanX, availH / spanY)
    const maxScale = isTileSource ? 3.5 : 16
    const nextScale = Math.min(maxScale, Math.max(camera.pixelsPerUnit * 2.4, Math.min(fitScale, maxScale)))
    camera = { centerX, centerY, pixelsPerUnit: nextScale }
  }
</script>

<div class="map-shell">
  <span id={keyboardHelpId} hidden>Use the arrow keys to pan. Enter places the active post or objective at the center. For drawing, press Enter to start, move with arrow keys, then press Enter to finish. Escape cancels.</span>
  <!-- The spatial application handles pan, placement and drawing from its focus target. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={stageEl}
    class="map-stage"
    data-tool={tool}
    data-source-state={sourceStatus.state}
    role="application"
    tabindex="0"
    aria-label={label}
    aria-describedby={keyboardHelpId}
    onkeydown={handleStageKeyDown}
    onwheel={handleWheel}
    onpointerdown={handleStagePointerDown}
    onpointermove={handleStagePointerMove}
    onpointerup={handleStagePointerUp}
    onpointerleave={() => onCursorMove?.(undefined)}
  >
    <!-- Coarser raster levels remain underneath detail tiles while those load. -->
    {#if isTileSource}
      <div class="tiles-layer" aria-hidden="true">
        {#each visibleTiles as tile (tile.id)}
          {@const topLeft = projectWorld([tile.bounds.min[0], yAxisUp ? tile.bounds.max[1] : tile.bounds.min[1]])}
          {@const tileW = (tile.bounds.max[0] - tile.bounds.min[0]) * camera.pixelsPerUnit}
          {@const tileH = (tile.bounds.max[1] - tile.bounds.min[1]) * camera.pixelsPerUnit}
          {@const z = tileZoomOf(tile)}
          {@const failed = tileStates[tile.id] === 'error'}
          {#if !failed}
            <img
              class="tile"
              src={tileUrl(tile)}
              alt=""
              draggable="false"
              data-tile-id={tile.id}
              data-tile-file={tile.url.split('/').at(-1)}
              data-tile-zoom={z}
              style:left={`${topLeft.x}px`}
              style:top={`${topLeft.y}px`}
              style:width={`${tileW}px`}
              style:height={`${tileH}px`}
              style:z-index={z}
              onload={() => markTile(tile.id, 'ready')}
              onerror={() => markTile(tile.id, 'error')}
            />
          {:else}
            <div
              class="tile-error-slot"
              data-tile-error={tile.id}
              style:left={`${topLeft.x}px`}
              style:top={`${topLeft.y}px`}
              style:width={`${tileW}px`}
              style:height={`${tileH}px`}
              style:z-index={z}
            >
              <span>Missing {tile.id}</span>
            </div>
          {/if}
        {/each}
      </div>
    {/if}

    <!-- Non-tile vector grid backgrounds (Dot-Grid Canvas & Campaign Tavern) + drawings overlay -->
    <svg class="overlay-svg" width={stageSize.width} height={stageSize.height}>
      <defs>
        <marker id="tint-canvas-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--tint-accent)" />
        </marker>
      </defs>

      {#if !isTileSource && primarySource?.kind === 'dot-grid' && frame.bounds}
        {@const tl = projectWorld([frame.bounds.min[0], frame.bounds.min[1]])}
        {@const w = (frame.bounds.max[0] - frame.bounds.min[0]) * camera.pixelsPerUnit}
        {@const h = (frame.bounds.max[1] - frame.bounds.min[1]) * camera.pixelsPerUnit}
        {@const step = (primarySource.grid?.spacing ?? 40) * camera.pixelsPerUnit}
        <defs>
          <pattern id="tint-dot-grid-live" width={Math.max(8, step)} height={Math.max(8, step)} patternUnits="userSpaceOnUse" x={tl.x} y={tl.y}>
            <circle cx="2" cy="2" r="1.4" fill="var(--tint-border-strong)" />
          </pattern>
        </defs>
        <rect x={tl.x} y={tl.y} width={w} height={h} fill="url(#tint-dot-grid-live)" stroke="var(--tint-border)" stroke-width="1" />
      {:else if !isTileSource && primarySource?.kind === 'square-grid' && frame.bounds}
        {@const tl = projectWorld([frame.bounds.min[0], frame.bounds.min[1]])}
        {@const w = (frame.bounds.max[0] - frame.bounds.min[0]) * camera.pixelsPerUnit}
        {@const h = (frame.bounds.max[1] - frame.bounds.min[1]) * camera.pixelsPerUnit}
        {@const step = (primarySource.grid?.spacing ?? 5) * camera.pixelsPerUnit}
        <defs>
          <pattern id="tint-sq-grid-live" width={Math.max(8, step)} height={Math.max(8, step)} patternUnits="userSpaceOnUse" x={tl.x} y={tl.y}>
            <path d={`M ${Math.max(8, step)} 0 L 0 0 0 ${Math.max(8, step)}`} fill="none" stroke="var(--tint-border)" stroke-width="1" />
          </pattern>
        </defs>
        <rect x={tl.x} y={tl.y} width={w} height={h} fill="url(#tint-sq-grid-live)" stroke="var(--tint-border-strong)" stroke-width="1.5" />
        {@const wallTl = projectWorld([8, 8])}
        {@const wallBr = projectWorld([112, 72])}
        {@const divTop = projectWorld([60, 8])}
        {@const divBot = projectWorld([60, 54])}
        <rect x={wallTl.x} y={wallTl.y} width={wallBr.x - wallTl.x} height={wallBr.y - wallTl.y} fill="none" stroke="var(--tint-ink)" stroke-width="2" />
        <line x1={divTop.x} y1={divTop.y} x2={divBot.x} y2={divBot.y} stroke="var(--tint-ink)" stroke-width="1.5" />
      {/if}

      <!-- Persisted drawing elements -->
      {#each drawingItems as item (item.id)}
        {#if item.spatialRef.geometry.kind === 'line_string'}
          {@const selected = item.entityId === selectedEntityId}
          {@const isArrow = item.spatialRef.kind === 'drawing' && item.spatialRef.style.kind === 'arrow'}
          <path
            d={screenPath(item.spatialRef.geometry.positions)}
            fill="none"
            stroke={selected ? 'var(--tint-focus)' : 'var(--tint-accent)'}
            stroke-width={selected ? 3.5 : 2.4}
            stroke-linecap="round"
            stroke-linejoin="round"
            marker-end={isArrow ? 'url(#tint-canvas-arrow)' : undefined}
            class="drawing-path"
            role="button"
            tabindex="0"
            aria-label={item.label}
            onclick={(e) => { e.stopPropagation(); selectItem(item) }}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                selectItem(item)
              }
            }}
          />
        {/if}
      {/each}

      <!-- Live local drawing preview -->
      {#if activeStroke.length >= 2}
        <path
          d={screenPath(activeStroke)}
          fill="none"
          stroke="var(--tint-accent)"
          stroke-width="2.5"
          stroke-dasharray="5 4"
          stroke-linecap="round"
          marker-end={tool === 'draw-arrow' ? 'url(#tint-canvas-arrow)' : undefined}
        />
      {/if}
    </svg>

    <!-- Compact markers & zoom-aware clusters centered on their projected geographic point -->
    <div class="markers-layer">
      {#each clusteredMarkers as entry (entry.id)}
        {#if entry.kind === 'single'}
          {@const item = entry.item}
          {@const uncertain = Boolean(item.badge?.includes('unconfirmed') || item.badge?.includes('unknown'))}
          <button
            type="button"
            class="pin"
            data-symbol={item.symbol}
            data-record-id={item.recordId ?? undefined}
            data-entity-id={item.entityId}
            data-anchor-id={item.spatialRef.kind === 'anchor' ? item.spatialRef.anchorId : undefined}
            data-selected={entry.selected || undefined}
            data-uncertain={uncertain || undefined}
            style:left={`${entry.screen.x}px`}
            style:top={`${entry.screen.y}px`}
            style:--pin-color={item.color}
            aria-label={`${item.recordId ? `${item.recordId}: ` : ''}${item.label}`}
            aria-pressed={entry.selected}
            onpointerdown={(event) => handleMarkerPointerDown(event, item)}
            onclick={(event) => { if (event.detail === 0) selectItem(item) }}
          >
            {#if item.recordId}
              <span class="pin-code">{item.recordId}</span>
            {:else}
              <span class="pin-glyph" aria-hidden="true"></span>
            {/if}
            <span class="pin-tooltip">{item.shortLabel ?? item.label}</span>
          </button>
        {:else}
          <button
            type="button"
            class="cluster-pin"
            data-cluster=""
            data-cluster-count={entry.count}
            data-size={entry.count >= 30 ? 'lg' : entry.count >= 10 ? 'md' : 'sm'}
            style:left={`${entry.screen.x}px`}
            style:top={`${entry.screen.y}px`}
            style:--cluster-color={entry.dominantColor}
            aria-label={`${entry.summary}. Click to zoom in.`}
            onpointerdown={(event) => { event.stopPropagation() }}
            onclick={() => expandCluster(entry)}
          >
            <span class="cluster-count">{entry.count}</span>
            <span class="pin-tooltip">{entry.summary} · click to zoom</span>
          </button>
        {/if}
      {/each}
      {#if pendingPosition}
        {@const draftScreen = projectWorld(pendingPosition)}
        <span
          class="draft-pin"
          style:left={`${draftScreen.x}px`}
          style:top={`${draftScreen.y}px`}
          aria-hidden="true"
        ></span>
      {/if}
    </div>

    <PresenceOverlay participants={presence} projectPoint={projectWorld} />

    {#if manifestError}
      <div class="fatal-overlay" role="alert">
        <strong>Map tiles unavailable</strong>
        <p>{manifestError}</p>
        <button type="button" onclick={retryLoad}>Retry</button>
      </div>
    {/if}

    <!-- Compact status & attribution pill (tile sources or error/degraded state) -->
    {#if isTileSource || sourceStatus.state !== 'ready'}
      <div class="status-bar" data-state={sourceStatus.state}>
        <span class="status-text" role="status">{sourceStatus.text}</span>
        <div class="status-actions">
          {#if sourceStatus.state === 'error' || sourceStatus.state === 'degraded'}
            <button type="button" class="retry-btn" onclick={retryLoad}>Retry</button>
          {/if}
          {#if isTileSource}
            <button type="button" class="meta-btn" bind:this={detailsButton} aria-expanded={detailsOpen} onclick={() => (detailsOpen = !detailsOpen)}>
              Source details
            </button>
            {#if primarySource?.attributionUrl}
              <a class="attrib" href={primarySource.attributionUrl} target="_blank" rel="noopener noreferrer">
                {primarySource.label}
              </a>
            {/if}
          {/if}
        </div>
      </div>
    {/if}

    {#if detailsOpen && isTileSource}
      <div class="source-details" role="region" aria-label="Map source details">
        <dl>
          <div><dt>Source ID</dt><dd><code>{manifest?.id ?? primarySource?.id}</code></dd></div>
          <div><dt>Frame</dt><dd><code>{frame.id}@{frame.revision}</code></dd></div>
          <div><dt>Revision</dt><dd><code>{manifest?.descriptor.source_revision ?? primarySource?.sourceRevision}</code></dd></div>
          <div>
            <dt>Manifest SHA-256</dt>
            <dd class="digest-row">
              <code data-manifest-digest={manifestDigest}>{manifestDigest || 'unavailable'}</code>
              {#if manifestDigest}
                <button type="button" class="copy-btn" onclick={copyDigest}>{copiedDigest ? 'Copied' : 'Copy'}</button>
              {/if}
            </dd>
          </div>
          <div><dt>Attribution</dt><dd>{manifest?.attribution.text ?? primarySource?.attribution}</dd></div>
        </dl>
        {#if failedVisibleTiles.length > 0}
          <div class="failures" role="alert">
            <strong>Failed visible tiles ({failedVisibleTiles.length})</strong>
            <ul>
              {#each failedVisibleTiles as tile (tile.id)}
                <li><code>{tile.id}</code> — <code>{tile.url}</code></li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .map-shell {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 22rem;
  }
  .map-stage {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 22rem;
    overflow: hidden;
    background: var(--tint-surface);
    user-select: none;
    touch-action: none;
    cursor: grab;
  }
  .map-stage:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: calc(-1 * var(--tint-focus-width));
  }
  .map-stage:focus-visible::after {
    content: '+';
    position: absolute;
    z-index: 10;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    color: var(--tint-ink);
    background: var(--tint-panel);
    border-radius: 50%;
    line-height: 1;
    pointer-events: none;
  }
  .map-stage[data-tool='post'],
  .map-stage[data-tool='objective'],
  .map-stage[data-tool='draw-stroke'],
  .map-stage[data-tool='draw-arrow'] {
    cursor: crosshair;
  }
  .tiles-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .tile {
    position: absolute;
    display: block;
    image-rendering: auto;
    pointer-events: none;
  }
  .tile-error-slot {
    position: absolute;
    display: grid;
    place-items: center;
    border: 1px dashed var(--tint-danger);
    background: color-mix(in srgb, var(--tint-danger-soft) 75%, transparent);
    color: var(--tint-danger-ink);
    font-family: var(--font-mono);
    font-size: 0.65rem;
    pointer-events: none;
  }
  .overlay-svg {
    position: absolute;
    inset: 0;
    z-index: 6;
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .drawing-path {
    pointer-events: stroke;
    cursor: pointer;
  }
  .markers-layer {
    position: absolute;
    inset: 0;
    z-index: 8;
    pointer-events: none;
  }
  .pin {
    position: absolute;
    transform: translate(-50%, -50%);
    pointer-events: auto;
    display: grid;
    place-items: center;
    min-width: 1.5rem;
    height: 1.5rem;
    padding: 0 0.3rem;
    border: 2px solid var(--tint-panel);
    border-radius: var(--tint-radius-full);
    background: var(--tint-ink);
    color: var(--tint-panel);
    font-family: var(--font-mono);
    font-size: 0.65rem;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    box-shadow: 0 2px 6px var(--tint-shadow-color);
  }
  .pin[data-symbol='place'] {
    border-color: var(--pin-color, var(--tint-info));
    background: var(--tint-panel);
    color: var(--tint-ink);
  }
  .pin[data-symbol='place'][data-uncertain] {
    background: var(--tint-warning-soft);
    color: var(--tint-warning-ink);
    border-style: dashed;
    border-color: var(--tint-warning);
  }
  .pin[data-symbol='post'] {
    min-width: 1rem;
    height: 1rem;
    padding: 0;
    background: var(--tint-accent);
  }
  .pin[data-symbol='objective'] {
    min-width: 1.05rem;
    height: 1.05rem;
    padding: 0;
    border-radius: 3px;
    background: var(--tint-success);
  }
  .pin[data-symbol='secret'] {
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0;
    border-style: dashed;
    background: var(--tint-danger);
  }
  .pin[data-selected] {
    z-index: 12;
    box-shadow: 0 0 0 3px var(--tint-focus), 0 4px 12px var(--tint-shadow-color);
  }
  .pin:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: 2px;
  }
  .pin-glyph {
    width: 0.35rem;
    height: 0.35rem;
    border-radius: 50%;
    background: var(--tint-on-accent);
  }
  .pin-tooltip {
    position: absolute;
    left: calc(100% + 0.4rem);
    top: 50%;
    transform: translateY(-50%);
    padding: 0.2rem 0.45rem;
    border: 1px solid var(--tint-border-strong);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-panel);
    color: var(--tint-ink);
    font-family: var(--font-sans);
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 3px 10px var(--tint-shadow-color);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--tint-motion-fast) var(--tint-ease);
  }
  .pin:hover .pin-tooltip,
  .pin:focus-visible .pin-tooltip,
  .pin[data-selected] .pin-tooltip {
    opacity: 1;
  }
  .fatal-overlay {
    position: absolute;
    inset: 0;
    z-index: 15;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 0.5rem;
    padding: 1.5rem;
    background: color-mix(in srgb, var(--tint-surface) 92%, transparent);
    color: var(--tint-danger-ink);
    text-align: center;
  }
  .fatal-overlay p {
    margin: 0;
    font-size: 0.82rem;
    color: var(--tint-muted);
  }
  .fatal-overlay button,
  .retry-btn {
    padding: 0.3rem 0.7rem;
    border: 1px solid var(--tint-danger);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-danger-soft);
    color: var(--tint-danger-ink);
    font: inherit;
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }
  .status-bar {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    z-index: 16;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem 0.65rem;
    max-width: calc(100% - 10rem);
    padding: 0.32rem 0.65rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) 90%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 6px 18px var(--tint-shadow-color);
    color: var(--tint-muted);
    font-size: 0.7rem;
  }
  .status-bar[data-state='degraded'],
  .status-bar[data-state='error'] {
    border-color: var(--tint-danger);
    color: var(--tint-danger-ink);
  }
  .status-actions {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }
  .meta-btn,
  .copy-btn {
    padding: 0.15rem 0.45rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
    color: var(--tint-ink);
    font: inherit;
    font-size: 0.68rem;
    cursor: pointer;
  }
  .attrib {
    color: var(--tint-accent);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .source-details {
    position: absolute;
    top: 3.2rem;
    right: 0.75rem;
    width: min(30rem, calc(100% - 1.5rem));
    z-index: 19;
    max-height: 16rem;
    overflow-y: auto;
    padding: 0.75rem 0.85rem;
    border: 1px solid var(--tint-border-strong);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) 96%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    color: var(--tint-ink);
    font-size: 0.72rem;
    box-shadow: 0 12px 28px var(--tint-shadow-color);
  }
  .source-details dl {
    margin: 0;
    display: grid;
    gap: 0.35rem;
  }
  .source-details dl > div {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: 0.5rem;
    align-items: baseline;
  }
  .source-details dt {
    color: var(--tint-muted);
    font-weight: 600;
  }
  .source-details dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .digest-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .failures {
    margin-top: 0.65rem;
    padding-top: 0.55rem;
    border-top: 1px solid var(--tint-border);
    color: var(--tint-danger-ink);
  }
  .failures ul {
    margin: 0.3rem 0 0;
    padding-left: 1.1rem;
  }
  .draft-pin {
    position: absolute;
    width: 1.15rem;
    height: 1.15rem;
    border-radius: 999px;
    border: 2px solid var(--tint-accent);
    background: var(--tint-accent-soft);
    transform: translate(-50%, -50%);
    pointer-events: none;
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--tint-accent) 24%, transparent);
    z-index: 12;
  }
  .cluster-pin {
    position: absolute;
    transform: translate(-50%, -50%);
    pointer-events: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: 2px solid color-mix(in srgb, var(--tint-panel) 92%, transparent);
    border-radius: 999px;
    background: var(--cluster-color, color-mix(in srgb, var(--tint-chrome, #1e293b) 88%, transparent));
    color: #fff;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    box-shadow: 0 3px 10px var(--tint-shadow-color), 0 0 0 3px color-mix(in srgb, var(--cluster-color, var(--tint-accent)) 28%, transparent);
    transition: transform var(--tint-motion-fast) var(--tint-ease), box-shadow var(--tint-motion-fast) var(--tint-ease);
    z-index: 9;
  }
  .cluster-pin[data-size='md'] {
    width: 2.05rem;
    height: 2.05rem;
    font-size: 0.74rem;
  }
  .cluster-pin[data-size='lg'] {
    width: 2.35rem;
    height: 2.35rem;
    font-size: 0.78rem;
  }
  .cluster-pin:hover,
  .cluster-pin:focus-visible {
    transform: translate(-50%, -50%) scale(1.1);
    z-index: 13;
    outline: none;
    box-shadow: 0 5px 16px var(--tint-shadow-color), 0 0 0 4px color-mix(in srgb, var(--tint-accent) 45%, transparent);
  }
  .cluster-pin:hover .pin-tooltip,
  .cluster-pin:focus-visible .pin-tooltip {
    opacity: 1;
    transform: translate(-50%, -100%);
  }
</style>
