<script lang="ts">
  import {
    bindableFields, humanize,
    type CollectionField, type CollectionFilterOp, type CollectionRenderer, type GalleryVariant,
    type ViewFilterDraft, type ViewSaveScope, type ViewSettingsDraft,
  } from '../../../core/collection'

  type Props = {
    fields: readonly CollectionField[]
    draft: ViewSettingsDraft
    onChange: (draft: ViewSettingsDraft) => void
    /** Offer saving to the shared view (the viewer may edit it). */
    canEditShared?: boolean
    /** Offer saving as a new view (the viewer may manage the attachment). */
    canSaveNew?: boolean
    onSave?: (scope: ViewSaveScope) => void
    saving?: boolean
    error?: string | null
  }
  let { fields, draft, onChange, canEditShared = false, canSaveNew = false, onSave, saving = false, error = null }: Props = $props()

  const OP_LABEL: Record<CollectionFilterOp, string> = {
    eq: 'is', ne: 'is not', lt: 'before / under', lte: 'at most', gt: 'after / over', gte: 'at least',
    contains: 'contains', in: 'is any of', is_null: 'is empty', is_not_null: 'is set',
  }
  const byId = $derived(new Map(fields.map((f) => [f.id, f])))
  const table = $derived(draft.renderers.find((r) => r.kind === 'table') as Extract<CollectionRenderer, { kind: 'table' }> | undefined)
  const gallery = $derived(draft.renderers.find((r) => r.kind === 'gallery') as Extract<CollectionRenderer, { kind: 'gallery' }> | undefined)
  const media = $derived(bindableFields(fields, 'asset_ref', 'media.'))
  const filterable = $derived(fields.filter((f) => f.capabilities.filter.length > 0))
  const sortable = $derived(fields.filter((f) => f.capabilities.sort))
  const columnFields = $derived(fields.filter((f) => f.value_type !== 'asset_ref'))

  function replaceRenderer(next: CollectionRenderer) {
    onChange({ ...draft, renderers: draft.renderers.map((r) => (r.kind === next.kind ? next : r)) })
  }
  function toggleColumn(id: string, on: boolean) {
    if (!table) return
    const columns = on ? [...table.columns, { field: id, width: null }] : table.columns.filter((c) => c.field !== id)
    if (columns.length === 0) return
    replaceRenderer({ ...table, columns })
  }
  function moveColumn(id: string, delta: -1 | 1) {
    if (!table) return
    const cols = [...table.columns]
    const i = cols.findIndex((c) => c.field === id)
    const j = i + delta
    if (i < 0 || j < 0 || j >= cols.length) return
    ;[cols[i], cols[j]] = [cols[j], cols[i]]
    replaceRenderer({ ...table, columns: cols })
  }
  function setFilter(index: number, patch: Partial<ViewFilterDraft>) {
    const filters = draft.filters.map((f, i) => (i === index ? { ...f, ...patch } : f))
    onChange({ ...draft, filters })
  }
  function addFilter() {
    const field = filterable[0]
    if (!field) return
    onChange({ ...draft, filters: [...draft.filters, { field: field.id, op: field.capabilities.filter[0], value: null }] })
  }
  const needsValue = (op: CollectionFilterOp) => op !== 'is_null' && op !== 'is_not_null'
</script>

<div class="tint-view-settings">
  <fieldset>
    <legend>Density</legend>
    <div class="row">
      {#each ['compact', 'comfortable', 'spacious'] as const as d (d)}
        <label class="choice"><input type="radio" name="density" checked={draft.density === d} onchange={() => onChange({ ...draft, density: d })} /> {humanize(d)}</label>
      {/each}
    </div>
  </fieldset>

  {#if table}
    <fieldset>
      <legend>Table columns</legend>
      <ul class="columns">
        {#each columnFields as field (field.id)}
          {@const on = table.columns.some((c) => c.field === field.id)}
          <li>
            <label class="choice"><input type="checkbox" checked={on} onchange={(e) => toggleColumn(field.id, e.currentTarget.checked)} /> {field.label}</label>
            {#if on}
              <span class="order">
                <button type="button" aria-label={`Move ${field.label} earlier`} onclick={() => moveColumn(field.id, -1)}>↑</button>
                <button type="button" aria-label={`Move ${field.label} later`} onclick={() => moveColumn(field.id, 1)}>↓</button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if media.length}
        <label class="field">Thumbnail
          <select value={table.leading_media ?? ''} onchange={(e) => replaceRenderer({ ...table, leading_media: e.currentTarget.value || null })}>
            <option value="">None</option>
            {#each media as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
          </select>
        </label>
      {/if}
    </fieldset>
  {/if}

  {#if gallery}
    <fieldset>
      <legend>Gallery</legend>
      <label class="field">Layout
        <select value={gallery.variant} onchange={(e) => replaceRenderer({ ...gallery, variant: e.currentTarget.value as GalleryVariant })}>
          {#each ['poster', 'landscape', 'square', 'compact'] as const as v (v)}<option value={v}>{humanize(v)}</option>{/each}
        </select>
      </label>
      <label class="field">Artwork
        <select value={gallery.bindings.image ?? ''} onchange={(e) => replaceRenderer({ ...gallery, bindings: { ...gallery.bindings, image: e.currentTarget.value || null } })}>
          <option value="">None</option>
          {#each media as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
        </select>
      </label>
      <label class="field">Logo
        <select value={gallery.bindings.logo ?? ''} onchange={(e) => replaceRenderer({ ...gallery, bindings: { ...gallery.bindings, logo: e.currentTarget.value || null } })}>
          <option value="">None</option>
          {#each media as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
        </select>
      </label>
    </fieldset>
  {/if}

  <fieldset>
    <legend>Sort</legend>
    <div class="row">
      <select aria-label="Sort by" value={draft.sort[0]?.field ?? ''} onchange={(e) => onChange({ ...draft, sort: e.currentTarget.value ? [{ field: e.currentTarget.value, direction: draft.sort[0]?.direction ?? 'asc', nulls: 'last' }] : [] })}>
        <option value="">Default order</option>
        {#each sortable as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
      </select>
      {#if draft.sort[0]}
        <select aria-label="Sort direction" value={draft.sort[0].direction} onchange={(e) => onChange({ ...draft, sort: [{ ...draft.sort[0], direction: e.currentTarget.value as 'asc' | 'desc' }] })}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      {/if}
    </div>
  </fieldset>

  <fieldset>
    <legend>Filters</legend>
    {#each draft.filters as filter, index (index)}
      {@const field = byId.get(filter.field)}
      <div class="row filter">
        <select aria-label="Filter field" value={filter.field} onchange={(e) => { const f = byId.get(e.currentTarget.value); if (f) setFilter(index, { field: f.id, op: f.capabilities.filter[0], value: null }) }}>
          {#each filterable as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
        </select>
        <select aria-label="Condition" value={filter.op} onchange={(e) => setFilter(index, { op: e.currentTarget.value as CollectionFilterOp })}>
          {#each field?.capabilities.filter ?? [] as op (op)}<option value={op}>{OP_LABEL[op]}</option>{/each}
        </select>
        {#if needsValue(filter.op)}
          {#if field?.enum_values}
            <select aria-label="Value" value={String(filter.value ?? '')} onchange={(e) => setFilter(index, { value: e.currentTarget.value })}>
              <option value="" disabled>Choose…</option>
              {#each field.enum_values as v (v)}<option value={v}>{humanize(v)}</option>{/each}
            </select>
          {:else}
            <input aria-label="Value" type={field?.value_type === 'integer' || field?.value_type === 'number' ? 'number' : 'text'} value={filter.value == null ? '' : String(filter.value)}
              onchange={(e) => setFilter(index, { value: field?.value_type === 'integer' || field?.value_type === 'number' ? Number(e.currentTarget.value) : e.currentTarget.value })} />
          {/if}
        {/if}
        <button type="button" aria-label="Remove filter" onclick={() => onChange({ ...draft, filters: draft.filters.filter((_, i) => i !== index) })}>×</button>
      </div>
    {/each}
    <button type="button" class="add" disabled={!filterable.length} onclick={addFilter}>Add filter</button>
  </fieldset>

  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if onSave}
    <div class="save">
      <button type="button" disabled={saving} onclick={() => onSave?.('personal')}>Apply for me</button>
      {#if canSaveNew}<button type="button" disabled={saving} onclick={() => onSave?.('new')}>Save as new view</button>{/if}
      {#if canEditShared}<button type="button" class="primary" disabled={saving} onclick={() => onSave?.('shared')}>Update shared view</button>{/if}
    </div>
  {/if}
</div>

<style>
  .tint-view-settings { display: grid; gap: var(--tint-space-3); color: var(--tint-ink); font-size: var(--tint-font-size-sm); }
  fieldset { display: grid; gap: var(--tint-space-2); margin: 0; border: 0; padding: 0; }
  legend { margin-bottom: var(--tint-space-1); color: var(--tint-muted); font-size: var(--tint-font-size-xs); font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tint-space-2); }
  .choice { display: inline-flex; align-items: center; gap: var(--tint-space-1); cursor: pointer; }
  .columns { display: grid; gap: var(--tint-space-1); margin: 0; padding: 0; list-style: none; }
  .columns li { display: flex; align-items: center; justify-content: space-between; gap: var(--tint-space-2); }
  .order { display: inline-flex; gap: 2px; }
  .field { display: grid; gap: var(--tint-space-1); }
  select, input { min-height: 2rem; min-width: 0; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); background: var(--tint-panel); padding: 0 var(--tint-space-2); color: var(--tint-ink); font: inherit; }
  button { min-height: 2rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); background: var(--tint-panel); padding: 0 var(--tint-space-2); color: var(--tint-ink); cursor: pointer; font: inherit; }
  button:disabled { cursor: not-allowed; opacity: 0.5; }
  button:focus-visible, select:focus-visible, input:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: 2px; }
  .add { justify-self: start; }
  .save { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--tint-space-2); border-top: 1px solid var(--tint-border); padding-top: var(--tint-space-3); }
  .primary { border-color: var(--tint-accent); background: var(--tint-accent); color: var(--tint-on-accent); }
  .error { margin: 0; color: var(--tint-danger-ink); }
</style>
