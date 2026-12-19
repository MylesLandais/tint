<script lang="ts">
  import type { Snippet } from 'svelte'
  import { formatTime } from '../../../core/media/model'

  let { position, duration, timeline, primary, secondary, overlay = true }: {
    position: number
    duration: number
    timeline?: Snippet
    primary: Snippet
    secondary: Snippet
    overlay?: boolean
  } = $props()

  function time(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 3600) return formatTime(seconds)
    return Math.floor(seconds / 3600) + ':' + formatTime(seconds % 3600).padStart(5, '0')
  }
</script>

<div class="tint-video-controls" class:overlay>
  {#if timeline}<div class="timeline">{@render timeline()}</div>{/if}
  <div class="row">
    {@render primary()}
    {#if duration > 0}
      <span class="clock" title={time(position) + ' / ' + time(duration)}>
        {time(position)}<span class="total">{' / '}{time(duration)}</span>
      </span>
    {/if}
    <span class="space"></span>
    {@render secondary()}
  </div>
</div>

<style>
  .tint-video-controls {
    container-type: inline-size;
    color: var(--tint-chrome-ink);
    --tint-ink: var(--tint-chrome-ink);
    box-sizing: border-box;
    padding: 0 clamp(.5rem, 2%, 1.5rem) .375rem;
    background: var(--tint-chrome);
    border-end-start-radius: inherit;
    border-end-end-radius: inherit;
  }
  .overlay {
    background: linear-gradient(to top, var(--tint-chrome), color-mix(in srgb, var(--tint-chrome) 75%, transparent) 52%, transparent);
    padding-top: 2.5rem;
    pointer-events: none;
  }
  .timeline, .row { display: flex; align-items: center; pointer-events: auto; }
  .timeline { min-block-size: 1.5rem; }
  .timeline:empty { display: none; }
  .timeline :global(.tint-media-slider) { color: inherit; min-inline-size: 0; flex: 1; height: .2rem; }
  .row { gap: var(--tint-space-1); }
  .row :global(:is(.video-action, .audio-tracks, .mute-button)) {
    display: inline-grid;
    place-items: center;
    flex: none;
    inline-size: 2.5rem;
    block-size: 2.5rem;
    min-inline-size: 0;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--tint-radius-full);
    color: inherit;
    cursor: pointer;
  }
  .row :global(:is(.video-action, .audio-tracks, .mute-button) svg) { width: 1.25rem; height: 1.25rem; }
  .row :global(button:is(:hover, [aria-expanded='true'])) { background: color-mix(in srgb, currentColor 15%, transparent); }
  .row :global(button:focus-visible) { outline: 2px solid currentColor; outline-offset: -2px; }
  .row :global(button:disabled) { opacity: .5; cursor: not-allowed; }
  .clock { font-size: var(--tint-font-size-xs); font-variant-numeric: tabular-nums; white-space: nowrap; margin-inline-start: var(--tint-space-1); }
  .total { opacity: .8; }
  .space { flex: 1; }
  @container (max-width: 23rem) {
    .row { gap: 0; }
    .row :global(:is(.video-action, .audio-tracks, .mute-button)) { inline-size: 2.25rem; block-size: 2.25rem; }
    .row :global(.tint-volume .drawer) { max-height: 7rem; }
    .total { display: none; }
  }
</style>
