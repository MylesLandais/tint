<script lang="ts">
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import { untrack, type Snippet } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import {
    AVATAR_CROSSFADE_SECONDS, createAvatarDirector, reduceAvatarDirector,
    type AvatarClip, type AvatarDirectorEffect, type AvatarDirectorEvent, type AvatarMood, type AvatarPerformance,
    type AvatarStageStatus,
  } from '../../../core/avatar'
  import Button from '../button/Button.svelte'
  import type { AvatarEngine, AvatarFraming, AvatarInspection, AvatarModelInfo } from './engine'

  type Props = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
    /** VRM model URL; `null` shows the empty state. */
    modelUrl: string | null
    /** Lowercase hex SHA-256 of the model bytes, when known. */
    modelSha256?: string
    /** Who the avatar is, used in its accessible name and announcements ("Maya waves"). */
    subject: string
    /** Clips this stage may play. */
    clips?: readonly AvatarClip[]
    /** Catalog id of the clip that loops underneath performances. */
    idle?: string | null
    /**
     * The newest performance request. Each distinct `id` plays once. Pass only
     * requests made while the stage is mounted (live events), not history, or
     * opening a conversation replays its last motion.
     */
    performance?: AvatarPerformance | null
    /** `portrait` frames head and shoulders; `full` frames the whole body. */
    framing?: AvatarFraming
    /** Let the user orbit and zoom the camera. */
    interactive?: boolean
    /** Facial mood held until it changes; `neutral` shows none. Models lacking a mood fall back or stay neutral. */
    mood?: AvatarMood
    /** Strength of `mood`, 0 to 1. */
    moodIntensity?: number
    /**
     * The element playing this avatar's speech. Its sound drives the mouth.
     * The host owns the element and its playback; hiding or remounting the
     * stage never stops it. Wrap it once with `speechTap` before first play.
     */
    speech?: HTMLMediaElement | null
    /**
     * Developer inspection (Character Studio): wireframe, skeleton, spring and
     * collider overlays, pinned expression weights and spring response.
     * Leave unset in product surfaces.
     */
    inspection?: AvatarInspection
    /** The loaded model's expressions and spring groups, for inspection tools. */
    onModelInfo?: (info: AvatarModelInfo) => void
    /** Height of the stage; any CSS length. */
    height?: string
    onStatusChange?: (status: AvatarStageStatus) => void
    /** A performance finished playing, or was announced without motion. */
    onPerformanceEnd?: (performance: string) => void
    /** Optional overlay content, such as host controls. */
    children?: Snippet
  }

  let {
    modelUrl, modelSha256, subject, clips = [], idle = null, performance = null, framing = 'portrait',
    mood = 'neutral', moodIntensity = 1, speech = null, interactive = false, height = '18rem', inspection, onModelInfo, onStatusChange, onPerformanceEnd, children, class: className, ...rest
  }: Props = $props()

  let canvas = $state<HTMLCanvasElement | undefined>()
  // An opaque renderer instance: raw, never proxied.
  let engine = $state.raw<AvatarEngine | null>(null)
  // The model the current engine has (or is) loading, so identical requests are skipped.
  let loaded: { engine: AvatarEngine; key: string } | null = null
  let status = $state<AvatarStageStatus>({ kind: 'empty' })
  let announcement = $state('')
  let paused = $state(false)
  let reducedMotion = $state(false)
  let director = createAvatarDirector()
  const catalog = $derived(new Map(clips.map((clip) => [clip.id, clip])))

  // Reporting status must not make the calling effect depend on the callback.
  function setStatus(next: AvatarStageStatus) {
    status = next
    untrack(() => onStatusChange?.(next))
  }

  function apply(effects: AvatarDirectorEffect[]) {
    for (const effect of effects) {
      if (effect.type === 'announce') {
        // Re-set so repeated identical announcements are still read.
        announcement = ''
        queueMicrotask(() => { announcement = `${effect.text}.` })
        if (director.reducedMotion) {
          const performance = director.seen.at(-1)
          if (performance) onPerformanceEnd?.(performance)
        }
      } else if (effect.type === 'play') {
        const clip = catalog.get(effect.clip)
        if (clip && engine) {
          void engine.play(clip, effect.loop, effect.fadeSeconds).then(
            () => { if (status.kind === 'ready') setStatus({ kind: 'ready', playing: effect.loop ? null : effect.clip }) },
            (error: unknown) => {
              // A clip that cannot load must not leave the stage stuck mid-performance.
              announcement = error instanceof Error ? error.message : String(error)
              if (!effect.loop && director.playing?.performance) dispatch({ type: 'finished', performance: director.playing.performance })
            },
          )
        }
      } else if (effect.type === 'rest') {
        engine?.rest(AVATAR_CROSSFADE_SECONDS)
        if (status.kind === 'ready') setStatus({ kind: 'ready', playing: null })
      } else if (effect.type === 'reject') {
        onPerformanceEnd?.(effect.performance)
      }
    }
  }

  // Effects call dispatch inside untrack: it reads engine, status and the
  // catalog, which must not become dependencies of the calling effect.
  function dispatch(event: AvatarDirectorEvent) {
    untrack(() => dispatchNow(event))
  }

  function dispatchNow(event: AvatarDirectorEvent) {
    const finished = event.type === 'finished' ? event.performance : null
    const result = reduceAvatarDirector(director, event, catalog, subject)
    const changed = result.state !== director
    director = result.state
    if (finished && changed) onPerformanceEnd?.(finished)
    apply(result.effects)
  }

  // Reduced motion follows the operating system preference.
  $effect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      reducedMotion = query.matches
      dispatch({ type: 'setReducedMotion', value: query.matches })
    }
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  })

  // Mount the renderer once a canvas exists. three.js loads only here.
  $effect(() => {
    const target = canvas
    if (!target) return
    let disposed = false
    let created: AvatarEngine | null = null
    void import('./engine').then(({ AvatarEngine }) => {
      if (disposed) return
      try {
        created = new AvatarEngine(target)
      } catch (error) {
        setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'This browser cannot render 3D.' })
        return
      }
      created.onFinished = (clip) => {
        const playing = director.playing
        if (playing?.performance && playing.clip === clip) dispatch({ type: 'finished', performance: playing.performance })
      }
      created.onModelInfo = (info) => onModelInfo?.(info)
      engine = created
    })
    return () => {
      disposed = true
      created?.dispose()
      engine = null
    }
  })

  $effect(() => { engine?.setFraming(framing) })
  $effect(() => { engine?.setInteractive(interactive) })
  $effect(() => { engine?.setPaused(paused) })
  $effect(() => { engine?.setMood(mood, moodIntensity) })
  $effect(() => { engine?.setSpeech(speech) })
  $effect(() => { engine?.setReducedMotion(reducedMotion) })
  $effect(() => { engine?.setInspection(inspection ?? {}) })

  // Load the model whenever its URL changes.
  $effect(() => {
    const current = engine
    const url = modelUrl
    const sha = modelSha256
    if (!current) return
    if (!url) { loaded = null; setStatus({ kind: 'empty' }); return }
    const key = `${url}#${sha ?? ''}`
    if (loaded?.engine === current && loaded.key === key) return
    const request = { engine: current, key }
    loaded = request
    // A newer model request (or engine) supersedes this one when it resolves.
    const stale = () => loaded !== request
    setStatus({ kind: 'loading' })
    current.loadModel(url, sha).then(
      () => {
        if (stale()) return
        setStatus({ kind: 'ready', playing: null })
        director = { ...createAvatarDirector(director.reducedMotion), seen: director.seen }
        untrack(() => {
          for (const clip of clips) if (clip.id === idle || clip.kind !== 'idle') current.preload(clip)
          dispatch({ type: 'setIdle', clip: idle })
        })
      },
      (error: unknown) => {
        if (stale()) return
        loaded = null
        setStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      },
    )

  })

  // Idle changes after the model is ready.
  $effect(() => {
    const clip = idle
    if (status.kind === 'ready') dispatch({ type: 'setIdle', clip })
  })

  // Each new performance request.
  $effect(() => {
    const request = performance
    if (request && status.kind === 'ready') dispatch({ type: 'perform', performance: request })
  })

  // The face blinks and glances whenever a model is shown, so motion can always be paused.
  const animating = $derived(status.kind === 'ready' && !reducedMotion)
</script>

<div
  {...rest}
  class={['avatar-stage', className].filter(Boolean).join(' ')}
  data-tint-avatar-stage=""
  data-status={status.kind}
  style:--avatar-stage-height={height}
>
  <div class="viewport" role="img" aria-label={`${subject}, 3D avatar`}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
  </div>
  {#if status.kind !== 'ready'}
    <p class="state" role="status">
      {#if status.kind === 'empty'}No avatar model for {subject}.{:else if status.kind === 'loading'}Loading {subject}'s avatar…{:else}Could not show {subject}'s avatar: {status.message}{/if}
    </p>
  {/if}
  {#if animating}
    <div class="controls">
      <Button variant="ghost" size="sm" aria-pressed={paused} onclick={() => { paused = !paused }}>
        {#if paused}<Play size={14} aria-hidden="true" />Play motion{:else}<Pause size={14} aria-hidden="true" />Pause motion{/if}
      </Button>
    </div>
  {/if}
  {@render children?.()}
  <p class="sr-only" aria-live="polite">{announcement}</p>
</div>

<style>
  .avatar-stage {
    position: relative;
    isolation: isolate;
    height: var(--avatar-stage-height);
    min-height: 8rem;
    overflow: hidden;
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
  }
  .viewport, canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .state {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    padding: var(--tint-space-4);
    color: var(--tint-muted);
    font-size: var(--tint-font-size-sm);
    text-align: center;
  }
  [data-status='error'] .state { color: var(--tint-danger-ink); }
  .controls {
    position: absolute;
    right: var(--tint-space-2);
    bottom: var(--tint-space-2);
    border-radius: var(--tint-radius-md);
    background: var(--tint-panel);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }
</style>
