<script lang="ts">
  import { tick } from 'svelte'
  import MediaThumb from '../media/MediaThumb.svelte'
  import CollectionCell from './CollectionCell.svelte'
  import {
    aspectOf, entityKey, formatScalar, formatValue, gridStep, isAsset, justifiedStep, justify, mediaSrcset, mediaUrl, sameEntity,
    type CollectionEntityRef, type JustifiedBox, type CollectionField, type CollectionRenderer, type CollectionRow,
  } from '../../../core/collection'

  type GalleryConfig = Extract<CollectionRenderer, { kind: 'gallery' }>
  type Props = {
    rows: readonly CollectionRow[]
    fields: readonly CollectionField[]
    config: GalleryConfig
    selected?: CollectionEntityRef | null
    onSelect?: (entity: CollectionEntityRef) => void
    /** Accessible name of the grid. */
    label?: string
    hasMore?: boolean
    loading?: boolean
    onLoadMore?: () => void
    class?: string
  }
  let { rows, fields, config, selected = null, onSelect, label = 'Gallery', hasMore = false, loading = false, onLoadMore, class: className }: Props = $props()

  const MIN_WIDTH = { poster: 9.5, landscape: 15, square: 10, compact: 13, justified: 12 } as const
  const ASPECT = { poster: 'poster', landscape: 'landscape', square: 'square', compact: 'square', justified: 'auto' } as const
  /** Justified rows: preferred height and gap, in pixels. */
  const ROW_HEIGHT = 180
  const ROW_GAP = 8
  let grid = $state<HTMLDivElement | null>(null)
  let sentinel = $state<HTMLDivElement | null>(null)
  let columns = $state(1)
  let width = $state(0)

  const byId = $derived(new Map(fields.map((f) => [f.id, f])))
  const titleField = $derived(byId.get(config.bindings.title))
  const subtitleFields = $derived(config.bindings.subtitle.map((id) => byId.get(id)).filter((f): f is CollectionField => Boolean(f)))
  const badgeFields = $derived(config.bindings.badges.map((id) => byId.get(id)).filter((f): f is CollectionField => Boolean(f)))
  const titleOf = (row: CollectionRow) => (titleField ? formatScalar(titleField, row.values[titleField.id]) : '') || row.entity.id
  const subtitleOf = (row: CollectionRow) => subtitleFields.map((f) => formatValue(f, row.values[f.id])).filter(Boolean).join(' · ')
  const imageOf = (row: CollectionRow) => {
    const v = config.bindings.image ? row.values[config.bindings.image] : null
    return isAsset(v) ? v : null
  }
  const logoOf = (row: CollectionRow) => {
    const v = config.bindings.logo ? row.values[config.bindings.logo] : null
    return isAsset(v) ? v : null
  }
  const anchorIndex = $derived(Math.max(0, rows.findIndex((r) => sameEntity(r.entity, selected))))
  const justified = $derived(config.variant === 'justified')
  // Each card keeps its image's aspect ratio; rows without an image are square.
  // Until the container is measured the layout assumes a typical width.
  // Without an image size (no artwork yet), fields with the media.width and
  // media.height roles give the item's own shape.
  const sizeFields = $derived({
    width: fields.find((f) => f.semantic_role === 'media.width'),
    height: fields.find((f) => f.semantic_role === 'media.height'),
  })
  const numberOf = (row: CollectionRow, field: CollectionField | undefined) => {
    const v = field ? row.values[field.id] : null
    return typeof v === 'number' ? v : null
  }
  const aspectOfRow = (row: CollectionRow) => {
    const image = imageOf(row)
    return image?.width && image.height
      ? aspectOf(image.width, image.height)
      : aspectOf(numberOf(row, sizeFields.width), numberOf(row, sizeFields.height))
  }
  const layout = $derived(justified
    ? justify(rows.map(aspectOfRow), { width: width || 960, targetHeight: ROW_HEIGHT, gap: ROW_GAP })
    : [])

  $effect(() => {
    if (!grid || justified) return
    const measure = () => {
      const template = getComputedStyle(grid!).gridTemplateColumns
      columns = Math.max(1, template.split(' ').filter(Boolean).length)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    return () => observer.disconnect()
  })

  $effect(() => {
    if (!sentinel || !hasMore || !onLoadMore || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !loading) onLoadMore?.()
    }, { rootMargin: '600px 0px' })
    observer.observe(sentinel)
    return () => observer.disconnect()
  })

  function keydown(event: KeyboardEvent, index: number) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect?.(rows[index].entity)
      return
    }
    const next = justified ? justifiedStep(layout, index, event.key, ROW_GAP) : gridStep(index, rows.length, columns, event.key)
    if (next === null) return
    event.preventDefault()
    onSelect?.(rows[next].entity)
    void tick().then(() => grid?.querySelectorAll<HTMLElement>('[data-card]')[next]?.focus())
  }
</script>

{#snippet card(row: CollectionRow, index: number, box: JustifiedBox | null)}
  {@const image = imageOf(row)}
  {@const logo = logoOf(row)}
  {@const title = titleOf(row)}
  {@const isSelected = sameEntity(row.entity, selected)}
  <div
    data-card=""
    role="option"
    aria-selected={isSelected}
    tabindex={index === anchorIndex ? 0 : -1}
    class="card"
    style:width={box ? `${box.width}px` : undefined}
    onclick={() => onSelect?.(row.entity)}
    onkeydown={(event) => keydown(event, index)}
  >
    <div class="media" style:height={box ? `${box.height}px` : undefined}>
      <MediaThumb
        src={image ? mediaUrl(image, box ? (box.width > 320 ? 640 : 320) : config.variant === 'landscape' ? 640 : 320) : null}
        srcset={image ? mediaSrcset(image) : undefined}
        sizes={box ? `${box.width}px` : `${MIN_WIDTH[config.variant] * 1.4}rem`}
        aspect={ASPECT[config.variant]}
        fit={config.fit}
        alt=""
      />
      {#if logo && config.variant !== 'compact'}
        <img class="logo" src={mediaUrl(logo, 320)} alt="" loading="lazy" decoding="async" />
      {/if}
      {#if badgeFields.length}
        <div class="badges">
          {#each badgeFields as field (field.id)}<CollectionCell {field} value={row.values[field.id]} maxItems={1} />{/each}
        </div>
      {/if}
    </div>
    <div class="meta">
      <span class="title" {title}>{title}</span>
      {#if subtitleOf(row)}<span class="subtitle">{subtitleOf(row)}</span>{/if}
    </div>
  </div>
{/snippet}

<div class={['tint-collection-gallery', className].filter(Boolean).join(' ')} data-variant={config.variant} bind:clientWidth={width}>
  {#if justified}
    <div bind:this={grid} class="rows" role="listbox" aria-label={label} aria-busy={loading || undefined} style:--row-gap={`${ROW_GAP}px`}>
      {#each layout as line, n (n)}
        <div class="row" role="presentation">
          {#each line.boxes as box (entityKey(rows[box.index].entity))}{@render card(rows[box.index], box.index, box)}{/each}
        </div>
      {/each}
    </div>
  {:else}
    <div
      bind:this={grid}
      class="grid"
      role="listbox"
      aria-label={label}
      aria-busy={loading || undefined}
      style:--card-min={`${MIN_WIDTH[config.variant]}rem`}
    >
      {#each rows as row, index (entityKey(row.entity))}{@render card(row, index, null)}{/each}
    </div>
  {/if}
  {#if hasMore}<div bind:this={sentinel} class="sentinel" aria-hidden="true"></div>{/if}
  {#if loading}<p class="status" role="status">Loading more…</p>{/if}
</div>

<style>
  .tint-collection-gallery { container-type: inline-size; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(var(--card-min), 100%), 1fr)); gap: var(--tint-space-3); }
  [data-variant='compact'] .grid { gap: var(--tint-space-2); }
  .card { display: flex; min-width: 0; flex-direction: column; gap: var(--tint-space-1); border-radius: var(--tint-radius-lg); padding: var(--tint-space-1); cursor: pointer; outline: none; }
  .card:hover { background: var(--tint-surface); }
  .card[aria-selected='true'] { background: var(--tint-accent-soft); box-shadow: inset 0 0 0 1px var(--tint-accent); }
  .card:focus-visible { box-shadow: 0 0 0 var(--tint-focus-width) var(--tint-focus); }
  .media { position: relative; overflow: hidden; border-radius: var(--tint-radius-md); }
  .logo { position: absolute; right: 8%; bottom: 8%; left: 8%; max-height: 38%; margin: 0 auto; object-fit: contain; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 45%)); pointer-events: none; }
  .badges { position: absolute; top: var(--tint-space-1); right: var(--tint-space-1); display: flex; gap: var(--tint-space-1); }
  .badges :global(.badge) { background: var(--tint-panel); }
  .meta { display: flex; min-width: 0; flex-direction: column; padding: 0 var(--tint-space-1) var(--tint-space-1); }
  .title { overflow: hidden; color: var(--tint-ink); font-size: var(--tint-font-size-sm); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
  .subtitle { overflow: hidden; color: var(--tint-muted); font-size: var(--tint-font-size-xs); text-overflow: ellipsis; white-space: nowrap; }
  [data-variant='compact'] .card { flex-direction: row; align-items: center; }
  [data-variant='compact'] .media { width: 3rem; flex: none; }
  .rows { display: flex; flex-direction: column; gap: var(--row-gap); }
  .row { display: flex; gap: var(--row-gap); }
  [data-variant='justified'] .card { flex: none; padding: 0; }
  [data-variant='justified'] .meta { padding: 0 var(--tint-space-1); }
  .sentinel { height: 1px; }
  .status { margin: var(--tint-space-3) 0; color: var(--tint-muted); font-size: var(--tint-font-size-sm); text-align: center; }
</style>
