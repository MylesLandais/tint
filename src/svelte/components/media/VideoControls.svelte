<script lang="ts">
  import { tick, type Snippet } from 'svelte'
  import { ChevronUp, SkipBack, SkipForward } from '@lucide/svelte'
  import { adjacentChapter, chapterIndex, chapterStops, formatTime, type MediaChapter } from '../../../core/media/model'

  let { position, duration, title, timeline, leading, primary, secondary, compact = false, overlay = true,
    chapters, source, disabled = false, onSeek, onBrowseChange, shortcuts = false }: {
    position: number
    duration: number
    title?: string
    timeline?: Snippet
    leading?: Snippet
    primary: Snippet
    secondary: Snippet
    compact?: boolean
    overlay?: boolean
    chapters?: readonly MediaChapter[]
    source?: string
    disabled?: boolean
    onSeek?: (seconds: number) => void
    onBrowseChange?: (open: boolean) => void
    shortcuts?: boolean
  } = $props()

  function time(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 3600) return formatTime(seconds)
    return Math.floor(seconds / 3600) + ':' + formatTime(seconds % 3600).padStart(5, '0')
  }

  const stops = $derived(chapterStops(chapters ?? [], duration))
  const hasChapters = $derived(Boolean(onSeek && stops.length))
  const active = $derived(chapterIndex(stops, position))
  const next = $derived(adjacentChapter(stops, position, true))
  const previous = $derived(adjacentChapter(stops, position, false))
  const targets = $derived(hasChapters ? stops : shortcuts && onSeek && duration > 0
    ? [{ start: 0, title: 'Start' }, ...(position + 90 < duration ? [{ start: position + 90, title: 'Forward 90 seconds' }] : [])] : [])
  let browsing = $state(false)
  let trigger = $state<HTMLButtonElement>()
  let strip = $state<HTMLDivElement>()
  const stripId = $props.id()
  const label = $derived(hasChapters ? 'Chapters' : 'Jump to')

  function focusChapter(index: number) {
    const item = strip?.querySelectorAll('button')[index]
    item?.focus({ preventScroll: true })
    item?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }
  function close(restore = false) {
    if (!browsing) return
    browsing = false
    onBrowseChange?.(false)
    if (restore) trigger?.focus({ preventScroll: true })
  }
  function toggle() {
    if (disabled) return
    if (browsing) return close(true)
    query = ''
    browsing = true
    onBrowseChange?.(true)
    void tick().then(() => focusChapter(Math.max(0, active)))
  }
  function jump(seconds: number | undefined) {
    if (disabled || seconds === undefined || seconds < 0 || seconds >= duration) return
    close(true)
    onSeek?.(seconds)
  }
  let query = ''
  let typedAt = 0
  function navigate(event: KeyboardEvent, index: number) {
    const last = targets.length - 1
    let destination = index
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'ArrowRight') destination = Math.min(index + 1, last)
    else if (event.key === 'ArrowLeft') destination = Math.max(index - 1, 0)
    else if (event.key === 'Home') destination = 0
    else if (event.key === 'End') destination = last
    else if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      query = (event.timeStamp - typedAt < 800 ? query : '') + event.key.toLowerCase()
      typedAt = event.timeStamp
      destination = targets.findIndex(c => c.title.toLowerCase().includes(query))
    } else return
    event.preventDefault()
    if (destination >= 0) focusChapter(destination)
  }
  $effect(() => {
    if (!browsing) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !strip?.contains(event.target) && !trigger?.contains(event.target)) close()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
    }
  })
  // A new playback instance must never inherit the old strip.
  let lastSource: string | undefined
  $effect(() => {
    if (lastSource !== source || disabled || !targets.length) close()
    lastSource = source
  })
</script>

{#snippet details()}
  {#if title}<span class="title">{title}</span>{/if}
  {#if duration > 0}
    <span class="clock" title={time(position) + ' / ' + time(duration)}>
      {time(position)}<span class="total">{' / '}{time(duration)}</span>
    </span>
  {/if}
{/snippet}

<div class="tint-video-controls" class:overlay class:compact>
  {#if browsing && targets.length}
    <div class="chapters" role="group" aria-label={label} id={stripId} bind:this={strip}>
      {#each targets as chapter, index (index)}
        <button type="button" aria-current={hasChapters && active === index ? 'true' : undefined}
          title={chapter.title} {disabled} onkeydown={(e) => navigate(e, index)} onclick={() => jump(chapter.start)}>
          <span>{time(chapter.start)}</span>
          <strong>{chapter.title}</strong>
        </button>
      {/each}
    </div>
  {/if}
  {#if timeline}<div class="timeline">{@render timeline()}</div>{/if}
  <div class="row">
    <div class="leading">
      {@render leading?.()}
      {#if targets.length}
        <button class="browse" type="button" bind:this={trigger} title={label}
          aria-expanded={browsing} aria-controls={browsing ? stripId : undefined} aria-disabled={disabled} onclick={toggle}>
          <span class="sr-only">{label}</span>
          <span class="details">{@render details()}</span>
          <ChevronUp size={14} aria-hidden="true" />
        </button>
      {:else}
        <span class="details">{@render details()}</span>
      {/if}
    </div>
    <div class="center">
      {#if hasChapters}
        <button class="video-action" type="button" aria-label="Previous chapter" title="Previous chapter"
          aria-disabled={disabled} onclick={() => jump(previous)}><SkipBack aria-hidden="true" fill="currentColor" /></button>
      {/if}
      <div class="play">{@render primary()}</div>
      {#if hasChapters}
        <button class="video-action" type="button" aria-label="Next chapter" title="Next chapter"
          aria-disabled={disabled || next === undefined} onclick={() => jump(next)}><SkipForward aria-hidden="true" fill="currentColor" /></button>
      {/if}
    </div>
    <div class="tools">{@render secondary()}</div>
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
  .row :global(button:is(:disabled, [aria-disabled='true'])) { opacity: .5; cursor: not-allowed; }
  .clock { font-size: var(--tint-font-size-xs); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .total { opacity: .8; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); }
  .leading, .center, .tools, .play, .browse { display: flex; align-items: center; gap: var(--tint-space-1); }
  .tools { justify-content: flex-end; }
  .details { display: grid; min-inline-size: 0; text-align: start; }
  .title, .chapters strong { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: var(--tint-font-size-sm); font-weight: 500; }
  .browse, .chapters button {
    min-inline-size: 0; border: none; background: transparent; color: inherit; cursor: pointer;
    font: inherit; text-align: start; padding: var(--tint-space-1); border-radius: var(--tint-radius-sm);
  }
  .sr-only { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .timeline :global(.tint-media-slider .fill), .timeline :global(.tint-media-slider .thumb) { background: color-mix(in srgb, var(--tint-accent) 78%, var(--tint-chrome-ink)); }
  .browse { min-block-size: 2.5rem; }
  .browse :global(svg) { flex: none; }
  .browse[aria-expanded=true] :global(svg) { transform: rotate(180deg); }
  .row .play :global(.video-action) { color: var(--tint-chrome); background: var(--tint-chrome-ink); }
  .row .play :global(.video-action:hover) { background: color-mix(in srgb, var(--tint-chrome-ink) 80%, var(--tint-accent)); }
  .center :global(button svg) { width: 1rem; height: 1rem; }
  .chapters {
    display: flex; gap: var(--tint-space-1); padding: var(--tint-space-1);
    background: var(--tint-chrome); backdrop-filter: blur(1rem); border-radius: var(--tint-radius-lg);
    overflow-x: auto; scrollbar-width: thin; pointer-events: auto; overscroll-behavior-inline: contain;
  }
  .chapters button { flex: 1 0 8rem; max-inline-size: 15rem; display: grid; padding: var(--tint-space-2); }
  .chapters button span { font-size: var(--tint-font-size-xs); font-variant-numeric: tabular-nums; }
  .chapters button:is(:hover,:focus-visible) { background: color-mix(in srgb, currentColor 15%, transparent); }
  .chapters button[aria-current] { background: var(--tint-chrome-ink); color: var(--tint-chrome); }
  .chapters button:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
  @container (max-width: 32rem) {
    .title, .total { display: none; }
    .leading, .center, .tools { gap: 0; }
  }
  @container (max-width: 23rem) {
    .row :global(:is(.video-action, .audio-tracks, .mute-button)) { inline-size: min(2.25rem, 11cqi); block-size: 2.25rem; }
    .row :global(.tint-volume .drawer) { max-height: 7rem; left: 1.5rem; }
    .browse { padding-inline: 0; gap: 0; }
    .clock { font-size: .6875rem; }
    .browse .clock { overflow: hidden; text-overflow: ellipsis; }
    .row :global(.video-action svg) { width: 1rem; height: 1rem; }
  }
  .compact.overlay { padding-top: 1.875rem; }
  .compact .timeline:not(:empty) { min-block-size: 1rem; }
  .compact :is(.leading, .center, .tools) { gap: 0; }
  .compact .row :global(:is(.video-action, .audio-tracks, .mute-button) svg) { width: 1rem; height: 1rem; }
  .compact .title { font-size: var(--tint-font-size-xs); }
  @media (pointer: fine) {
    .compact .row :global(:is(.video-action, .audio-tracks, .mute-button)) { inline-size: min(2rem, 10cqi); block-size: 2rem; }
    .compact .browse { min-block-size: 2rem; padding-block: 0; }
  }
  @container (max-width: 30rem) {
    /* Reserve space for three transport actions and four tools on either side. */
    .compact .row :global(:is(.video-action, .audio-tracks, .mute-button)) { inline-size: clamp(1.5rem, 9cqi, 2.25rem); }
  }
</style>
