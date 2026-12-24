<script lang="ts">
  import { onDestroy } from 'svelte'
  import {
    adjacentChapter, bufferedSpans, chapterIndex, chapterStops, clampPercent,
    formatTime, playbackProgress, pointerPercent, type MediaChapter,
  } from '../../../core/media/model'

  type Props = {
    value: number
    disabled?: boolean
    /** Opt into video seeking. The host keeps ownership of playback and selection. */
    timeline?: { duration: number; chapters?: readonly MediaChapter[]; buffered?: TimeRanges; source?: string }
    onScrubbingChange?: (active: boolean) => void
    onChange: (value: number) => void
    /** Commit one completed gesture; intermediate changes remain local to the host. */
    onCommit?: (value: number) => void
    'aria-label': string
    orientation?: 'horizontal' | 'vertical'
    showThumb?: boolean
    class?: string
    fillClassName?: string
    thumbClassName?: string
  }

  let {
    value, disabled = false, timeline, onScrubbingChange, onChange, onCommit, 'aria-label': ariaLabel, orientation = 'horizontal',
    showThumb = false, class: className, fillClassName, thumbClassName,
  }: Props = $props()
  const helpId = $props.id()
  let track = $state<HTMLDivElement>(null!)
  let draft = $state<number | null>(null)
  let origin = 0
  let active = false
  let pointer: number | null = null
  const held = new Set<string>()
  let safeValue = $derived(draft ?? clampPercent(value))

  let hover = $state<number | null>(null)
  let source: string | undefined
  const duration = $derived(orientation === 'horizontal' && timeline && Number.isFinite(timeline.duration)
    && timeline.duration > 0 ? timeline.duration : 0)
  const stops = $derived(chapterStops(timeline?.chapters ?? [], duration))
  const ranges = $derived(bufferedSpans(timeline?.buffered, duration))
  const preview = $derived(draft ?? hover)
  const step = $derived(duration ? Math.min(5, 500 / duration) : 5)

  function describe(percent: number) {
    const seconds = percent * duration / 100
    const chapter = stops[chapterIndex(stops, seconds)]
    return { time: formatTime(Math.round(seconds * 1000) / 1000), title: chapter?.title }
  }
  const current = $derived(describe(safeValue))
  const tip = $derived(describe(preview ?? safeValue))
  $effect(() => {
    const currentSource = timeline?.source
    if (disabled || (active && source !== currentSource)) {
      hover = null
      cancel()
    }
  })
  onDestroy(() => { if (active) onScrubbingChange?.(false) })

  function begin() {
    if (active) return
    origin = clampPercent(value)
    active = true
    draft = origin
    hover = null
    source = timeline?.source
    onScrubbingChange?.(true)
  }
  function update(next: number) { draft = clampPercent(next); onChange(draft) }
  function finish() {
    if (!active) return
    const next = draft ?? origin
    pointer = null; active = false; held.clear(); draft = null
    onScrubbingChange?.(false)
    if (!disabled && source === timeline?.source && next !== origin) onCommit?.(next)
  }
  function cancel() {
    if (!active) return
    pointer = null; active = false; held.clear(); draft = null; onScrubbingChange?.(false); onChange(origin)
  }
  function updateFromPointer(event: PointerEvent) {
    const rect = track.getBoundingClientRect()
    update(orientation === 'vertical'
      ? pointerPercent(event.clientY, rect.top, rect.height, 'vertical')
      : pointerPercent(event.clientX, rect.left, rect.width))
  }
  function onPointerDown(event: PointerEvent) {
    if (disabled || event.button !== 0 || active) return
    event.preventDefault(); track.focus(); begin()
    pointer = event.pointerId
    track.setPointerCapture(event.pointerId); updateFromPointer(event)
  }
  function onPointerMove(event: PointerEvent) {
    if (disabled) return
    if (active) {
      if (pointer === event.pointerId) updateFromPointer(event)
    } else if (duration && event.pointerType !== 'touch') {
      const rect = track.getBoundingClientRect()
      hover = pointerPercent(event.clientX, rect.left, rect.width)
    }
  }
  function endPointer(event: PointerEvent) {
    if (pointer !== event.pointerId) return
    if (event.type === 'pointerup') finish()
    else cancel()
  }
  function onKeydown(event: KeyboardEvent) {
    if (disabled) return
    if (event.key === 'Escape') {
      if (active || hover !== null) { event.preventDefault(); event.stopPropagation(); hover = null; cancel() }
      return
    }
    if (pointer !== null) return
    hover = null
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? step
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -step : 0
    if (delta) {
      event.preventDefault(); begin(); held.add(event.key); update(safeValue + delta)
    } else if (['Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
      event.preventDefault()
      if (event.repeat) return
      if (stops.length && event.key.startsWith('Page')) {
        const target = adjacentChapter(stops, safeValue * duration / 100, event.key === 'PageUp')
        if (target === undefined) return
        begin()
        update(playbackProgress(target, duration))
        finish()
        return
      }
      begin()
      update(event.key === 'Home' ? 0 : event.key === 'End' ? 100 : safeValue + (event.key === 'PageUp' ? 5 : -5))
      finish()
    }
  }

</script>

<div
  bind:this={track}
  role="slider"
  tabindex="0"
  aria-label={ariaLabel}
  aria-disabled={disabled || undefined}
  aria-orientation={orientation}
  aria-valuetext={duration ? [current.time, current.title].filter(Boolean).join(' · ') : undefined}
  aria-describedby={stops.length ? helpId : undefined}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(safeValue)}
  data-orientation={orientation}
  class:timeline={duration > 0}
  class={['tint-media-slider', className].filter(Boolean).join(' ')}
  onpointerdown={onPointerDown}
  onpointermove={onPointerMove}
  onpointerleave={() => hover = null}
  onpointerup={endPointer}
  onpointercancel={endPointer}
  onlostpointercapture={endPointer}
  onblur={cancel}
  onkeyup={(event) => { if (held.delete(event.key) && held.size === 0) finish() }}
  onkeydown={onKeydown}
>
  {#if stops.length}
    <span id={helpId} hidden>Page Up moves to the next chapter. Page Down restarts this chapter or goes back near its start.</span>
  {/if}
  {#each ranges as range}
    <span aria-hidden="true" class="buffer" style:left={range.start + '%'} style:width={range.width + '%'}></span>
  {/each}
  <span class={['fill', fillClassName].filter(Boolean).join(' ')} style={orientation === 'vertical' ? `height:${safeValue}%` : `width:${safeValue}%`}></span>
  {#each stops as chapter (chapter.start)}
    {#if chapter.start > 0}
      <span aria-hidden="true" class="marker" style:left={playbackProgress(chapter.start, duration) + '%'}></span>
    {/if}
  {/each}
  {#if duration && preview !== null}
    <span class="preview" aria-hidden="true" style:left={preview + '%'} style:transform={'translateX(-' + preview + '%)'}>
      <span>{tip.time}</span>
      {#if tip.title}<span class="chapter">{tip.title}</span>{/if}
    </span>
  {/if}
  {#if showThumb}
    <span aria-hidden="true" class={['thumb', thumbClassName].filter(Boolean).join(' ')} style={orientation === 'vertical' ? `bottom:${safeValue}%` : `left:${safeValue}%`}></span>
  {/if}
</div>

<style>
  .tint-media-slider { position: relative; width: 100%; height: .25rem; border-radius: var(--tint-radius-full); background: color-mix(in srgb, currentColor 20%, transparent); color: var(--tint-ink); cursor: pointer; outline: none; touch-action: none; }
  .tint-media-slider[data-orientation='vertical'] { width: .25rem; height: 100%; }
  .tint-media-slider:focus-visible { outline: 2px solid var(--tint-accent); outline-offset: 4px; }
  .fill { position: absolute; top: 0; left: 0; height: 100%; border-radius: inherit; background: currentColor; transition: width var(--tint-motion-base) var(--tint-ease), height var(--tint-motion-base) var(--tint-ease); }
  [data-orientation='vertical'] .fill { top: auto; bottom: 0; width: 100%; }
  .thumb { position: absolute; top: 50%; width: .375rem; height: .75rem; border-radius: var(--tint-radius-sm); background: currentColor; transform: translate(-50%, -50%); transition: left var(--tint-motion-base) var(--tint-ease), bottom var(--tint-motion-base) var(--tint-ease); pointer-events: none; }
  [data-orientation='vertical'] .thumb { top: auto; left: 50%; width: .75rem; height: .375rem; transform: translate(-50%, 50%); }
  .tint-media-slider[aria-disabled='true'] { opacity: .5; cursor: not-allowed; }
  .timeline::before { content: ''; position: absolute; inset: -.75rem 0; }
  .timeline .thumb, .timeline .fill { transition: none; }
  .buffer, .marker, .preview { position: absolute; pointer-events: none; }
  .buffer { inset-block: 0; background: color-mix(in srgb, currentColor 40%, transparent); }
  .marker { top: 50%; width: .25rem; height: .5rem; transform: translate(-50%, -50%); border-radius: var(--tint-radius-sm); background: currentColor; box-shadow: 0 0 0 1px var(--tint-chrome); }
  .preview { bottom: 3rem; backdrop-filter: blur(12px); display: flex; gap: var(--tint-space-2); align-items: baseline; width: max-content; box-sizing: border-box; max-width: min(100%, 20rem); padding: var(--tint-space-1) var(--tint-space-2); border: 1px solid var(--tint-chrome-border); border-radius: var(--tint-radius-md); color: var(--tint-chrome-ink); background: var(--tint-chrome); font-size: var(--tint-font-size-xs); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .chapter { overflow: hidden; text-overflow: ellipsis; }
  @media (prefers-reduced-motion: reduce) { .fill, .thumb { transition: none; } }
</style>
