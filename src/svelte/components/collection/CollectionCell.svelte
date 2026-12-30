<script lang="ts">
  import MediaThumb from '../media/MediaThumb.svelte'
  import { formatScalar, isAsset, isRef, mediaSrcset, mediaUrl, valuesOf, type CollectionField } from '../../../core/collection'

  type Props = {
    field: CollectionField
    value: unknown
    /** Most items shown for a many-valued field before "+N". */
    maxItems?: number
    /** Width hint for an asset value, in CSS pixels. */
    mediaWidth?: number
  }
  let { field, value, maxItems = 2, mediaWidth = 48 }: Props = $props()
  let items = $derived(valuesOf(value))
  let shown = $derived(items.slice(0, maxItems))
</script>

{#if field.value_type === 'asset_ref'}
  {@const asset = isAsset(value) ? value : null}
  <span class="thumb" style:width={`${mediaWidth}px`}>
    <MediaThumb
      src={asset ? mediaUrl(asset, 160) : null}
      srcset={asset ? mediaSrcset(asset) : undefined}
      sizes={`${mediaWidth}px`}
      aspect="square"
      alt=""
    />
  </span>
{:else if items.length === 0}
  <span class="empty"><span aria-hidden="true">—</span><span class="sr-only">No {field.label.toLowerCase()}</span></span>
{:else if field.value_type === 'enum'}
  {#each shown as item, i (i)}<span class="badge" data-value={String(item)}>{formatScalar(field, item)}</span>{/each}
{:else if field.multiplicity === 'many' || isRef(items[0])}
  <span class="chips">
    {#each shown as item, i (i)}<span class="chip" title={formatScalar(field, item)}>{formatScalar(field, item)}</span>{/each}
    {#if items.length > shown.length}<span class="more">+{items.length - shown.length}</span>{/if}
  </span>
{:else if field.value_type === 'boolean'}
  <span class="flag" data-on={Boolean(items[0]) || undefined}>{formatScalar(field, items[0])}</span>
{:else}
  <span class="text" class:num={field.value_type === 'number' || field.value_type === 'integer'} title={formatScalar(field, items[0])}>{formatScalar(field, items[0])}</span>
{/if}

<style>
  .thumb { display: inline-block; flex: none; overflow: hidden; border-radius: var(--tint-radius-sm); }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
  .empty { position: relative; color: var(--tint-muted); }
  .text { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .num { font-variant-numeric: tabular-nums; }
  .chips { display: inline-flex; flex-wrap: wrap; min-width: 0; align-items: center; gap: var(--tint-space-1); }
  .chip { min-width: 0; max-width: min(12rem, 40cqi); border-radius: var(--tint-radius-sm); background: var(--tint-surface); padding: 0 var(--tint-space-1); overflow-wrap: anywhere; white-space: normal; }
  .more { color: var(--tint-muted); font-size: var(--tint-font-size-xs); }
  .badge { display: inline-block; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); padding: 0 var(--tint-space-2); color: var(--tint-ink); font-size: var(--tint-font-size-xs); white-space: nowrap; }
  .flag { color: var(--tint-muted); }
  .flag[data-on] { color: var(--tint-ink); }
</style>
