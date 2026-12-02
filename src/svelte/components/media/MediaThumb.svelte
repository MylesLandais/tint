<script lang="ts">
  import MediaPlaceholder from './MediaPlaceholder.svelte'
  import type { MediaState } from '../../../core/collection'

  type Aspect = 'poster' | 'landscape' | 'square' | 'auto'
  type Props = {
    /** Image URL. Absent means the slot has no media. */
    src?: string | null
    srcset?: string
    sizes?: string
    alt?: string
    aspect?: Aspect
    fit?: 'cover' | 'contain'
    /** Shown in the placeholder when there is no image or it failed. */
    label?: string
    /** Load immediately instead of when near the viewport. */
    eager?: boolean
    onStateChange?: (state: MediaState) => void
    class?: string
  }
  let { src, srcset, sizes, alt = '', aspect = 'auto', fit = 'cover', label, eager = false, onStateChange, class: className }: Props = $props()

  let failed = $state<string | null>(null)
  let loaded = $state<string | null>(null)
  let mediaState = $derived<MediaState>(!src ? 'missing' : failed === src ? 'error' : loaded === src ? 'loaded' : 'loading')
  $effect(() => { onStateChange?.(mediaState) })
</script>

<div data-tint-media-thumb="" data-state={mediaState} data-aspect={aspect} data-fit={fit} class={['tint-media-thumb', className].filter(Boolean).join(' ')}>
  {#if src && mediaState !== 'error'}
    <img
      {src}
      {srcset}
      {sizes}
      {alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onload={() => (loaded = src ?? null)}
      onerror={() => (failed = src ?? null)}
    />
  {/if}
  {#if mediaState !== 'loaded'}
    <div class="fallback" data-fallback={mediaState}>
      <MediaPlaceholder label={mediaState === 'loading' ? undefined : label} />
    </div>
  {/if}
</div>

<style>
  .tint-media-thumb { position: relative; overflow: hidden; width: 100%; background: var(--tint-surface); }
  [data-aspect='poster'] { aspect-ratio: 2 / 3; }
  [data-aspect='landscape'] { aspect-ratio: 16 / 9; }
  [data-aspect='square'] { aspect-ratio: 1; }
  [data-aspect='auto'] { height: 100%; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  [data-fit='contain'] img { object-fit: contain; }
  [data-state='loading'] img { opacity: 0; }
  .fallback { position: absolute; inset: 0; }
  [data-state='loading'] .fallback { animation: tint-thumb-pulse 1.4s ease-in-out infinite; }
  @keyframes tint-thumb-pulse { 50% { opacity: 0.55; } }
  @media (prefers-reduced-motion: reduce) { [data-state='loading'] .fallback { animation: none; } }
</style>
