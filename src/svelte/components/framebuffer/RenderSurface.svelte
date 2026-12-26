<script lang="ts">
  import { projectSurfacePoint, type RenderSurfaceInputEvent, type RenderSurfaceSource } from '../../../core/framebuffer/surface'
  import Framebuffer from './Framebuffer.svelte'

  type Props = {
    source: RenderSurfaceSource | null
    /** Enable pointer, wheel and keyboard forwarding to `onInput`. */
    interactive?: boolean
    /** Optional fallback still shown until a live MediaStream paints its first frame. */
    fallbackSrc?: string | null
    alt?: string
    ariaLabel?: string
    emptyText?: string
    onInput?: (event: RenderSurfaceInputEvent) => void
    onStatus?: (status: string) => void
    class?: string
  }

  let {
    source,
    interactive = false,
    fallbackSrc = null,
    alt = 'Live surface',
    ariaLabel = alt,
    emptyText = 'Waiting for video…',
    onInput,
    onStatus,
    class: className,
  }: Props = $props()

  let videoEl = $state<HTMLVideoElement | null>(null)
  let playing = $state(false)

  const stream = $derived(source?.kind === 'media-stream' ? source.stream : null)
  const muted = $derived(source?.kind === 'media-stream' ? (source.muted ?? true) : true)
  const stillSrc = $derived(
    !source
      ? null
      : source.kind === 'still'
        ? source.src
        : source.kind === 'media-stream'
          ? (source.fallbackImage ?? fallbackSrc)
          : null,
  )

  $effect(() => {
    const el = videoEl
    const activeStream = stream
    playing = false
    if (!el) return
    el.srcObject = activeStream
    if (activeStream) void Promise.resolve(el.play?.()).catch(() => {})
    return () => {
      try { el.pause?.() } catch {}
      el.srcObject = null
    }
  })

  function point(event: MouseEvent) {
    if (!videoEl || (!playing && (!videoEl.videoWidth || !videoEl.videoHeight))) return null
    return projectSurfacePoint(
      videoEl.getBoundingClientRect(),
      videoEl.videoWidth || 1280,
      videoEl.videoHeight || 720,
      event.clientX,
      event.clientY,
    )
  }

  function emitMouse(type: 'mousedown' | 'mouseup' | 'mousemove', event: MouseEvent) {
    if (!interactive || !onInput) return
    if (type === 'mousedown') videoEl?.focus({ preventScroll: true })
    const pt = point(event)
    if (!pt) return
    onInput({
      type, x: pt.x, y: pt.y, button: event.button, buttons: event.buttons,
      shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey,
    })
  }

  function emitWheel(event: WheelEvent) {
    if (!interactive || !onInput) return
    event.preventDefault()
    const pt = point(event)
    if (!pt) return
    onInput({ type: 'wheel', x: pt.x, y: pt.y, dx: event.deltaX, dy: event.deltaY })
  }

  function emitKey(type: 'keydown' | 'keyup', event: KeyboardEvent) {
    if (!interactive || !onInput) return
    if (type === 'keydown' && event.key === 'Escape' && event.shiftKey) {
      event.preventDefault()
      onInput({ type: 'release_keys' })
      videoEl?.blur()
      return
    }
    event.preventDefault()
    onInput({
      type, key: event.key, code: event.code, keyCode: event.keyCode, which: event.which,
      shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey,
      repeat: event.repeat,
    })
  }
</script>

<div data-tint-render-surface="" class={['tint-render-surface', className].filter(Boolean).join(' ')}>
  {#if source?.kind === 'framebuffer'}
    <Framebuffer
      url={source.url}
      accountId={source.accountId}
      encoding={source.encoding}
      mode={source.mode}
      connect={source.connect}
      {onStatus}
      showStatus={false}
    />
  {:else}
    {#if stillSrc && !(stream && playing)}
      <img src={stillSrc} alt={source?.kind === 'still' ? (source.alt ?? alt) : alt} />
    {:else if !stream}
      <p role="status">{emptyText}</p>
    {/if}
    {#if stream}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <video
        bind:this={videoEl}
        autoplay
        playsinline
        {muted}
        tabindex={interactive ? 0 : -1}
        class:waiting={!playing}
        onplaying={() => { playing = true }}
        onended={() => { playing = false }}
        onemptied={() => { playing = false }}
        aria-label={ariaLabel}
        onmousedown={(e) => emitMouse('mousedown', e)}
        onmouseup={(e) => emitMouse('mouseup', e)}
        onmousemove={(e) => emitMouse('mousemove', e)}
        onwheel={emitWheel}
        oncontextmenu={(e) => { if (interactive) e.preventDefault() }}
        onkeydown={(e) => emitKey('keydown', e)}
        onkeyup={(e) => emitKey('keyup', e)}
        onblur={() => { if (interactive) onInput?.({ type: 'release_keys' }) }}
      ></video>
    {/if}
  {/if}
</div>

<style>
  .tint-render-surface { position: relative; min-height: 0; width: 100%; height: 100%; display: grid; background: var(--tint-bg); }
  img, video { grid-area: 1 / 1; width: 100%; height: 100%; min-height: 0; object-fit: contain; background: var(--tint-bg); outline: none; }
  video.waiting { opacity: 0; }
  video:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: -2px; }
  p[role] { place-self: center; margin: 0; padding: var(--tint-space-3); color: var(--tint-muted); }
</style>
