<script lang="ts">
  import {
    MediaComparisonPlayer, MediaPlayer, PlaybackQueue, SettingsPopout,
    type PlaybackQueueItem, type SettingsPopoutItem,
  } from '../svelte/components/media'
  import { Button } from '../svelte/components/button'
  import type { MediaPlayerAudioProps } from '../svelte/components/media'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  const queue: PlaybackQueueItem[] = [
    { id: 'avery', title: 'Avery', subtitle: 'Demo audio', durationSeconds: 2 },
    { id: 'night', title: 'Night Drive', subtitle: 'Demo audio', durationSeconds: 2 },
  ]
  const settings: SettingsPopoutItem[] = [
    { id: 'normal', label: 'Normal', group: 'Playback speed' },
    { id: 'fast', label: 'Fast', group: 'Playback speed' },
  ]
  const waveform = [0.12, 0.4, 0.25, 0.7, 0.45, 0.8, 0.32, 0.56, 0.94, 0.63, 0.4, 0.72, 0.25, 0.51, 0.82, 0.35]
  let showLinked = $state(false)
  let previewSource = $state(`${import.meta.env.BASE_URL}audio/avery.wav`)
  let seekRequest = $state<MediaPlayerAudioProps['seekRequest']>()
  let seekId = 0
  let previewError = $state('')
  let kind = $state<'audio' | 'video'>('audio')
  let currentId = $state('avery')
  let playerTitle = $derived(queue.find((item) => item.id === currentId)?.title ?? 'Avery')
  let settingsOpen = $state(false)
  let speed = $state('normal')
  const api: ApiRow[] = [
    { prop: 'MediaPlayer.kind', type: 'audio | video', description: 'One entry point for audio and video presentation.' },
    { prop: 'src / label / title', type: 'string', description: 'Media URL, accessible transport name, and optional visible title.' },
    { prop: 'preload / onError', type: 'none | metadata | auto / (src: string) => void', description: 'Audio fetch policy (metadata by default) and one source-qualified failure callback. Replacing a source replaces its native element, retires play failures, and preserves local volume/mute state.' },
    { prop: 'playbackGroup', type: 'string', description: 'Optional local audio exclusion group, ignored with a remote controller. Actual native playback pauses attached peers in the same group; source retirement/teardown releases only owned playback.' },
    { prop: 'seekRequest', type: '{ id, src, positionSeconds, play? }', description: 'Optional absolute local-audio seek. Supply a fresh string/number ID for each intent and the exact src prop. IDs are consumed once per source in this mount, including requests ignored for mismatched sources or remote authority. No replay on later source/authority changes; remounts are a new lifetime. Invalid/negative positions are ignored; known duration bounds the target.' },
    { prop: 'remote', type: 'RemoteMediaController', description: 'Optional host-owned playback, position, duration, and volume for audio.' },
    { prop: 'waveform / duration', type: 'readonly number[] / number', description: 'Optional normalized waveform and duration hint.' },
    { prop: 'tracks', type: 'MediaTextTrack[]', description: 'Caption, subtitle, or description tracks for video; each supplies a URL, language, and label.' },
    { prop: 'onPlay / onPause / onPrevious / onNext', type: '() => void', description: 'Intent callbacks for playback and queue navigation.' },
    { prop: 'shadow / size / class', type: 'boolean / MediaSize / string', description: 'Optional offset shadow, constrained player width, and host class. PlaybackQueue and SettingsPopout also accept a host class.' },
    { prop: 'artist / artwork / artworkAlt', type: 'string', description: 'Audio-only artist text and optional cover image with its alternative text.' },
    { prop: 'playing / playbackNonce / onEnded', type: 'boolean / number / () => void', description: 'Audio playback override, host restart signal, and end-of-track notification.' },
    { prop: 'poster / playbackSpeeds / autoHideControls', type: 'string / readonly number[] / boolean', description: 'Video poster, available speed choices, and whether controls hide during playback once the pointer and focus leave the player. A paused video always shows them.' },
    { prop: 'audioTracks', type: 'MediaAudioTrack[] | AudioTrackMenuProps', description: 'Selectable sound for one video. Pass a list for the player to switch itself, or a menu when the host commits the change. In a list, an entry without src is the video\'s own sound; others are separate files kept at the video\'s position and speed.' },
    { prop: 'stage', type: 'Snippet<[HTMLVideoElement]>', description: 'Content drawn over the picture and under the controls. It takes no pointer events.' },
    { prop: 'MediaComparisonPlayer.before / after', type: '{ src, label, offset? } / { src, label, poster? }', description: 'Two versions of one video. The after version owns the transport, sound, and captions; offset aligns an excerpt with a longer original.' },
    { prop: 'MediaComparisonPlayer.view / onViewChange', type: 'before | after | compare / (view) => void', description: 'Which version is visible, or both split by a divider that has its own slider.' },
    { prop: 'PlaybackQueue.items / currentItemId / onSelect', type: 'PlaybackQueueItem[] / string / (item, index) => void', description: 'Controlled queue position and activation.' },
    { prop: 'PlaybackQueue.status / positionSeconds / emptyLabel', type: 'PlaybackQueueStatus / number / string', description: 'Transport state, elapsed seconds for the current item, and the message shown for an empty queue.' },
    { prop: 'SettingsPopout.compact', type: 'boolean', description: 'Use a heading and close button instead of search for short lists.' },
    { prop: 'SettingsPopout.isOpen / value / onSelect', type: 'boolean / string | readonly string[] / (id) => void', description: 'Controlled searchable setting choice. Pass several values when each group has its own selection.' },
    { prop: 'SettingsPopout.onOpenChange / onQueryChange', type: '(open) => void / (query) => void', description: 'Open-state intent and optional search-query updates; the host owns whether settings remain open.' },
    { prop: 'VideoControls', type: 'position, duration, title?, leading?, timeline?, primary, secondary, overlay?, compact?, chapters?, source?, onSeek?, onBrowseChange?, disabled?, shortcuts?', description: 'One transport row for native or shared video. Supply seconds, a seek snippet, volume in leading, play in primary, and track, settings and fullscreen controls in secondary. Use compact for a shorter desktop row. Use overlay=false beneath an iframe. Give icon buttons accessible names and the video-action class.' },
    { prop: 'VideoPlayer.chapters', type: 'readonly MediaChapter[]', description: 'Pass start times in seconds and titles. Open the clock to browse with arrows or type a chapter name. Select to jump. Hover or drag to preview. Page Up jumps ahead one chapter and Page Down restarts or goes back. Arrow keys step up to five seconds.' },
    { prop: 'Slider.timeline', type: '{ duration, chapters?, buffered?, source? }', description: 'Provide seconds, chapter labels, browser TimeRanges and a source key. Use onScrubbingChange for local previews and onCommit for one seek on release. Escape cancels.' },
    { prop: 'VideoPlayer.audioTracks / AudioTrackMenu', type: 'AudioTrackMenuProps', description: 'Pass tracks with unique IDs and labels, the active value and onSelect. The host commits the change. Optional onOpenChange, loading, error, disabled, label and hint support on-demand lists and shared playback.' },
    { prop: 'SettingsPopout.placeholder / emptySearchText / footer / trigger', type: 'string / string | Snippet / string | Snippet / Snippet', description: 'Search hint, no-match content, optional footer, and custom trigger using the provided popover trigger props.' },
  ]
  const usage = `import { MediaPlayer, PlaybackQueue } from '@nebula/tint/media'

let currentId = $state('track-1')

<MediaPlayer kind="audio" src="/audio/track.wav" label="Track"
  title="Track" duration={180} waveform={peaks} />
<PlaybackQueue items={queue} {currentItemId}
  onSelect={(item) => currentId = item.id} />

<MediaPlayer kind="video" src="/video/clip.mp4" label="Clip"
  tracks={[{ src: '/video/clip.en.vtt', kind: 'captions', srcLang: 'en', label: 'English captions', default: true }]} />

<MediaComparisonPlayer label="Clip"
  before={{ src: '/video/original.mp4', label: 'Original' }}
  after={{ src: '/video/edited.mp4', label: 'Edited' }} />`
</script>

<DocPage title="Media" description="A unified audio and video player with native media transport, keyboard seek and volume controls, a controlled queue, and searchable settings." importPath="@nebula/tint/media-player" {usage} {api} accessibility="Play, pause, seek, volume, and settings are named controls with keyboard support. Supply caption or subtitle tracks for videos with audio; the live sample clip is silent. The queue marks its current item and keeps selection host-owned. Progress and time remain visible as text; reduced motion settings remove decorative transitions.">
  <div class="media-demo">
    <div role="group" aria-label="Media kind" class="switcher">
      <button type="button" aria-pressed={kind === 'audio'} onclick={() => kind = 'audio'}>Audio</button>
      <button type="button" aria-pressed={kind === 'video'} onclick={() => kind = 'video'}>Video</button>
    </div>
    {#if kind === 'audio'}
      <MediaPlayer kind="audio" src="{import.meta.env.BASE_URL}audio/avery.wav" label={playerTitle} title={playerTitle} artist="Tint demo" duration={2} {waveform} />
    {:else}
      <MediaPlayer kind="video" src="{import.meta.env.BASE_URL}videos/big-buck-bunny.mp4" label="Demo video" title="Big Buck Bunny" autoHideControls={false}
        audioTracks={{ tracks: [], onSelect: () => {}, hint: 'This sample clip is silent.' }} />
      <MediaComparisonPlayer label="Demo comparison" title="Same clip, two positions"
        before={{ src: `${import.meta.env.BASE_URL}videos/big-buck-bunny.mp4`, label: 'Two seconds later', offset: 2 }}
        after={{ src: `${import.meta.env.BASE_URL}videos/big-buck-bunny.mp4`, label: 'Clip' }} />
    {/if}
    <div class="below">
      <PlaybackQueue items={queue} currentItemId={currentId} status="paused" onSelect={(item) => currentId = item.id} />
      <div class="settings">
        <SettingsPopout isOpen={settingsOpen} onOpenChange={(next) => settingsOpen = next} items={settings} value={speed} onSelect={(id) => speed = id} label="Playback settings" />
        <span aria-live="polite">Speed: {speed}</span>
      </div>
    </div>
    <Button onclick={() => { showLinked = !showLinked }}>{showLinked ? 'Hide linked previews' : 'Show linked previews'}</Button>
    {#if showLinked}
      <section aria-label="Linked playback previews">
        <h2>Linked playback previews</h2>
        <Button onclick={() => { seekRequest = { id: ++seekId, src: previewSource, positionSeconds: 1, play: true } }}>Play chapter at 1 second</Button>
        <Button onclick={() => { previewSource = `${import.meta.env.BASE_URL}audio/missing-preview.wav`; previewError = '' }}>Use missing preview</Button>
        <MediaPlayer kind="audio" src={previewSource} label="First preview" title="First preview" preload="none"
          playbackGroup="docs-linked-previews" {seekRequest} onError={(source) => { previewError = 'Preview unavailable: ' + source }} />
        <MediaPlayer kind="audio" src="{import.meta.env.BASE_URL}audio/avery.wav" label="Second preview" title="Second preview" preload="none" playbackGroup="docs-linked-previews" />
        {#if previewError}<p role="status">{previewError}</p>{/if}
      </section>
    {/if}
  </div>
</DocPage>

<style>
  .media-demo { display: grid; gap: 1rem; }
  .switcher { display: flex; gap: .5rem; }
  .switcher button { min-height: 2.25rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); padding: .35rem .75rem; background: var(--tint-panel); color: var(--tint-ink); cursor: pointer; font: inherit; }
  .switcher button[aria-pressed='true'] { background: var(--tint-accent); color: var(--tint-on-accent); }
  .switcher button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  .below { display: grid; grid-template-columns: minmax(0, 1fr) minmax(10rem, .6fr); gap: 1rem; }
  .settings { display: flex; flex-direction: column; align-items: flex-start; gap: .75rem; color: var(--tint-muted); font-size: .84rem; }
  @container (max-width: 660px) { .below { grid-template-columns: 1fr; } }
</style>
