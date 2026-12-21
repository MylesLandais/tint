<script lang="ts">
  import { followMedia } from '../../../core/media/follow'
  import VideoPlayer from './VideoPlayer.svelte'
  import type { ComparisonView, MediaComparisonPlayerProps } from './playerTypes'

  let {
    before, after, label, view = 'compare', onViewChange, class: className, ...player
  }: MediaComparisonPlayerProps = $props()
  const id = $props.id()
  // The host may set the view; otherwise the reader's choice stays local.
  // svelte-ignore state_referenced_locally
  let current = $state<ComparisonView>(view)
  let split = $state(50)
  let options = $derived<{ id: ComparisonView; label: string }[]>([
    { id: 'before', label: before.label }, { id: 'after', label: after.label }, { id: 'compare', label: 'Compare' },
  ])
  $effect(() => { current = view })

  function choose(next: ComparisonView) {
    current = next
    onViewChange?.(next)
  }

  function follow(node: HTMLVideoElement, leader: HTMLVideoElement) {
    let release = followMedia(leader, node, { offset: before.offset })
    return {
      update(next: HTMLVideoElement) { release(); release = followMedia(next, node, { offset: before.offset }) },
      destroy: () => release(),
    }
  }
</script>

<div class={['tint-media-comparison', className].filter(Boolean).join(' ')} data-view={current}>
  <fieldset class="views">
    <legend class="visually-hidden">Version of {label}</legend>
    {#each options as option (option.id)}
      <label><input type="radio" name={`${id}-view`} value={option.id} checked={current === option.id} onchange={() => choose(option.id)} /><span>{option.label}</span></label>
    {/each}
  </fieldset>
  <VideoPlayer {...player} src={after.src} poster={after.poster} {label}>
    {#snippet stage(video)}
      {#key `${before.src}:${before.offset ?? 0}`}
        <!-- Same timeline as the main video, which owns sound and captions. -->
        <video use:follow={video} src={before.src} class="before" muted playsinline preload="auto" aria-hidden="true" tabindex="-1"
          style:clip-path={current === 'before' ? 'none' : `inset(0 ${current === 'after' ? 100 : 100 - split}% 0 0)`}></video>
      {/key}
      {#if current === 'compare'}
        <span class="divider" style:left={`${split}%`} aria-hidden="true"></span>
        <span class="side start" aria-hidden="true">{before.label}</span>
        <span class="side end" aria-hidden="true">{after.label}</span>
      {/if}
    {/snippet}
  </VideoPlayer>
  {#if current === 'compare'}
    <label class="split">
      <span class="visually-hidden">Divider between {before.label} and {after.label}</span>
      <input type="range" min="0" max="100" step="1" bind:value={split} aria-valuetext={`${split}% ${before.label}`} />
    </label>
  {/if}
</div>

<style>
  .tint-media-comparison { display: grid; gap: var(--tint-space-2); min-width: 0; }
  .views { display: inline-flex; justify-self: start; max-width: 100%; margin: 0; padding: var(--tint-space-1); border: 1px solid var(--tint-border); border-radius: var(--tint-radius-md); background: var(--tint-surface); }
  .views label { min-width: 0; cursor: pointer; }
  .views input { position: absolute; opacity: 0; pointer-events: none; }
  .views span { display: block; overflow: hidden; padding: var(--tint-space-1) var(--tint-space-3); border-radius: var(--tint-radius-sm); color: var(--tint-muted); font-size: var(--tint-font-size-sm); text-overflow: ellipsis; white-space: nowrap; }
  .views input:checked + span { background: var(--tint-panel); color: var(--tint-ink); font-weight: 600; box-shadow: 0 0 0 1px var(--tint-border); }
  .views input:focus-visible + span { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  .before { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; border-radius: inherit; pointer-events: none; }
  .divider { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--tint-chrome-ink); pointer-events: none; }
  .side { position: absolute; top: var(--tint-space-2); max-width: 45%; overflow: hidden; padding: var(--tint-space-1) var(--tint-space-2); border-radius: var(--tint-radius-sm); background: var(--tint-chrome); color: var(--tint-chrome-ink); font-size: var(--tint-font-size-xs); text-overflow: ellipsis; white-space: nowrap; pointer-events: none; }
  .start { left: var(--tint-space-2); }
  .end { right: var(--tint-space-2); }
  .split { display: block; }
  .split input { width: 100%; accent-color: var(--tint-accent); }
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
