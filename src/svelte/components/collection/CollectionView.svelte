<script lang="ts">
  import type { Snippet } from 'svelte'
  import DataTable from '../table/DataTable.svelte'
  import ForceGraphView from '../graph/ForceGraphView.svelte'
  import ViewModeToggle from '../feed/ViewModeToggle.svelte'
  import CollectionCell from './CollectionCell.svelte'
  import CollectionGallery from './CollectionGallery.svelte'
  import Button from '../button/Button.svelte'
  import type { ActionDescriptor } from '../../../core/interaction/actions'
  import type { TableColumn } from '../table/types'
  import type { GraphSelection } from '../../../core/graph/document'
  import {
    entityKey, formatScalar, humanize, isAsset, toGraphDocument,
    type CollectionDensity, type CollectionEntityRef, type CollectionField, type CollectionGraph,
    type CollectionRenderer, type CollectionRendererKind, type CollectionRow,
  } from '../../../core/collection'

  type FieldCell = { field: CollectionField; value: unknown }
  type Props = {
    fields: readonly CollectionField[]
    rows: readonly CollectionRow[]
    renderers: readonly CollectionRenderer[]
    mode: CollectionRendererKind
    onModeChange?: (mode: CollectionRendererKind) => void
    /** One selection shared by every renderer and the inspector. */
    selected?: CollectionEntityRef | null
    onSelect?: (entity: CollectionEntityRef) => void
    /** Checked rows, separate from the one shown in the inspector. Table only. */
    selection?: readonly CollectionEntityRef[]
    onSelectionChange?: (selection: CollectionEntityRef[]) => void
    /** What can be done with the checked rows. */
    batchActions?: readonly ActionDescriptor[]
    onBatchAction?: (actionId: string, selection: readonly CollectionEntityRef[]) => void
    density?: CollectionDensity
    /** Current sort, by field id. */
    sort?: { field: string; direction: 'asc' | 'desc' } | null
    onSortChange?: (sort: { field: string; direction: 'asc' | 'desc' } | null) => void
    total?: number | null
    hasMore?: boolean
    loading?: boolean
    onLoadMore?: () => void
    /** Neighborhood for the graph renderer, fetched by the host. */
    graph?: CollectionGraph | null
    /** Run the table's `leading_action` on a row (activating its leading media). */
    onLeadingAction?: (actionId: string, row: CollectionRow) => void
    /** Disable leading actions while one is in flight. */
    actionPending?: boolean
    label: string
    toolbar?: Snippet
    inspector?: Snippet
    empty?: Snippet
    class?: string
  }
  let {
    fields, rows, renderers, mode, onModeChange, selected = null, onSelect, selection = [], onSelectionChange, batchActions = [], onBatchAction, density = 'compact',
    sort = null, onSortChange, total = null, hasMore = false, loading = false, onLoadMore, graph = null,
    onLeadingAction, actionPending = false, label, toolbar, inspector, empty, class: className,
  }: Props = $props()

  const byId = $derived(new Map(fields.map((f) => [f.id, f])))
  const active = $derived(renderers.find((r) => r.kind === mode) ?? renderers[0])
  const modes = $derived(renderers.map((r) => ({ value: r.kind as CollectionRendererKind, label: humanize(r.kind) })))
  const keyOf = (row: CollectionRow) => entityKey(row.entity)
  const titleField = $derived(fields.find((field) => field.semantic_role === 'core.title'))
  const rowName = (row: CollectionRow) => titleField ? formatScalar(titleField, row.values[titleField.id]) || row.entity.id : row.entity.id
  const rowByKey = $derived(new Map(rows.map((r) => [keyOf(r), r])))

  const tableColumns = $derived.by((): TableColumn<CollectionRow>[] => {
    if (active?.kind !== 'table') return []
    const cols: TableColumn<CollectionRow>[] = []
    for (const column of active.columns) {
      const field = byId.get(column.field)
      if (!field) continue
      cols.push({
        id: field.id,
        label: field.label,
        header: field.label,
        sortable: field.capabilities.sort && Boolean(onSortChange),
        width: column.width ?? undefined,
        // Cells carry their field so one snippet renders every column.
        accessor: (row: CollectionRow): FieldCell => ({ field, value: row.values[field.id] }),
        renderCell: field.semantic_role === 'core.title' ? titleCell : valueCell,
      } as TableColumn<CollectionRow>)
    }
    return cols
  })
  const titleColumn = $derived(tableColumns.find((column) => column.id === titleField?.id)?.id)
  const leadingField = $derived(active?.kind === 'table' && active.leading_media ? byId.get(active.leading_media) : undefined)
  const leadingAction = $derived(active?.kind === 'table' && onLeadingAction ? active.leading_action : undefined)
  const actionLabel = (id: string) => humanize(id.slice(id.lastIndexOf('.') + 1))
  const tableSort = $derived(sort ? { column: sort.field, direction: sort.direction } : null)

  const graphRoots = $derived(new Set(rows.map((r) => r.entity.id)))
  const graphDocument = $derived(graph ? toGraphDocument(graph, graphRoots) : null)
  const graphSelection = $derived<GraphSelection>({ nodeIds: new Set(selected ? [selected.id] : []), edgeIds: new Set(), groupIds: new Set() })
  function graphSelect(selection: GraphSelection) {
    const id = [...selection.nodeIds][0]
    const node = graph?.nodes.find((n) => n.entity.id === id)
    if (node) onSelect?.(node.entity)
  }
  // A checked row can leave the loaded page; it stays checked.
  function changeSelection(ids: readonly (string | number)[]) {
    const known = new Map(selection.map((ref) => [entityKey(ref), ref]))
    onSelectionChange?.(ids.flatMap((id) => {
      const ref = rowByKey.get(String(id))?.entity ?? known.get(String(id))
      return ref ? [ref] : []
    }))
  }
</script>

{#snippet valueCell(_row: CollectionRow, cell: unknown)}
  {@const c = cell as FieldCell}
  <CollectionCell field={c.field} value={c.value} />
{/snippet}

{#snippet titleCell(row: CollectionRow, cell: unknown)}
  {@const c = cell as FieldCell}
  {@const media = leadingField && row.values[leadingField.id]}
  <span class="title-cell">
    {#if leadingField && leadingAction}
      <button
        type="button"
        class="leading-action"
        aria-label={`${actionLabel(leadingAction)}: ${String(c.value ?? row.entity.id)}`}
        title={actionLabel(leadingAction)}
        disabled={actionPending}
        onclick={(event) => { event.stopPropagation(); onLeadingAction?.(leadingAction, row) }}
      >
        {#if isAsset(media)}<CollectionCell field={leadingField} value={media} mediaWidth={density === 'compact' ? 28 : 40} />
        {:else}{actionLabel(leadingAction)}{/if}
      </button>
    {:else if leadingField && isAsset(media)}
      <CollectionCell field={leadingField} value={media} mediaWidth={density === 'compact' ? 28 : 40} />
    {/if}
    {#if onSelect}
      <button type="button" class="open-title" tabindex="-1"
        aria-label={`Open ${rowName(row)}`}
        onclick={() => onSelect?.(row.entity)}>{rowName(row)}</button>
    {:else}
      <CollectionCell field={c.field} value={c.value} />
    {/if}
  </span>
{/snippet}

<section class={['tint-collection-view', className].filter(Boolean).join(' ')} aria-label={label} data-mode={active?.kind} data-has-inspector={inspector ? '' : undefined}>
  <div class="bar">
    {#if modes.length > 1}
      <ViewModeToggle value={active?.kind ?? mode} {modes} label="Presentation" onChange={(m: CollectionRendererKind) => onModeChange?.(m)} />
    {/if}
    {#if toolbar}<div class="toolbar">{@render toolbar()}</div>{/if}
    {#if loading && rows.length > 0}<span class="count" role="status">Loading items…</span>
    {:else if total !== null && !loading}<span class="count" aria-live="polite">{total.toLocaleString()} {total === 1 ? 'item' : 'items'}</span>{/if}
  </div>
  {#if active?.kind === 'table' && selection.length}
    <div class="selection" role="group" aria-label="Actions for selected items">
      <span aria-live="polite">{selection.length} selected</span>
      {#each batchActions as action (action.id)}
        <Button size="sm" variant={action.emphasis === 'primary' ? 'primary' : 'secondary'} disabled={action.disabled} title={action.disabled ? action.disabledReason : undefined}
          onclick={() => onBatchAction?.(action.id, selection)}>{action.label}</Button>
      {/each}
      <Button size="sm" variant="ghost" onclick={() => onSelectionChange?.([])}>Clear</Button>
    </div>
  {/if}
  <div class="body">
    <div class="results" aria-busy={loading}>
      {#if rows.length === 0 && loading}
        <div class="empty" role="status">Loading items…</div>
      {:else if rows.length === 0}
        <div class="empty">{#if empty}{@render empty()}{:else}Nothing matches this view.{/if}</div>
      {:else if active?.kind === 'table'}
        <DataTable
          rows={rows}
          columns={tableColumns}
          rowId={keyOf}
          {label}
          density={density}
          sort={tableSort}
          onSortChange={(s) => onSortChange?.(s ? { field: s.column, direction: s.direction } : null)}
          activeRowId={selected ? entityKey(selected) : null}
          rowHeaderColumn={titleColumn}
          resizing={{ columns: tableColumns.length > 1 }}
          onActiveRowChange={onSelect ? (id) => { const row = rowByKey.get(String(id)); if (row) onSelect?.(row.entity) } : undefined}
          activateOnRowClick
          selection={onSelectionChange ? selection.map(entityKey) : undefined}
          onSelectionChange={onSelectionChange ? (change) => changeSelection(change.selection) : undefined}
          selectionLabel={rowName}
        />
        {#if hasMore}
          <div class="more"><Button variant="secondary" disabled={loading} onclick={() => onLoadMore?.()}>{loading ? 'Loading…' : 'Load more'}</Button></div>
        {/if}
      {:else if active?.kind === 'gallery'}
        <CollectionGallery {rows} {fields} config={active} {selected} {onSelect} {label} {hasMore} {loading} {onLoadMore} />
      {:else if active?.kind === 'graph'}
        {#if graphDocument}
          <ForceGraphView document={graphDocument} selection={graphSelection} onSelectionChange={graphSelect} height={520} />
        {:else}
          <p class="empty" role="status">Loading graph…</p>
        {/if}
      {/if}
    </div>
    {#if inspector}<div class="inspector">{@render inspector()}</div>{/if}
  </div>
</section>

<style>
  .tint-collection-view { container-type: inline-size; display: flex; min-width: 0; min-height: 0; flex-direction: column; gap: var(--tint-space-2); }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tint-space-2); }
  .toolbar { display: flex; min-width: 0; flex: 1; flex-wrap: wrap; align-items: center; gap: var(--tint-space-2); }
  .count { margin-left: auto; color: var(--tint-muted); font-size: var(--tint-font-size-sm); font-variant-numeric: tabular-nums; }
  .body { display: grid; min-height: 0; grid-template-columns: minmax(0, 1fr); gap: var(--tint-space-3); }
  [data-has-inspector] .body { grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem); }
  .results { min-width: 0; }
  .inspector { min-width: 0; border-left: 1px solid var(--tint-border); }
  .selection { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tint-space-2); padding: var(--tint-space-2); border: 1px solid var(--tint-border); border-radius: var(--tint-radius-md); background: var(--tint-selection); font-size: var(--tint-font-size-sm); }
  .leading-action { display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center; min-width: var(--tint-control-sm); min-height: var(--tint-control-sm); color: var(--tint-accent); font-size: var(--tint-font-size-xs); border: 0; border-radius: var(--tint-radius-sm); background: none; padding: 0; cursor: pointer; }
  .open-title { border: 0; background: none; color: inherit; font: inherit; padding: 0; min-width: min(10rem, 36cqi); min-height: var(--tint-space-6); overflow-wrap: anywhere; white-space: normal; text-align: start; cursor: pointer; }
  :global(tr[aria-current='true']) .open-title { color: var(--tint-accent); font-weight: 700; }
  .open-title:hover, .open-title:focus-visible { color: var(--tint-accent); text-decoration: underline; }
  .leading-action:hover { box-shadow: 0 0 0 1px var(--tint-accent); }
  .open-title:focus-visible, .leading-action:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: 2px; }
  .leading-action:disabled { cursor: progress; opacity: 0.6; }
  .title-cell { display: inline-flex; min-width: 0; align-items: center; gap: var(--tint-space-2); font-weight: 500; }
  .more { display: flex; justify-content: center; padding: var(--tint-space-3); }
  @media (pointer: coarse) {
    .leading-action, .open-title { min-height: var(--tint-control-lg); }
    .leading-action { min-width: var(--tint-control-lg); }
  }
  .empty { padding: var(--tint-space-6) var(--tint-space-3); color: var(--tint-muted); text-align: center; }
  @container (max-width: 48rem) { [data-has-inspector] .body { grid-template-columns: minmax(0, 1fr); } .inspector { border-top: 1px solid var(--tint-border); border-left: 0; } }
  @media (max-width: 48rem) { [data-has-inspector] .body { grid-template-columns: minmax(0, 1fr); } .inspector { border-top: 1px solid var(--tint-border); border-left: 0; } }
</style>
