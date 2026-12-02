<script lang="ts">
  import type { Snippet } from 'svelte'
  import MediaThumb from '../media/MediaThumb.svelte'
  import CollectionCell from './CollectionCell.svelte'
  import {
    formatScalar, humanize, isAsset, mediaSrcset, mediaUrl,
    type CollectionAction, type CollectionAsset, type CollectionEntityRef, type CollectionField,
  } from '../../../core/collection'

  type Props = {
    entity: CollectionEntityRef | null
    fields: readonly CollectionField[]
    values?: Readonly<Record<string, unknown>> | null
    /** Media associations by slot (for example poster, hero, logo). */
    media?: Readonly<Record<string, CollectionAsset>> | null
    provenance?: Readonly<Record<string, unknown>> | null
    actions?: readonly CollectionAction[]
    onAction?: (action: CollectionAction, entity: CollectionEntityRef) => void
    onClose?: () => void
    loading?: boolean
    error?: string | null
    /** Optional rich body below the properties (for example a wiki entry). */
    body?: Snippet<[CollectionEntityRef]>
    class?: string
  }
  let { entity, fields, values = null, media = null, provenance = null, actions = [], onAction, onClose, loading = false, error = null, body, class: className }: Props = $props()

  const titleField = $derived(fields.find((f) => f.semantic_role === 'core.title'))
  const title = $derived(entity && values && titleField ? formatScalar(titleField, values[titleField.id]) || entity.id : entity?.id ?? '')
  const heroSlot = $derived(media ? (media.hero ?? media.poster ?? Object.values(media)[0] ?? null) : null)
  const propertyFields = $derived(fields.filter((f) => f.value_type !== 'asset_ref' && f !== titleField && f.value_type !== 'entity_ref' && f.multiplicity !== 'many'))
  const relatedFields = $derived(fields.filter((f) => f.value_type === 'entity_ref' || (f.multiplicity === 'many' && f.value_type !== 'asset_ref')))
  const slots = $derived(media ? Object.entries(media) : [])
</script>

<aside class={['tint-entity-inspector', className].filter(Boolean).join(' ')} aria-label={entity ? `Details for ${title}` : 'Details'} aria-busy={loading || undefined}>
  {#if !entity}
    <p class="hint">Select an item to see its details.</p>
  {:else}
    <header>
      <h2>{title}</h2>
      {#if onClose}<button type="button" class="close" aria-label="Close details" onclick={() => onClose?.()}>×</button>{/if}
    </header>
    {#if error}
      <p class="error" role="alert">{error}</p>
    {:else}
      {#if heroSlot || loading}
        <div class="hero"><MediaThumb src={heroSlot ? mediaUrl(heroSlot, 640) : null} srcset={heroSlot ? mediaSrcset(heroSlot) : undefined} sizes="24rem" aspect="landscape" alt="" eager /></div>
      {/if}
      {#if actions.length && onAction}
        <div class="actions">
          {#each actions as action (action.id)}
            <button type="button" onclick={() => entity && onAction?.(action, entity)}>{action.label}</button>
          {/each}
        </div>
      {/if}
      {#if values}
        <dl class="properties">
          {#each propertyFields as field (field.id)}
            <div><dt>{field.label}</dt><dd><CollectionCell {field} value={values[field.id]} /></dd></div>
          {/each}
        </dl>
        {#if relatedFields.some((f) => (values?.[f.id] as unknown[] | undefined)?.length)}
          <section>
            <h3>Related</h3>
            <dl class="properties">
              {#each relatedFields as field (field.id)}
                <div><dt>{field.label}</dt><dd><CollectionCell {field} value={values[field.id]} maxItems={8} /></dd></div>
              {/each}
            </dl>
          </section>
        {/if}
      {:else if loading}
        <p class="hint" role="status">Loading details…</p>
      {/if}
      {#if slots.length}
        <section>
          <h3>Media</h3>
          <ul class="slots">
            {#each slots as [slot, asset] (slot)}
              <li>
                <div class="slot-thumb"><MediaThumb src={isAsset(asset) ? mediaUrl(asset, 160) : null} aspect="square" alt="" /></div>
                <span>{humanize(slot)}<small>{asset.role}{asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ''}</small></span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {#if body}{@render body(entity)}{/if}
      {#if provenance}
        <section class="provenance">
          <h3>Provenance</h3>
          <dl class="properties">
            {#each Object.entries(provenance) as [key, value] (key)}
              <div><dt>{humanize(key)}</dt><dd>{String(value)}</dd></div>
            {/each}
          </dl>
        </section>
      {/if}
    {/if}
  {/if}
</aside>

<style>
  .tint-entity-inspector { display: flex; min-width: 0; flex-direction: column; gap: var(--tint-space-3); overflow-y: auto; padding: var(--tint-space-3); color: var(--tint-ink); }
  header { display: flex; align-items: flex-start; gap: var(--tint-space-2); }
  h2 { flex: 1; margin: 0; font-size: var(--tint-font-size-lg); line-height: 1.25; }
  h3 { margin: 0 0 var(--tint-space-1); color: var(--tint-muted); font-size: var(--tint-font-size-xs); font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase; }
  .close { min-width: 2rem; min-height: 2rem; border: 0; border-radius: var(--tint-radius-sm); background: transparent; color: var(--tint-muted); cursor: pointer; font-size: 1.25rem; }
  .close:hover { background: var(--tint-surface); color: var(--tint-ink); }
  .close:focus-visible, .actions button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: 2px; }
  .hero { overflow: hidden; border-radius: var(--tint-radius-md); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--tint-space-2); }
  .actions button { min-height: 2rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); background: var(--tint-panel); padding: 0 var(--tint-space-3); color: var(--tint-ink); cursor: pointer; font: inherit; font-size: var(--tint-font-size-sm); }
  .actions button:hover { border-color: var(--tint-accent); }
  .properties { display: grid; gap: var(--tint-space-1); margin: 0; }
  .properties > div { display: grid; grid-template-columns: minmax(6rem, 38%) 1fr; gap: var(--tint-space-2); align-items: baseline; }
  dt { color: var(--tint-muted); font-size: var(--tint-font-size-sm); }
  dd { min-width: 0; margin: 0; font-size: var(--tint-font-size-sm); }
  .slots { display: grid; gap: var(--tint-space-2); margin: 0; padding: 0; list-style: none; }
  .slots li { display: flex; align-items: center; gap: var(--tint-space-2); font-size: var(--tint-font-size-sm); }
  .slot-thumb { width: 2.5rem; flex: none; overflow: hidden; border-radius: var(--tint-radius-sm); }
  small { display: block; color: var(--tint-muted); font-size: var(--tint-font-size-xs); }
  .hint { margin: var(--tint-space-4) 0; color: var(--tint-muted); font-size: var(--tint-font-size-sm); }
  .error { margin: 0; color: var(--tint-danger-ink); font-size: var(--tint-font-size-sm); }
  .provenance dd { font-family: var(--font-mono); font-size: var(--tint-font-size-xs); overflow-wrap: anywhere; }
</style>
