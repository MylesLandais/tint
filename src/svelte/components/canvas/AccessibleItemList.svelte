<script lang="ts">
  import type { RenderItem, SelectionRef } from '../../../core/presentation'

  type Props = {
    viewId: string
    items: readonly RenderItem[]
    selectedEntityId?: string
    onSelect: (ref: SelectionRef) => void
  }

  let { viewId, items, selectedEntityId, onSelect }: Props = $props()
  let query = $state('')

  let filtered = $derived(
    items.filter((item) => {
      const q = query.trim().toLowerCase()
      if (!q) return true
      return item.label.toLowerCase().includes(q) || item.layerId.toLowerCase().includes(q)
    }),
  )

  function toSelectionRef(item: RenderItem): SelectionRef {
    if (item.kind === 'graph-node') {
      return {
        viewId,
        renderItemId: item.id,
        entityId: item.entityId,
        placementId: item.placement.placementId,
      }
    }
    const ref = item.spatialRef
    return {
      viewId,
      renderItemId: item.id,
      entityId: item.entityId,
      anchorId: ref.kind === 'anchor' ? ref.anchorId : undefined,
      featureId: ref.kind === 'feature' ? ref.featureId : undefined,
      occurrenceId: ref.kind === 'occurrence' ? ref.occurrenceId : undefined,
    }
  }
</script>

<aside class="item-list" aria-label="Accessible canvas items">
  <div class="list-header">
    <strong>Items ({filtered.length})</strong>
    <input
      type="search"
      placeholder="Filter items…"
      aria-label="Filter canvas items"
      bind:value={query}
    />
  </div>
  <ul role="listbox" aria-label="Canvas items">
    {#each filtered as item (item.id)}
      {@const selected = item.entityId === selectedEntityId}
      <li>
        <button
          type="button"
          role="option"
          aria-selected={selected}
          class:selected
          onclick={() => onSelect(toSelectionRef(item))}
        >
          <span class="kind">{item.layerId}</span>
          <span class="label">{item.label}</span>
          {#if item.kind === 'graph-node' && item.unlocated}
            <span class="badge">unlocated</span>
          {:else if item.kind === 'spatial' && item.badge}
            <span class="badge">{item.badge}</span>
          {/if}
        </button>
      </li>
    {/each}
    {#if filtered.length === 0}
      <li class="empty">No matching items in this view.</li>
    {/if}
  </ul>
</aside>

<style>
  .item-list {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    border-right: 1px solid var(--tint-border);
    background: var(--tint-panel);
  }
  .list-header {
    display: grid;
    gap: 0.4rem;
    padding: 0.65rem;
    border-bottom: 1px solid var(--tint-border);
    font-size: var(--tint-font-size-xs);
  }
  .list-header input {
    width: 100%;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--tint-border-strong);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-field);
    color: var(--tint-ink);
    font: inherit;
  }
  .list-header input:focus-visible,
  button:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: 1px;
  }
  ul {
    margin: 0;
    padding: 0.35rem;
    list-style: none;
    overflow-y: auto;
    display: grid;
    align-content: start;
    gap: 0.25rem;
  }
  button {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.15rem 0.4rem;
    padding: 0.45rem 0.55rem;
    border: 1px solid transparent;
    border-radius: var(--tint-radius-sm);
    background: transparent;
    color: var(--tint-ink);
    text-align: left;
    font: inherit;
    font-size: var(--tint-font-size-xs);
    cursor: pointer;
  }
  button:hover {
    background: var(--tint-surface);
  }
  button.selected {
    border-color: var(--tint-accent);
    background: var(--tint-selection);
  }
  .kind {
    grid-column: 1 / -1;
    color: var(--tint-muted);
    font-size: 0.68rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .label {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    padding: 0.05rem 0.35rem;
    border-radius: var(--tint-radius-full);
    background: var(--tint-surface);
    border: 1px solid var(--tint-border);
    color: var(--tint-muted);
    font-size: 0.65rem;
  }
  .empty {
    padding: 0.75rem;
    color: var(--tint-muted);
    font-size: var(--tint-font-size-xs);
  }
</style>
