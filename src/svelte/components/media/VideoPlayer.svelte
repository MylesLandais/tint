<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { Captions, CaptionsOff, Maximize, Minimize, Pause, Play, Settings } from '@lucide/svelte'
  import { followMedia } from '../../../core/media/follow'
  import { playbackProgress } from '../../../core/media/model'
  import { MediaTransport, type MediaTransportSnapshot } from '../../../core/media/transport'
  import Icon from '../icon/Icon.svelte'
  import VideoControls from './VideoControls.svelte'
  import Slider from './Slider.svelte'
  import AudioTrackMenu from './AudioTrackMenu.svelte'
  import SettingsPopout from './SettingsPopout.svelte'
  import VolumeControl from './VolumeControl.svelte'
  import type { AudioTrackMenuProps, MediaAudioTrack, MediaPlayerVideoProps } from './playerTypes'

  type Props = Omit<MediaPlayerVideoProps, 'kind' | 'label'> & { kind?: 'video'; label?: string }
  let {
    kind: _kind, src, label = 'Video', title, poster, tracks = [], audioTracks, chapters, stage, duration: durationHint,
    playbackSpeeds = [0.5, 1, 1.5, 2], autoHideControls = true,
    size, shadow = false, class: className, onPlay, onPause,
    waveform: _waveform, onPrevious: _onPrevious, onNext: _onNext,
    ...videoAttrs
  }: Props = $props()
  const transport = new MediaTransport()
  let root = $state<HTMLDivElement>(null!)
  let video = $state<HTMLVideoElement>(null!)
  let buffered = $state.raw<TimeRanges>()
  let mounted = $state(false)
  let snapshot: MediaTransportSnapshot = $state(transport.snapshot)
  const playing = $derived(snapshot.playing)
  let idle = $state(false)
  let keyboard = $state(false)
  let scrubbing = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let audioOpen = $state(false)
  let settingsOpen = $state(false)
  let browsing = $state(false)
  let volumeOpen = $state(false)
  const showControls = $derived(!autoHideControls || !snapshot.playing || snapshot.failed || !idle
    || browsing || keyboard || scrubbing || audioOpen || settingsOpen || volumeOpen)
  let playbackSpeed = $state(1)
  let fullscreen = $state(false)
  let theater = $state(false)
  let captions = $derived(tracks.filter((track) => track.kind === 'captions' || track.kind === 'subtitles'))
  // svelte-ignore state_referenced_locally
  let captionsOn = $state(captions.some((track) => track.default))
  let audioTrackId = $state<string>()
  // A list is ours to switch. A menu belongs to the host, which changes the source itself.
  const ownTracks = $derived<readonly MediaAudioTrack[]>(audioTracks && !('tracks' in audioTracks) ? audioTracks : [])
  const audioTrack = $derived(ownTracks.find((track) => track.id === audioTrackId) ?? ownTracks[0])
  const audioMenu = $derived<AudioTrackMenuProps | undefined>(audioTracks && 'tracks' in audioTracks ? audioTracks
    : ownTracks.length > 1 ? { tracks: ownTracks, value: audioTrack?.id, onSelect: (id) => { audioTrackId = id } }
    : undefined)
  let separateAudio = $state<HTMLAudioElement>()
  let previousSource: { src: string; durationHint?: number } | undefined

  let playerTitle = $derived(title ?? label)
  let progress = $derived(playbackProgress(snapshot.currentTime, snapshot.duration))
  let speedItems = $derived(playbackSpeeds.map((speed) => ({
    id: `speed-${speed}`, label: `${speed}x`, group: 'Playback speed',
    description: `Play at ${speed} times normal speed`,
  })))

  $effect(() => { transport.setCallbacks({ onPlay, onPause }) })
  $effect(() => {
    if (playing && autoHideControls) revealControls()
    return () => clearTimeout(timer)
  })
  $effect(() => { if (!audioMenu) audioOpen = false })
  $effect(() => {
    if (!mounted) return
    if (previousSource?.src !== src || previousSource.durationHint !== durationHint) {
      transport.reset(durationHint)
      previousSource = { src, durationHint }
    }
  })

  function setSpeed(speed: number) {
    video.playbackRate = speed
    playbackSpeed = speed
  }

  // The video keeps the transport. A separate sound track follows it, and the
  // video's own sound stays off while that track is selected.
  $effect(() => {
    if (!video || !audioTrack) return
    video.muted = audioTrack.src ? true : snapshot.muted
    if (!separateAudio) return
    separateAudio.volume = snapshot.volume
    separateAudio.muted = snapshot.muted
  })
  function followVideo(node: HTMLAudioElement) {
    separateAudio = node
    const release = followMedia(video, node)
    return { destroy: () => { release(); if (separateAudio === node) separateAudio = undefined } }
  }

  $effect(() => {
    if (!video || !captions.length) return
    // One caption track at a time: the default one, or the first.
    const chosen = Math.max(0, captions.findIndex((track) => track.default))
    const available = Array.from(video.textTracks ?? []).filter((track) => track.kind === 'captions' || track.kind === 'subtitles')
    available.forEach((track, index) => { track.mode = captionsOn && index === chosen ? 'showing' : 'disabled' })
  })

  function revealControls() {
    idle = false
    clearTimeout(timer)
    timer = setTimeout(() => idle = true, 3000)
  }

  async function toggleFullscreen() {
    if (fullscreen) {
      try { await document.exitFullscreen() } catch { /* Keep current surface. */ }
    } else if (theater) theater = false
    else {
      try {
        if (!root.requestFullscreen) throw new Error('Element fullscreen unavailable')
        await root.requestFullscreen()
      } catch { theater = true }
    }
  }

  $effect(() => {
    if (!theater || !root) return
    const restore = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    void tick().then(() => { if (theater) root.focus() })
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !browsing && !audioOpen && !settingsOpen && !volumeOpen) { event.preventDefault(); theater = false; return }
      if (event.key !== 'Tab') return
      const focusable = Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"], input:not(:disabled)'))
      const first = focusable[0]
      const last = focusable.at(-1)
      if (!first || !last) { event.preventDefault(); return }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeydown)
    return () => { document.removeEventListener('keydown', onKeydown); document.body.style.overflow = previousOverflow; restore?.focus() }
  })

  function registerVideo(node: HTMLVideoElement) {
    video = node
    node.volume = snapshot.volume; node.muted = videoAttrs.muted ?? snapshot.muted
    node.playbackRate = playbackSpeed
    const capture = () => { buffered = node.buffered }
    capture()
    node.addEventListener('progress', capture)
    node.addEventListener('seeked', capture)
    const detach = transport.attach(node)
    return { destroy: () => {
      node.removeEventListener('progress', capture)
      node.removeEventListener('seeked', capture)
      detach()
      if (video === node) video = null!
    } }
  }

  onMount(() => {
    const unsubscribe = transport.subscribe((next) => { snapshot = next })
    const onFullscreenChange = () => { fullscreen = document.fullscreenElement === root }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    mounted = true
    return () => { mounted = false; document.removeEventListener('fullscreenchange', onFullscreenChange); unsubscribe() }
  })
</script>

<!-- The focusable group reveals controls when the keyboard reaches the player. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={root}
  data-tint-video-player=""
  data-size={size}
  data-shadow={shadow ? 'offset' : undefined}
  data-fullscreen={fullscreen ? 'true' : undefined}
  data-theater={theater ? 'true' : undefined}
  role={theater ? 'dialog' : 'group'}
  aria-modal={theater ? 'true' : undefined}
  aria-label={theater ? playerTitle : `${playerTitle} player`}
  tabindex={theater ? -1 : 0}
  class={['tint-video-player', className].filter(Boolean).join(' ')}
  onpointermove={revealControls}
  onpointerdown={() => { keyboard = false; revealControls() }}
  onkeydown={() => { keyboard = true; revealControls() }}
  onfocusin={(event) => { keyboard = event.target instanceof HTMLElement && event.target.matches(':focus-visible'); revealControls() }}
  onfocusout={(event) => { if (!root.contains(event.relatedTarget as Node | null)) keyboard = false }}
>
  {#key src}<video
    use:registerVideo
    {...videoAttrs}
    {src}
    {poster}
    aria-label={label}
    class="video"
    onclick={() => transport.toggle()}
  >
    {#each tracks as track (`${track.kind}:${track.srcLang}:${track.src}`)}
      <track src={track.src} kind={track.kind} srclang={track.srcLang} label={track.label} default={track.default} />
    {/each}
  </video>{/key}
  {#if audioTrack?.src && video}
    {#key `${src}:${audioTrack.src}`}<audio use:followVideo src={audioTrack.src} preload="auto" data-tint-audio-track={audioTrack.id}></audio>{/key}
  {/if}
  {#if stage && video}<div class="stage">{@render stage(video)}</div>{/if}

  {#if showControls}
    <div class="chrome">
      {#if snapshot.failed}<p role="alert" class="error">This video could not be played.</p>{/if}
      <VideoControls position={snapshot.currentTime} duration={snapshot.duration} title={playerTitle}
        {chapters} source={src} disabled={snapshot.failed || scrubbing}
        onBrowseChange={(open) => { browsing = open; if (open) volumeOpen = false }}
        onSeek={(seconds) => transport.seekTo(seconds)}>
        {#snippet timeline()}
          <Slider onScrubbingChange={(active) => scrubbing = active} value={progress} timeline={{ duration: snapshot.duration, chapters, buffered, source: src }}
            onChange={() => { /* Draft stays in the slider until release. */ }} onCommit={(value) => transport.seek(value)} aria-label={`Seek ${label}`} class="seek" />
        {/snippet}
        {#snippet primary()}
          <button class="video-action" type="button" title={snapshot.playing ? 'Pause' : 'Play'} data-video-transport="" aria-label={snapshot.playing ? `Pause ${label}` : `Play ${label}`} onclick={() => transport.toggle()} disabled={snapshot.failed}><Icon icon={snapshot.playing ? Pause : Play} size="sm" /></button>
        {/snippet}
        {#snippet leading()}
          <VolumeControl volume={snapshot.volume} isMuted={snapshot.muted} onVolumeChange={(value) => transport.changeVolume(value)} onToggleMute={() => transport.toggleMute()} open={volumeOpen} onOpenChange={(open) => { if (open) settingsOpen = false; volumeOpen = open }} />
        {/snippet}
        {#snippet secondary()}
          {#if audioMenu}
            <AudioTrackMenu {...audioMenu} onOpenChange={(open) => {
              audioOpen = open
              if (open) { settingsOpen = false; volumeOpen = false }
              audioMenu?.onOpenChange?.(open)
            }} />
          {/if}
          {#if captions.length}
            <button class="video-action" type="button" title="Captions" aria-label="Captions" aria-pressed={captionsOn} onclick={() => { captionsOn = !captionsOn }}><Icon icon={captionsOn ? Captions : CaptionsOff} size="sm" /></button>
          {/if}
          <SettingsPopout compact isOpen={settingsOpen} onOpenChange={(open) => { if (open) volumeOpen = false; settingsOpen = open }} items={speedItems} value={`speed-${playbackSpeed}`} onSelect={(id) => { const speed = Number(id.replace('speed-', '')); if (Number.isFinite(speed)) setSpeed(speed) }} label="Player settings" footer={playerTitle}>
            {#snippet trigger(triggerProps)}
              <button
                class="video-action" title="Settings"
                id={triggerProps.id}
                type="button"
                aria-label="Settings"
                aria-haspopup={triggerProps['aria-haspopup']}
                aria-expanded={triggerProps['aria-expanded']}
                aria-controls={triggerProps['aria-controls']}
                data-tint-trigger=""
                onclick={triggerProps.onclick}
              ><Icon icon={Settings} size="sm" /></button>
            {/snippet}
          </SettingsPopout>
          <button class="video-action" type="button" aria-label={fullscreen || theater ? 'Exit fullscreen' : 'Enter fullscreen'} onclick={() => void toggleFullscreen()}><Icon icon={fullscreen || theater ? Minimize : Maximize} size="sm" /></button>
        {/snippet}
      </VideoControls>
    </div>
  {/if}
</div>

<style>
  .tint-video-player { position: relative; width: 100%; max-width: 56rem; margin-inline: auto; border-radius: var(--tint-radius-lg); background: var(--tint-chrome); box-shadow: 0 0 20px var(--tint-shadow-color); container-type: inline-size; }
  .tint-video-player[data-size='sm'] { max-width: 36rem; }
  .tint-video-player[data-size='md'] { max-width: 48rem; }
  .tint-video-player[data-shadow='offset'] { box-shadow: 6px 6px 0 var(--tint-shadow-color); }
  .tint-video-player:focus-visible { outline: 2px solid var(--tint-accent); outline-offset: 2px; }
  .video { display: block; width: 100%; border-radius: inherit; background: black; cursor: pointer; }
  .stage { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
  .chrome { pointer-events: none; position: absolute; inset: auto 0 0; border-radius: inherit; }
  .error { margin: 0; padding: var(--tint-space-2); background: var(--tint-chrome); color: var(--tint-chrome-ink); font-size: var(--tint-font-size-xs); }
</style>
