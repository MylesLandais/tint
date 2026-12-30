<script lang="ts">
  import CollectionView from '../svelte/components/collection/CollectionView.svelte'
  import EntityInspector from '../svelte/components/collection/EntityInspector.svelte'
  import ViewSettings from '../svelte/components/collection/ViewSettings.svelte'
  import MediaThumb from '../svelte/components/media/MediaThumb.svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'
  import type {
    CollectionEntityRef, CollectionField, CollectionRenderer, CollectionRendererKind, CollectionRow, ViewSettingsDraft,
  } from '../core/collection'

  const caps = (sort: boolean, filter: CollectionField['capabilities']['filter']) => ({ filter, sort, group: false, edit: false })
  const fields: CollectionField[] = [
    { id: 'item.title', label: 'Title', value_type: 'text', multiplicity: 'one', enum_values: null, ref_target: null, semantic_role: 'core.title', capabilities: caps(true, ['eq', 'contains']) },
    { id: 'item.kind', label: 'Kind', value_type: 'entity_ref', multiplicity: 'many', enum_values: null, ref_target: 'Kind', semantic_role: null, capabilities: caps(false, ['contains']) },
    { id: 'item.year', label: 'Year', value_type: 'integer', multiplicity: 'optional', enum_values: null, ref_target: null, semantic_role: 'time.release', capabilities: caps(true, ['eq', 'lt', 'gt']) },
    { id: 'item.state', label: 'State', value_type: 'enum', multiplicity: 'one', enum_values: ['ready', 'pending'], ref_target: null, semantic_role: null, capabilities: caps(true, ['eq']) },
    { id: 'item.cover', label: 'Cover', value_type: 'asset_ref', multiplicity: 'optional', enum_values: null, ref_target: null, semantic_role: 'media.poster', capabilities: caps(false, ['is_null', 'is_not_null']) },
  ]
  const kind = (label: string) => [{ entity_type: 'Kind', id: `kind:${label.toLowerCase()}`, label }]
  const rows: CollectionRow[] = [
    { entity: { entity_type: 'Item', id: 'a' }, values: { 'item.title': 'Northern Lights', 'item.kind': kind('Album'), 'item.year': 2019, 'item.state': 'ready', 'item.cover': null } },
    { entity: { entity_type: 'Item', id: 'b' }, values: { 'item.title': 'Harbor Atlas', 'item.kind': kind('Illustrated reference book'), 'item.year': 2004, 'item.state': 'pending', 'item.cover': null } },
    { entity: { entity_type: 'Item', id: 'c' }, values: { 'item.title': 'Signal Path', 'item.kind': kind('Game'), 'item.year': null, 'item.state': 'ready', 'item.cover': null } },
  ]
  const initialRenderers: CollectionRenderer[] = [
    { kind: 'table', leading_media: 'item.cover', columns: [{ field: 'item.title', width: null }, { field: 'item.kind', width: null }, { field: 'item.year', width: null }, { field: 'item.state', width: null }] },
    { kind: 'gallery', variant: 'poster', fit: 'cover', bindings: { title: 'item.title', image: 'item.cover', logo: null, subtitle: ['item.kind', 'item.year'], badges: ['item.state'] } },
  ]
  let mode = $state<CollectionRendererKind>('table')
  let selected = $state<CollectionEntityRef | null>(rows[0].entity)
  let checked = $state<CollectionEntityRef[]>([])
  let draft = $state<ViewSettingsDraft>({ density: 'compact', renderers: initialRenderers, filters: [], sort: [] })
  const selectedRow = $derived(rows.find((r) => r.entity.id === selected?.id) ?? null)

  const api: ApiRow[] = [
    { prop: 'CollectionView fields / rows', type: 'CollectionField[] / CollectionRow[]', description: 'Typed field descriptors and rows keyed by a canonical entity reference. The host executes queries; rows arrive already filtered, sorted and paged.' },
    { prop: 'CollectionView renderers / mode', type: 'CollectionRenderer[] / table | gallery | graph', description: 'Configured presentations of one saved view, each with typed bindings, and the one shown.' },
    { prop: 'CollectionView selected / onSelect', type: 'CollectionEntityRef / callback', description: 'One selection shared by every renderer and the inspector; switching mode keeps it.' },
    { prop: 'CollectionView selection / onSelectionChange', type: 'CollectionEntityRef[] / callback', description: 'Checked table rows, separate from the inspected one. Checkboxes appear only when the callback is given; a checked row stays checked when it leaves the loaded page.' },
    { prop: 'CollectionView batchActions / onBatchAction', type: 'ActionDescriptor[] / callback', description: 'Actions offered for the checked rows. The host authorizes and executes them.' },
    { prop: 'CollectionView hasMore / onLoadMore / loading', type: 'boolean / callback / boolean', description: 'Host-driven paging. The gallery loads more near the end of the grid; the table offers a button.' },
    { prop: 'CollectionView graph', type: 'CollectionGraph', description: 'Bounded nodes and edges around the same entities, fetched by the host.' },
    { prop: 'CollectionView toolbar / inspector / empty', type: 'Snippet', description: 'Search and filters, the contextual pane, and the empty state.' },
    { prop: 'CollectionGallery config', type: "{ kind: 'gallery', variant, fit, bindings }", description: 'Poster, landscape, square or compact cards. The title renders once, under the image; missing artwork shows a placeholder, never the title again.' },
    { prop: 'EntityInspector entity / values / media', type: 'CollectionEntityRef / record / slot map', description: 'Properties, related entities, every media slot, provenance and actions for the selection.' },
    { prop: 'EntityInspector actions / onAction', type: 'CollectionAction[] / callback', description: 'Typed operations; the host authorizes and executes them in their owning service.' },
    { prop: 'ViewSettings draft / onChange / onSave', type: 'ViewSettingsDraft / callbacks', description: 'Columns, density, artwork bindings (only asset fields), sort (only sortable fields) and filters (only each field’s operators). onSave receives shared, new or personal.' },
    { prop: 'MediaThumb src / srcset / aspect / fit', type: 'string / string / poster | landscape | square | auto', description: 'Lazy image with loading, loaded, missing and error states; never shows a broken image.' },
  ]
  const usage = `import { CollectionView, EntityInspector, ViewSettings, mediaUrl } from '@nebula/tint/collection'

<CollectionView {fields} {rows} renderers={view.renderers} {mode} onModeChange={(m) => mode = m}
  {selected} onSelect={(e) => selected = e} hasMore={Boolean(cursor)} onLoadMore={loadMore} label="Catalog">
  {#snippet inspector()}<EntityInspector entity={selected} {fields} values={detail?.values} media={detail?.media} />{/snippet}
</CollectionView>`
</script>

<DocPage
  title="Collection"
  description="Table, gallery and graph presentations of one saved view, with a shared selection and entity inspector."
  importPath="@nebula/tint/collection"
  {usage}
  {api}
  accessibility="The table is a native table whose rows form one tab stop; the Up, Down, Home and End keys move the active row and Enter opens it. Select a title to open its inspector. In a multi-column table, drag a column edge or focus its resize handle and press Left or Right. Shift increases the step. A leading artwork action is separate and shows its label when artwork is absent. Loading and empty results have distinct messages. Gallery cards are options in a listbox with arrow-key grid navigation that follows the rendered column count. Focus rings are visible on every interactive element. Media is decorative (empty alt); the title and metadata carry the name."
>
  <section class="vocabulary" aria-labelledby="collection-vocabulary">
    <h2 id="collection-vocabulary">Vocabulary</h2>
    <dl>
      <div><dt>Ontology</dt><dd>What entities and properties mean. Owned by the domain, never by a renderer.</dd></div>
      <div><dt>Collection</dt><dd>Which entities belong to a set, under which scope (public, members, one principal).</dd></div>
      <div><dt>Projection</dt><dd>What one row represents and how each field is derived from the graph. Every field has a stable id, a value type, a multiplicity and the operations it supports.</dd></div>
      <div><dt>View</dt><dd>A saved arrangement of a collection: filters, sort, density and renderer bindings (which field fills the title, image or subtitle slot). Labels can change; bindings reference field ids.</dd></div>
      <div><dt>Attachment</dt><dd>Where a view appears (a channel, thread or page). It has its own identity, so a surface can be pointed at another view without losing its place.</dd></div>
      <div><dt>Entity reference</dt><dd>The canonical identity of a selection. It survives switching between table, gallery and graph.</dd></div>
      <div><dt>Action</dt><dd>A typed operation on a selected entity. Tint presents it; the host authorizes and executes it.</dd></div>
      <div><dt>Entity inspector</dt><dd>The contextual pane for the selection: properties, related entities, media, provenance and actions.</dd></div>
    </dl>
  </section>
  <div class="demo">
    <CollectionView {fields} {rows} renderers={draft.renderers} {mode} onModeChange={(m) => (mode = m)} {selected} onSelect={(e) => (selected = e)} selection={checked} onSelectionChange={(next) => (checked = next)} batchActions={[{ id: 'export', label: 'Export' }]} onBatchAction={() => (checked = [])} density={draft.density} total={rows.length} label="Example collection">
      {#snippet inspector()}
        <EntityInspector entity={selected} {fields} values={selectedRow?.values ?? null} provenance={{ projection: 'example.items', version: 1 }} />
      {/snippet}
    </CollectionView>
    <div class="settings">
      <ViewSettings {fields} {draft} onChange={(next) => (draft = next)} />
    </div>
    <div class="thumbs">
      <MediaThumb src={null} aspect="poster" label="No artwork" />
      <MediaThumb src="/missing-example.png" aspect="landscape" label="Unavailable" />
      <MediaThumb src={null} aspect="square" />
    </div>
  </div>
</DocPage>

<style>
  .vocabulary dl { display: grid; gap: var(--tint-space-2); margin: 0; }
  .vocabulary div { display: grid; grid-template-columns: 10rem 1fr; gap: var(--tint-space-3); }
  .vocabulary dt { font-weight: 600; }
  .vocabulary dd { margin: 0; color: var(--tint-muted); }
  .demo { display: grid; gap: var(--tint-space-4); }
  .settings { max-width: 28rem; }
  .thumbs { display: grid; grid-template-columns: repeat(3, minmax(0, 8rem)); gap: var(--tint-space-3); align-items: start; }
  @media (max-width: 40rem) { .vocabulary div { grid-template-columns: 1fr; gap: 0; } }
</style>
