<script lang="ts">
  import {
    fitBounds, movePan, resizeViewport, screenToWorld as toWorld, startPan, wheelZoomFactor, worldToScreen as toScreen, zoomAt,
    type Camera, type PanDrag,
  } from '../../../core/camera'
  import {
    type CanvasTool,
    type GraphLink,
    type Position2D,
    type PresenceParticipant,
    type RenderItem,
    type SelectionRef,
  } from '../../../core/presentation'
  import PresenceOverlay from './PresenceOverlay.svelte'

  type GraphNodeItem = Extract<RenderItem, { kind: 'graph-node' }>

  type Props = {
    viewId: string
    items: readonly GraphNodeItem[]
    links: readonly GraphLink[]
    selectedEntityId?: string
    tool: CanvasTool
    canMoveLayout: boolean
    presence?: readonly PresenceParticipant[]
    camera: Camera
    onCameraChange: (next: Camera) => void
    onSelect: (ref: SelectionRef | null) => void
    onMoveLayout: (placementId: string, expectedRevision: string, position: Position2D) => void
  }

  let {
    viewId,
    items,
    links,
    selectedEntityId,
    tool,
    canMoveLayout,
    presence = [],
    camera,
    onCameraChange,
    onSelect,
    onMoveLayout,
  }: Props = $props()

  let stageEl: HTMLDivElement | null = null
  let stageSize = $state({ width: 800, height: 480 })
  let dragPreview = $state<Record<string, Position2D>>({})
  const ZOOM_LIMITS = { min: 0.3, max: 3 }
  let panDrag: PanDrag | null = null
  const screenToWorld = (point: { x: number; y: number }): Position2D => {
    const world = toWorld(point, camera)
    return [world.x, world.y]
  }
  let nodeDrag: {
    pointerId: number
    itemId: string
    placementId: string
    revision: string
    startWorld: Position2D
    originPos: Position2D
    moved: boolean
  } | null = null

  function localPoint(event: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = stageEl?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function posOf(item: GraphNodeItem): Position2D {
    return dragPreview[item.id] ?? item.placement.position
  }

  let itemById = $derived(new Map(items.map((item) => [item.id, item])))

  export function fitView() {
    if (items.length === 0) {
      onCameraChange({ x: 32, y: 32, zoom: 1 })
      return
    }
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    for (const item of items) {
      const [x, y] = item.placement.position
      const w = item.placement.size?.width ?? 220
      const h = item.placement.size?.height ?? 84
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x + w > maxX) maxX = x + w
      if (y + h > maxY) maxY = y + h
    }
    onCameraChange(fitBounds({ minX, minY, maxX, maxY }, stageSize, { padding: 48, limits: ZOOM_LIMITS }))
  }

  export function zoomBy(factor: number) {
    const center = { x: stageSize.width / 2, y: stageSize.height / 2 }
    onCameraChange(zoomAt(camera, center, factor, ZOOM_LIMITS))
  }

  $effect(() => {
    if (!stageEl || typeof ResizeObserver === 'undefined') return
    let measured = false
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) {
        const previous = stageSize
        stageSize = { width: rect.width, height: rect.height }
        // A fit before the first measurement used a guessed size; fit again
        // once the size is known, then keep the same place centered.
        if (!measured) fitView()
        else onCameraChange(resizeViewport(camera, previous, stageSize))
        measured = true
      }
    })
    ro.observe(stageEl)
    return () => ro.disconnect()
  })

  function handleWheel(event: WheelEvent) {
    event.preventDefault()
    onCameraChange(zoomAt(camera, localPoint(event), wheelZoomFactor(event), ZOOM_LIMITS))
  }

  function handleStagePointerDown(event: PointerEvent) {
    if (event.button !== 0 && event.button !== 1) return
    const pt = localPoint(event)
    panDrag = startPan(event.pointerId, pt, camera)
    stageEl?.setPointerCapture(event.pointerId)
  }

  function selectNode(item: GraphNodeItem) {
    onSelect({
      viewId,
      renderItemId: item.id,
      entityId: item.entityId,
      placementId: item.placement.placementId,
    })
  }

  function handleNodePointerDown(event: PointerEvent, item: GraphNodeItem) {
    event.stopPropagation()
    selectNode(item)
    if (tool === 'select' && canMoveLayout) {
      const world = screenToWorld(localPoint(event))
      nodeDrag = {
        pointerId: event.pointerId,
        itemId: item.id,
        placementId: item.placement.placementId,
        revision: item.placement.revision,
        startWorld: world,
        originPos: [item.placement.position[0], item.placement.position[1]],
        moved: false,
      }
      stageEl?.setPointerCapture(event.pointerId)
    }
  }

  function handlePointerMove(event: PointerEvent) {
    const pt = localPoint(event)
    if (nodeDrag && nodeDrag.pointerId === event.pointerId) {
      const world = screenToWorld(pt)
      const dx = world[0] - nodeDrag.startWorld[0]
      const dy = world[1] - nodeDrag.startWorld[1]
      if (!nodeDrag.moved && Math.hypot(dx, dy) > 3) nodeDrag.moved = true
      if (nodeDrag.moved) {
        dragPreview = {
          ...dragPreview,
          [nodeDrag.itemId]: [nodeDrag.originPos[0] + dx, nodeDrag.originPos[1] + dy],
        }
      }
      return
    }
    if (panDrag && panDrag.pointerId === event.pointerId) {
      const next = movePan(panDrag, pt)
      panDrag = next.drag
      onCameraChange(next.camera)
    }
  }

  function handlePointerUp(event: PointerEvent) {
    if (nodeDrag && nodeDrag.pointerId === event.pointerId) {
      const finished = nodeDrag
      nodeDrag = null
      const next = dragPreview[finished.itemId]
      const { [finished.itemId]: _, ...rest } = dragPreview
      dragPreview = rest
      if (finished.moved && next) {
        onMoveLayout(finished.placementId, finished.revision, [Math.round(next[0]), Math.round(next[1])])
      }
      return
    }
    if (panDrag && panDrag.pointerId === event.pointerId) {
      const wasClick = !panDrag.moved
      panDrag = null
      if (wasClick) onSelect(null)
    }
  }
</script>

<div
  bind:this={stageEl}
  class="graph-stage"
  role="application"
  aria-label="Social and knowledge graph canvas"
  onwheel={handleWheel}
  onpointerdown={handleStagePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
>
  <svg class="edges-svg" width={stageSize.width} height={stageSize.height}>
    <defs>
      <marker id="tint-graph-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--tint-border-strong)" />
      </marker>
    </defs>
    <g transform={`translate(${camera.x}, ${camera.y}) scale(${camera.zoom})`}>
      {#each links as link (link.id)}
        {@const from = itemById.get(link.fromRenderItemId)}
        {@const to = itemById.get(link.toRenderItemId)}
        {#if from && to}
          {@const p1 = posOf(from)}
          {@const p2 = posOf(to)}
          {@const x1 = p1[0] + (from.placement.size?.width ?? 220)}
          {@const y1 = p1[1] + (from.placement.size?.height ?? 84) / 2}
          {@const x2 = p2[0]}
          {@const y2 = p2[1] + (to.placement.size?.height ?? 84) / 2}
          {@const mx = (x1 + x2) / 2}
          {@const my = (y1 + y2) / 2}
          <path
            d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
            fill="none"
            stroke="var(--tint-border-strong)"
            stroke-width="1.6"
            marker-end="url(#tint-graph-arrow)"
          />
          <text x={mx} y={my - 5} text-anchor="middle" font-size="10" fill="var(--tint-muted)">{link.label}</text>
        {/if}
      {/each}
    </g>
  </svg>

  <div class="nodes-layer" style:transform={`translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`}>
    {#each items as item (item.id)}
      {@const pos = posOf(item)}
      {@const selected = item.entityId === selectedEntityId}
      <button
        type="button"
        class="graph-node"
        data-kind={item.entityKind}
        data-selected={selected || undefined}
        style:left={`${pos[0]}px`}
        style:top={`${pos[1]}px`}
        style:width={`${item.placement.size?.width ?? 220}px`}
        aria-pressed={selected}
        onpointerdown={(event) => handleNodePointerDown(event, item)}
        onclick={(event) => { if (event.detail === 0) selectNode(item) }}
      >
        <div class="node-head">
          <span class="node-kind">{item.entityKind.replace('_', ' ')}</span>
          {#if item.unlocated}<span class="unlocated">unlocated</span>{/if}
        </div>
        <strong class="node-title">{item.label}</strong>
        {#if item.subtitle}<span class="node-sub">{item.subtitle}</span>{/if}
      </button>
    {/each}
  </div>

  <PresenceOverlay participants={presence} projectPoint={(world) => toScreen({ x: world[0], y: world[1] }, camera)} />
</div>

<style>
  .graph-stage {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 22rem;
    overflow: hidden;
    background:
      radial-gradient(circle, var(--tint-border) 1px, transparent 1px) 0 0 / 24px 24px,
      var(--tint-surface);
    user-select: none;
    touch-action: none;
    cursor: grab;
  }
  .edges-svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .nodes-layer {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
    pointer-events: none;
  }
  .graph-node {
    position: absolute;
    pointer-events: auto;
    display: grid;
    gap: 0.2rem;
    padding: 0.6rem 0.75rem;
    border: 1.5px solid var(--tint-border-strong);
    border-radius: var(--tint-radius-md);
    background: var(--tint-panel);
    color: var(--tint-ink);
    text-align: left;
    font: inherit;
    cursor: pointer;
    box-shadow: 0 3px 10px var(--tint-shadow-color);
  }
  .graph-node[data-kind='post'] {
    border-left: 4px solid var(--tint-accent);
  }
  .graph-node[data-kind='objective'] {
    border-left: 4px solid var(--tint-success);
  }
  .graph-node[data-kind='place'] {
    border-left: 4px solid var(--tint-info);
  }
  .graph-node[data-kind='source_snapshot'] {
    border-left: 4px solid var(--tint-warning);
  }
  .graph-node[data-selected] {
    z-index: var(--tint-layer-sticky);
    box-shadow: 0 0 0 2.5px var(--tint-focus), 0 6px 16px var(--tint-shadow-color);
  }
  .graph-node:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: 2px;
  }
  .node-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .node-kind {
    color: var(--tint-muted);
    font-size: 0.65rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .unlocated {
    padding: 0.05rem 0.35rem;
    border-radius: var(--tint-radius-full);
    background: var(--tint-warning-soft);
    color: var(--tint-warning-ink);
    font-size: 0.62rem;
    font-weight: 600;
  }
  .node-title {
    font-size: 0.84rem;
    line-height: 1.25;
  }
  .node-sub {
    color: var(--tint-muted);
    font-size: 0.72rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
