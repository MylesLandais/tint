<script lang="ts">
  import {
    Check,
    Layers,
    List,
    Maximize2,
    Minus,
    Plus,
    SlidersHorizontal,
  } from '@lucide/svelte'
  import type { LayerSpec } from '../../../core/presentation'
  import type { DataFilterField, DataFilterModel } from '../../../core/table/filterTypes'
  import DataFilterControls from '../table/DataFilterControls.svelte'
  import { FloatingToolbar, ToolbarAction, ToolbarDivider } from '../toolbar'

  type Props = {
    layers: readonly LayerSpec[]
    visibleLayerIds: ReadonlySet<string>
    listOpen: boolean
    filterFields?: readonly DataFilterField[]
    filterModel?: DataFilterModel
    onFilterModelChange?: (model: DataFilterModel) => void
    onToggleLayer: (layerId: string) => void
    onSetAllLayers?: (visible: boolean) => void
    onZoomIn: () => void
    onZoomOut: () => void
    onFit: () => void
    onToggleList: () => void
  }

  let {
    layers,
    visibleLayerIds,
    listOpen,
    filterFields = [],
    filterModel = { items: [] },
    onFilterModelChange,
    onToggleLayer,
    onSetAllLayers,
    onZoomIn,
    onZoomOut,
    onFit,
    onToggleList,
  }: Props = $props()

  let topDock = $state<HTMLDivElement>()
  let openPanel = $state<'layers' | 'filters' | null>(null)

  let visibleLayerCount = $derived(layers.filter((l) => visibleLayerIds.has(l.id)).length)
  let hasFilters = $derived(filterFields.length > 0 && Boolean(onFilterModelChange))
  let activeFilterCount = $derived(filterModel.items.length)

  function togglePanel(panel: 'layers' | 'filters') {
    openPanel = openPanel === panel ? null : panel
  }

  export function closePanel(): boolean {
    if (!openPanel) return false
    const trigger = openPanel === 'layers' ? 'Layers' : 'Filters'
    openPanel = null
    topDock?.querySelector<HTMLButtonElement>(`button[aria-label="${trigger}"]`)?.focus()
    return true
  }

  export function focusItems() {
    topDock?.querySelector<HTMLButtonElement>('button[aria-label="Items"]')?.focus()
  }

  function removeFilter(filterId: string) {
    onFilterModelChange?.({ items: filterModel.items.filter((item) => item.id !== filterId) })
  }
</script>

<!-- View controls only. Editing tools belong to the surrounding CanvasEditor. -->
<!-- Top-left: Layers, Filters, and Items attached directly to the canvas -->
<div class="top-left-cluster" bind:this={topDock}>
  <div class="top-left-row">
    <FloatingToolbar label="Layers, filters, and items">
      {#if layers.length > 0}
        <ToolbarAction
          label="Layers"
          icon={Layers}
          badge={visibleLayerCount < layers.length ? `${visibleLayerCount}/${layers.length}` : layers.length}
          expanded={openPanel === 'layers'}
          onPress={() => togglePanel('layers')}
        />
        <ToolbarDivider />
      {/if}
      {#if hasFilters}
        <ToolbarAction
          label="Filters"
          icon={SlidersHorizontal}
          badge={activeFilterCount > 0 ? activeFilterCount : undefined}
          expanded={openPanel === 'filters'}
          onPress={() => togglePanel('filters')}
        />
        <ToolbarDivider />
      {/if}
      <ToolbarAction
        label="Items"
        icon={List}
        pressed={listOpen}
        onPress={onToggleList}
      />
    </FloatingToolbar>

    {#if hasFilters && activeFilterCount > 0}
      <div class="active-filter-chips" role="group" aria-label="Active canvas filters">
        {#each filterModel.items as item (item.id)}
          {@const field = filterFields.find((f) => f.id === item.field)}
          <button
            type="button"
            class="active-chip"
            aria-label={`Remove ${field?.label ?? item.field} ${item.displayValue ?? item.value} filter`}
            onclick={() => removeFilter(item.id)}
          >
            <span class="chip-key">{(field?.label ?? item.field).toLowerCase()}:</span>
            <span class="chip-val">{item.displayValue ?? item.value}</span>
            <span aria-hidden="true">×</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>

  {#if openPanel === 'layers' && layers.length > 0}
    <div class="dock-popover" role="group" aria-label="Display layers">
      <div class="popover-head">
        <span>Layers</span>
        <div class="popover-actions">
          {#if onSetAllLayers}
            <button type="button" class="mini-link" onclick={() => onSetAllLayers(true)}>All</button>
            <button type="button" class="mini-link" onclick={() => onSetAllLayers(false)}>None</button>
          {/if}
          <button type="button" class="close-mini" aria-label="Close layers" onclick={closePanel}>×</button>
        </div>
      </div>
      <div class="layers-list">
        {#each layers as layer (layer.id)}
          {@const active = visibleLayerIds.has(layer.id)}
          <button
            type="button"
            class="layer-row"
            aria-pressed={active}
            onclick={() => onToggleLayer(layer.id)}
          >
            <span class="layer-check" aria-hidden="true">
              {#if active}<Check size={12} />{/if}
            </span>
            <span class="layer-label">{layer.label}</span>
            <span class="layer-count">{layer.itemCount}</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if openPanel === 'filters' && hasFilters && onFilterModelChange}
    <div class="dock-popover filter-popover" role="group" aria-label="Canvas filters">
      <div class="popover-head">
        <span>Filters</span>
        <div class="popover-actions">
          {#if activeFilterCount > 0}
            <button type="button" class="mini-link" onclick={() => onFilterModelChange({ items: [] })}>Clear</button>
          {/if}
          <button type="button" class="close-mini" aria-label="Close filters" onclick={closePanel}>×</button>
        </div>
      </div>
      <DataFilterControls
        fields={filterFields}
        {filterModel}
        {onFilterModelChange}
        addLabel="Add filter"
      />
    </div>
  {/if}
</div>

<!-- Bottom-right: Camera controls -->
<FloatingToolbar label="Camera controls" anchor="bottom-right" class="canvas-camera-dock">
  <ToolbarAction label="Zoom out" icon={Minus} onPress={onZoomOut} />
  <ToolbarAction label="Fit view" icon={Maximize2} onPress={onFit} />
  <ToolbarAction label="Zoom in" icon={Plus} onPress={onZoomIn} />
</FloatingToolbar>

<style>
  @container (max-width: 34rem) {
    :global(.canvas-camera-dock) {
      --tint-toolbar-bottom-offset: 3.75rem;
    }
  }

  .top-left-cluster {
    position: absolute;
    top: var(--tint-viewport-inset);
    left: var(--tint-viewport-inset);
    z-index: var(--tint-layer-hint);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.45rem;
    pointer-events: none;
    max-width: calc(100% - 1.5rem);
  }

  .top-left-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .active-filter-chips {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    pointer-events: auto;
  }

  .active-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    height: 2rem;
    padding: 0 0.6rem;
    border: 1px solid var(--tint-accent);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    -webkit-backdrop-filter: blur(var(--tint-overlay-blur));
    color: var(--tint-ink);
    font: inherit;
    font-size: var(--tint-font-size-xs);
    cursor: pointer;
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
  }

  .active-chip:hover {
    background: var(--tint-accent-soft);
    color: var(--tint-accent);
  }

  .chip-key {
    color: var(--tint-muted);
  }

  .chip-val {
    font-weight: 600;
  }

  .dock-popover {
    width: 16rem;
    max-height: 22rem;
    overflow-y: auto;
    padding: 0.45rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    -webkit-backdrop-filter: blur(var(--tint-overlay-blur));
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
    pointer-events: auto;
  }

  .filter-popover {
    width: min(21rem, calc(100vw - 2rem));
    overflow: visible;
    padding: 0.6rem;
  }

  .popover-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.15rem 0.35rem 0.4rem;
    font-size: 0.68rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--tint-muted);
  }

  .popover-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .mini-link {
    border: 0;
    background: transparent;
    color: var(--tint-accent);
    font: inherit;
    font-size: 0.68rem;
    text-transform: none;
    letter-spacing: 0;
    cursor: pointer;
    padding: 0.1rem 0.25rem;
    border-radius: var(--tint-radius-sm);
  }

  .mini-link:hover {
    background: var(--tint-accent-soft);
  }

  .close-mini {
    border: 0;
    background: transparent;
    color: var(--tint-muted);
    font-size: 0.95rem;
    line-height: 1;
    cursor: pointer;
    padding: 0.1rem 0.25rem;
    border-radius: var(--tint-radius-sm);
  }

  .close-mini:hover {
    color: var(--tint-ink);
    background: var(--tint-surface);
  }

  .layers-list {
    display: grid;
    gap: 0.15rem;
  }

  .layer-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.38rem 0.45rem;
    border: 0;
    border-radius: var(--tint-radius-sm);
    background: transparent;
    color: var(--tint-muted);
    font: inherit;
    font-size: var(--tint-font-size-xs);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--tint-motion-fast) var(--tint-ease), color var(--tint-motion-fast) var(--tint-ease);
  }

  .layer-row:hover {
    background: var(--tint-surface);
    color: var(--tint-ink);
  }

  .layer-row[aria-pressed='true'] {
    color: var(--tint-ink);
  }

  .layer-check {
    display: inline-grid;
    place-items: center;
    width: 1rem;
    height: 1rem;
    border: 1px solid var(--tint-border-strong);
    border-radius: 0.25rem;
    flex-shrink: 0;
    color: var(--tint-on-accent);
  }

  .layer-row[aria-pressed='true'] .layer-check {
    border-color: var(--tint-accent);
    background: var(--tint-accent);
  }

  .layer-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .layer-count {
    font-size: 0.7rem;
    font-variant-numeric: tabular-nums;
    color: var(--tint-muted);
  }
</style>
