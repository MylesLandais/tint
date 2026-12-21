<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'
  import { stripBidi, type ChatMediaComparisonPart, type ChatVideoPart } from '../../../core/chat'
  import MediaComparisonPlayer from '../media/MediaComparisonPlayer.svelte'
  import VideoPlayer from '../media/VideoPlayer.svelte'
  import ChatPartActions from './ChatPartActions.svelte'

  let { part, onAction, class: className, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'children' | 'part'> & {
    part: ChatVideoPart | ChatMediaComparisonPart
    onAction?: (id: string) => void
  } = $props()
  let title = $derived(stripBidi(part.title))
  let shared = $derived({
    label: title, title, duration: part.duration, audioTracks: part.audioTracks, playsinline: true, preload: 'metadata' as const,
    tracks: part.captions?.map((track) => ({ ...track, kind: 'captions' as const })),
  })
</script>

<section {...rest} data-chat-part={part.type} data-status={part.status} aria-label={title} class={['chat-video', className]}>
  {#if part.type === 'video'}
    <VideoPlayer {...shared} src={part.src} poster={part.poster} />
  {:else}
    <MediaComparisonPlayer {...shared} before={part.before} after={part.after} />
  {/if}
  {#if part.details}<p class="details">{stripBidi(part.details)}</p>{/if}
  <ChatPartActions actions={part.actions ?? []} {onAction} />
</section>

<style>
  .chat-video { display: grid; min-width: 0; gap: var(--tint-space-2); }
  .details { margin: 0; color: var(--tint-muted); font-size: var(--tint-font-size-xs); }
</style>
