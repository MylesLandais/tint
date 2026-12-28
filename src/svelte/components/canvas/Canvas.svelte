<script lang="ts">
  import { tick } from 'svelte'
  import type {
    AttachmentSummary,
    CanvasSelection,
    CanvasTool,
    CommandReceipt,
    EntityDetail,
    Geometry,
    ObjectiveProgress,
    Position2D,
    PresenceParticipant,
    PresentationCommand,
    ProgressState,
    RenderItem,
    SelectionRef,
    ViewSnapshot,
  } from '../../../core/presentation'
  import type { DataFilterField, DataFilterModel } from '../../../core/table/filterTypes'
  import { AttachmentPicker, type AttachmentPreset } from '../attachments'
  import AccessibleItemList from './AccessibleItemList.svelte'
  import InspectorHost from './InspectorHost.svelte'
  import MapRenderer from './MapRenderer.svelte'
  import SocialGraphRenderer from './SocialGraphRenderer.svelte'
  import SurfaceToolbar from './SurfaceToolbar.svelte'
  import CanvasEditor from '../canvas-editor/CanvasEditor.svelte'
  import type { Camera } from '../../../core/camera'
  import { canvasTools } from './tools'

  type Props = {
    snapshot: ViewSnapshot
    selection?: CanvasSelection
    selectedEntity?: EntityDetail | null
    tool?: CanvasTool
    presence?: readonly PresenceParticipant[]
    showToolbar?: boolean
    showInspector?: boolean
    attachmentPresets?: readonly AttachmentPreset[]
    progressOwners?: readonly ObjectiveProgress['ownerRef'][]
    filterFields?: readonly DataFilterField[]
    filterModel?: DataFilterModel
    onFilterModelChange?: (model: DataFilterModel) => void
    height?: number | string
    class?: string
    onSelectionChange?: (selection: CanvasSelection) => void
    onToolChange?: (tool: CanvasTool) => void
    onCommand?: (command: PresentationCommand) => void | CommandReceipt | Promise<void | CommandReceipt>
    onCursorMove?: (world: Position2D | undefined) => void
  }

  let {
    snapshot,
    selection,
    selectedEntity = null,
    tool: controlledTool,
    presence = [],
    showToolbar = true,
    showInspector = true,
    attachmentPresets = [],
    progressOwners = [],
    filterFields = [],
    filterModel = { items: [] },
    onFilterModelChange,
    height = 540,
    class: className,
    onSelectionChange,
    onToolChange,
    onCommand,
    onCursorMove,
  }: Props = $props()

  let localTool = $state<CanvasTool>('select')
  let activeTool = $derived(controlledTool ?? localTool)
  let listOpen = $state(false)
  let layerOverrides = $state<Record<string, boolean>>({})
  let graphCamera = $state<Camera>({ x: 0, y: 0, zoom: 1 })
  let lastViewId = ''
  let opCounter = 0

  let canvasElement = $state<HTMLDivElement>()
  let toolbar = $state<SurfaceToolbar>()
  let selectionTrigger: HTMLElement | null = null
  let titleInput = $state<HTMLInputElement>()
  let mapRenderer: MapRenderer | undefined = $state()
  let graphRenderer: SocialGraphRenderer | undefined = $state()

  // Inline quick composer when user clicks map in 'post' or 'objective' tool mode
  let pendingPlace = $state<{ position: Position2D; kind: 'post' | 'objective' } | null>(null)
  let publishing = $state(false)
  let publishError = $state<string | null>(null)
  let draftTitle = $state('')
  let draftBody = $state('')
  let draftAttachments = $state<AttachmentSummary[]>([])
  let draftOwnerIndex = $state(0)
  let primarySelection = $derived(selection?.primary?.viewId === snapshot.view.id ? selection.primary : undefined)

  function clearComposer() {
    publishError = null
    pendingPlace = null
    draftTitle = ''
    draftBody = ''
    draftAttachments = []
    draftOwnerIndex = 0
  }

  let toolHint = $derived.by(() => {
    if (pendingPlace) return null
    if (activeTool === 'post') return 'Click to place a post, or use arrows and Enter · Esc to cancel'
    if (activeTool === 'objective') return 'Click to place an objective, or use arrows and Enter · Esc to cancel'
    if (activeTool === 'draw-stroke') return 'Drag to draw, or press Enter, move with arrows, then Enter'
    if (activeTool === 'draw-arrow') return 'Drag an arrow, or press Enter, move with arrows, then Enter'
    return null
  })

  function nextOpId(prefix: string): string {
    opCounter += 1
    return `${prefix}.${Date.now()}.${opCounter}`
  }

  let tools = $derived(canvasTools(snapshot.view.kind, snapshot.capabilities))

  let visibleLayerIds = $derived(
    new Set(snapshot.layers.filter((layer) => layerOverrides[layer.id] ?? layer.defaultVisible).map((layer) => layer.id)),
  )

  let visibleItems = $derived(snapshot.items.filter((item) => visibleLayerIds.has(item.layerId)))
  let spatialItems = $derived(visibleItems.filter((item): item is Extract<RenderItem, { kind: 'spatial' }> => item.kind === 'spatial'))
  let graphItems = $derived(visibleItems.filter((item): item is Extract<RenderItem, { kind: 'graph-node' }> => item.kind === 'graph-node'))
  let viewPresence = $derived(presence.filter((p) => p.viewId === snapshot.view.id))

  $effect(() => {
    if (snapshot.view.id !== lastViewId) {
      lastViewId = snapshot.view.id
      layerOverrides = {}
      listOpen = false
      localTool = 'select'
      clearComposer()
      queueMicrotask(() => {
        if (snapshot.view.kind === 'graph') graphRenderer?.fitView()
        else mapRenderer?.fitView('initial')
      })
    }
  })

  function setTool(next: CanvasTool) {
    localTool = next
    mapRenderer?.focusStage()
    onToolChange?.(next)
    clearComposer()
  }

  function toggleLayer(layerId: string) {
    layerOverrides = { ...layerOverrides, [layerId]: !visibleLayerIds.has(layerId) }
  }

  function setAllLayers(visible: boolean) {
    layerOverrides = Object.fromEntries(snapshot.layers.map((layer) => [layer.id, visible]))
  }

  function handleSelect(ref: SelectionRef | null) {
    if (!ref) {
      onSelectionChange?.({ items: [] })
      return
    }
    const trigger = document.activeElement
    selectionTrigger = trigger instanceof HTMLElement && canvasElement?.contains(trigger) ? trigger : null
    onSelectionChange?.({ items: [ref], primary: ref })
  }

  function dismissInspector() {
    handleSelect(null)
    if (selectionTrigger?.isConnected) selectionTrigger.focus({ preventScroll: true })
    else mapRenderer?.focusStage()
  }

  function cancelComposer() {
    clearComposer()
    mapRenderer?.focusStage()
  }

  async function toggleItemList() {
    listOpen = !listOpen
    if (!listOpen) {
      toolbar?.focusItems()
      return
    }
    await tick()
    canvasElement?.querySelector<HTMLInputElement>('.floating-list input[type="search"]')?.focus()
  }

  function handleMoveAnchor(anchorId: string, expectedRevision: string, position: Position2D) {
    onCommand?.({
      operationId: nextOpId('anchor.move'),
      type: 'anchor.move',
      payload: {
        anchorId,
        expectedRevision,
        frameRef: snapshot.view.frameRef,
        partitionId: snapshot.view.partitionId,
        geometry: { kind: 'point', position },
      },
    })
  }

  function handleRemoveAnchor(anchorId: string, expectedRevision: string) {
    onCommand?.({
      operationId: nextOpId('anchor.remove'),
      type: 'anchor.remove',
      payload: { anchorId, expectedRevision },
    })
  }

  function handleMoveLayout(placementId: string, expectedRevision: string, position: Position2D) {
    onCommand?.({
      operationId: nextOpId('layout.move'),
      type: 'layout.move',
      payload: {
        viewId: snapshot.view.id,
        placementId,
        expectedRevision,
        position,
      },
    })
  }

  function handleCreateDrawing(style: { kind: 'stroke' | 'arrow'; label?: string }, geometry: Geometry) {
    onCommand?.({
      operationId: nextOpId('drawing.create'),
      type: 'drawing.create',
      payload: {
        viewId: snapshot.view.id,
        frameRef: snapshot.view.frameRef,
        partitionId: snapshot.view.partitionId,
        style,
        geometry,
      },
    })
  }

  function handleRemoveDrawing(drawingId: string, expectedRevision: string) {
    onCommand?.({
      operationId: nextOpId('drawing.remove'),
      type: 'drawing.remove',
      payload: { drawingId, expectedRevision },
    })
  }

  function handleSetProgress(progress: ObjectiveProgress, nextState: ProgressState) {
    onCommand?.({
      operationId: nextOpId('objective.progress'),
      type: 'objective.progress.set',
      payload: {
        objectiveId: progress.objectiveId,
        ownerRef: progress.ownerRef,
        contextId: progress.contextId,
        expectedRevision: progress.revision,
        state: nextState,
      },
    })
  }

  async function submitQuickPlace(event: SubmitEvent) {
    event.preventDefault()
    if (!pendingPlace || !draftTitle.trim() || publishing) return
    const place = pendingPlace
    const command: PresentationCommand = {
      operationId: nextOpId('annotation.create'),
      type: 'annotation.create',
      payload: {
        viewId: snapshot.view.id,
        title: draftTitle.trim(),
        body: draftBody.trim() || draftTitle.trim(),
        frameRef: snapshot.view.frameRef,
        partitionId: snapshot.view.partitionId,
        geometry: { kind: 'point', position: [pendingPlace.position[0], pendingPlace.position[1]] },
        kind: pendingPlace.kind,
        attachments: draftAttachments.length > 0 ? draftAttachments.map((a) => ({ ...a })) : undefined,
        progressOwner: pendingPlace.kind === 'objective' ? progressOwners[draftOwnerIndex] : undefined,
      },
    }
    publishing = true
    publishError = null
    try {
      const receipt = await onCommand?.(command)
      if (pendingPlace !== place) return
      if (receipt && !receipt.ok) {
        publishError = receipt.message
        return
      }
      setTool('select')
    } catch (error) {
      if (pendingPlace === place) publishError = error instanceof Error ? error.message : 'Could not publish this edit. Please retry.'
    } finally {
      publishing = false
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.key !== 'Escape') return
    if (event.target instanceof Element && event.target.closest('dialog[open]')) return
    if (pendingPlace) cancelComposer()
    else if (toolbar?.closePanel()) return
    else if (mapRenderer?.closeSourceDetails()) return
    else if (primarySelection && showInspector) dismissInspector()
    else if (listOpen) void toggleItemList()
    else if (activeTool !== 'select') setTool('select')
  }
</script>

{#snippet renderer()}
  {#if snapshot.view.kind === 'graph'}
  <SocialGraphRenderer
    bind:this={graphRenderer}
    viewId={snapshot.view.id}
    items={graphItems}
    links={snapshot.links}
    selectedEntityId={primarySelection?.entityId}
    tool={activeTool}
    canMoveLayout={snapshot.capabilities.moveLayout}
    presence={viewPresence}
    camera={graphCamera}
    onCameraChange={(next) => (graphCamera = next)}
    onSelect={handleSelect}
    onMoveLayout={handleMoveLayout}
  />
{:else}
  <MapRenderer
    bind:this={mapRenderer}
    viewId={snapshot.view.id}
    label={snapshot.view.title}
    frame={snapshot.frames[0]}
    sources={snapshot.sources}
    items={spatialItems}
    selectedEntityId={primarySelection?.entityId}
    selectedItemId={primarySelection?.renderItemId}
    tool={activeTool}
    canMoveAnchor={snapshot.capabilities.moveAnchor}
    pendingPosition={pendingPlace?.position ?? null}
    presence={viewPresence}
    onSelect={handleSelect}
    onMoveAnchor={handleMoveAnchor}
    onPlaceAt={async (position) => {
      pendingPlace = { position, kind: activeTool === 'objective' ? 'objective' : 'post' }
      await tick()
      titleInput?.focus({ preventScroll: true })
    }}
    onCreateDrawing={handleCreateDrawing}
    {onCursorMove}
  />
{/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={canvasElement}
  class={['tint-canvas', className]}
  style:--canvas-height={typeof height === 'number' ? `${height}px` : height}
  data-tint-canvas=""
  data-view-kind={snapshot.view.kind}
  role="region"
  aria-label={snapshot.view.title}
  onkeydown={handleKeyDown}
>
  {#if snapshot.notices.length > 0}
    <div class="notices">
      {#each snapshot.notices as notice (notice.code)}
        <p class="notice" data-severity={notice.severity} role="status">{notice.message}</p>
      {/each}
    </div>
  {/if}

  <div class="workspace">
    <div class="renderer-host">
      {#if showToolbar}
        <CanvasEditor class="canvas-tools" label="Canvas tools" {tools} tool={activeTool} onToolChange={setTool}
          anchor="bottom-center" orientation="horizontal" escapeToDefault={false}>
          {#snippet children()}{@render renderer()}{/snippet}
        </CanvasEditor>
      {:else}
        {@render renderer()}
      {/if}

      {#if showToolbar}
        <SurfaceToolbar
          bind:this={toolbar}
          layers={snapshot.layers}
          {visibleLayerIds}
          {listOpen}
          {filterFields}
          {filterModel}
          {onFilterModelChange}
          onToggleLayer={toggleLayer}
          onSetAllLayers={setAllLayers}
          onZoomIn={() => (snapshot.view.kind === 'graph' ? graphRenderer?.zoomBy(1.25) : mapRenderer?.zoomBy(1.25))}
          onZoomOut={() => (snapshot.view.kind === 'graph' ? graphRenderer?.zoomBy(0.8) : mapRenderer?.zoomBy(0.8))}
          onFit={() => (snapshot.view.kind === 'graph' ? graphRenderer?.fitView() : mapRenderer?.fitView('initial'))}
          onToggleList={toggleItemList}
        />
      {/if}

      {#if listOpen}
        <div class="floating-list">
          <AccessibleItemList
            viewId={snapshot.view.id}
            items={visibleItems}
            selectedEntityId={primarySelection?.entityId}
            onSelect={handleSelect}
          />
        </div>
      {/if}

      {#if showInspector && selectedEntity && primarySelection?.entityId === selectedEntity.id}
        <div class="floating-inspector">
          <InspectorHost
            spatialRef={spatialItems.find(item => item.id === primarySelection.renderItemId)?.spatialRef}
            entity={selectedEntity}
            capabilities={snapshot.capabilities}
            frameLabel={`${snapshot.view.frameRef.id}@${snapshot.view.frameRef.revision}`}
            onClose={dismissInspector}
            onRemoveAnchor={handleRemoveAnchor}
            onRemoveDrawing={handleRemoveDrawing}
            onSetProgress={handleSetProgress}
          />
        </div>
      {/if}

      {#if toolHint}
        <div class="tool-hint" role="status">{toolHint}</div>
      {/if}

      {#if pendingPlace}
        <form class="composer" onsubmit={submitQuickPlace}>
          <div class="composer-head">
            <strong>{pendingPlace.kind === 'objective' ? 'Add objective here' : 'New post here'}</strong>
            <code>({Math.round(pendingPlace.position[0])}, {Math.round(pendingPlace.position[1])})</code>
          </div>
          <label>
            Title
            <input type="text" required bind:this={titleInput} bind:value={draftTitle} placeholder={pendingPlace.kind === 'objective' ? 'Objective title' : 'Post title'} />
          </label>
          <label>
            Details
            <textarea rows={2} bind:value={draftBody} placeholder="Optional note or context…"></textarea>
          </label>
          {#if pendingPlace.kind === 'post'}
            <AttachmentPicker
              attachments={draftAttachments}
              onChange={(next) => (draftAttachments = next)}
              presets={attachmentPresets}
            />
          {:else if progressOwners.length}
            <label>
              Progress owner
              <select bind:value={draftOwnerIndex}>
                {#each progressOwners as owner, index}
                  <option value={index}>{owner.label}</option>
                {/each}
              </select>
            </label>
          {/if}
          {#if publishError}<div role="alert">{publishError}</div>{/if}
          <div class="composer-actions">
            <button type="button" onclick={cancelComposer}>Cancel</button>
            <button type="submit" class="primary" disabled={publishing}>Publish</button>
          </div>
        </form>
      {/if}
    </div>
  </div>
</div>

<style>
  .tint-canvas {
    display: flex;
    flex-direction: column;
    height: var(--canvas-height, 540px);
    min-height: 22rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-lg);
    background: var(--tint-panel);
    overflow: hidden;
    container-type: inline-size;
  }
  .notices {
    flex-shrink: 0;
    display: grid;
    gap: 0.25rem;
    padding: 0.45rem 0.75rem;
    border-bottom: 1px solid var(--tint-border);
    background: var(--tint-surface);
  }
  .notice {
    margin: 0;
    font-size: var(--tint-font-size-xs);
    color: var(--tint-muted);
  }
  .notice[data-severity='warning'] {
    color: var(--tint-warning-ink);
  }
  .workspace {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }
  /* An attribute keeps this ahead of the editor's own relative positioning. */
  .renderer-host :global([data-tint-canvas-editor].canvas-tools) {
    position: absolute;
    inset: 0;
  }
  .renderer-host {
    position: relative;
    min-width: 0;
    min-height: 0;
    height: 100%;
  }
  .floating-list {
    position: absolute;
    top: 3.35rem;
    left: var(--tint-viewport-inset);
    bottom: 3.65rem;
    width: min(15.5rem, calc(100% - 1.5rem));
    z-index: var(--tint-layer-list);
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    -webkit-backdrop-filter: blur(var(--tint-overlay-blur));
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .floating-inspector {
    position: absolute;
    top: 3.35rem;
    right: var(--tint-viewport-inset);
    bottom: 3.65rem;
    width: min(20rem, calc(100% - 1.5rem));
    z-index: var(--tint-layer-inspector);
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    -webkit-backdrop-filter: blur(var(--tint-overlay-blur));
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .floating-inspector :global(.inspector) {
    border-left: 0;
    background: transparent;
    height: 100%;
  }
  .floating-list :global(.item-list) {
    border-right: 0;
    background: transparent;
    height: 100%;
  }
  .tool-hint {
    position: absolute;
    top: var(--tint-viewport-inset);
    left: 50%;
    transform: translateX(-50%);
    z-index: var(--tint-layer-hint);
    padding: 0.35rem 0.75rem;
    border: 1px solid var(--tint-accent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    color: var(--tint-ink);
    font-size: var(--tint-font-size-xs);
    font-weight: 500;
    pointer-events: none;
    width: max-content;
    max-width: calc(100% - 1.5rem);
    text-align: center;
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
  }
  /* On narrow canvases the hint would cover the layer and item controls. */
  @container (max-width: 34rem) {
    .tool-hint { top: 3.6rem; }
  }
  .composer {
    position: absolute;
    top: 3.35rem;
    right: var(--tint-viewport-inset);
    z-index: var(--tint-layer-composer);
    width: min(20rem, calc(100% - 1.5rem));
    display: grid;
    gap: 0.6rem;
    padding: 0.85rem;
    border: 1px solid var(--tint-border-strong);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    -webkit-backdrop-filter: blur(var(--tint-overlay-blur));
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
    font-size: var(--tint-font-size-xs);
  }
  .composer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .composer label {
    display: grid;
    gap: 0.25rem;
    color: var(--tint-muted);
  }
  .composer input,
  .composer textarea,
  .composer select {
    width: 100%;
    padding: 0.4rem 0.55rem;
    border: 1px solid var(--tint-border-strong);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-field);
    color: var(--tint-ink);
    font: inherit;
  }
  .composer-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.4rem;
  }
  .composer-actions button {
    padding: 0.35rem 0.7rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
    color: var(--tint-ink);
    font: inherit;
    cursor: pointer;
  }
  .composer-actions button.primary {
    border-color: var(--tint-accent);
    background: var(--tint-accent);
    color: var(--tint-on-accent);
    font-weight: 600;
  }
</style>
