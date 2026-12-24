import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MediaPlayer from './MediaPlayer.svelte'

afterEach(() => vi.restoreAllMocks())

describe('Svelte MediaPlayer', () => {
  it('renders controlled audio metadata and derives elapsed time from media events', async () => {
    const { container } = render(MediaPlayer, {
      kind: 'audio', src: 'track.mp3', label: 'Track', artist: 'Artist', duration: 180, size: 'sm',
    })
    expect(screen.getByText('Artist')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play Track' })).toBeEnabled()
    expect(container.querySelector('[data-tint-media-player]')).toHaveAttribute('data-size', 'sm')
    const audio = container.querySelector('audio')!
    Object.defineProperty(audio, 'currentTime', { configurable: true, value: 30, writable: true })
    await fireEvent.timeUpdate(audio)
    expect(screen.getByText('0:30')).toBeInTheDocument()
    expect(screen.getByText('-2:30')).toBeInTheDocument()
  })

  it('emits optional previous and next intent and falls back from failed artwork', async () => {
    const onPrevious = vi.fn()
    const onNext = vi.fn()
    const { container } = render(MediaPlayer, {
      kind: 'audio', src: 'track.mp3', label: 'Track', artwork: 'missing.jpg', onPrevious, onNext,
    })
    await fireEvent.click(screen.getByRole('button', { name: 'Previous track before Track' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Next track after Track' }))
    expect(onPrevious).toHaveBeenCalledOnce()
    expect(onNext).toHaveBeenCalledOnce()
    await fireEvent.error(container.querySelector('.artwork img')!)
    expect(container.querySelector('.artwork img')).not.toBeInTheDocument()
    expect(container.querySelector('.artwork svg')).toBeInTheDocument()
  })

  it('uses the remote controller as the authority for audio transport and seek', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
    const onPause = vi.fn()
    const onSeek = vi.fn()
    render(MediaPlayer, {
      kind: 'audio', src: '/api/output.wav', label: 'Remote track',
      remote: { playing: true, currentTime: 42, duration: 180, volume: .7, onPlay: vi.fn(), onPause, onSeek, onVolumeChange: vi.fn() },
    })
    expect(screen.getByText('0:42')).toBeInTheDocument()
    await fireEvent.click(screen.getByRole('button', { name: 'Pause Remote track' }))
    expect(onPause).toHaveBeenCalledOnce()
    expect(play).toHaveBeenCalled()
    play.mockRestore()
    pause.mockRestore()
  })

  it('renders video and updates the keyboard transport from native events', async () => {
    const { container } = render(MediaPlayer, {
      kind: 'video', src: 'clip.mp4', label: 'Clip', poster: 'poster.jpg', autoHideControls: false,
    })
    const video = container.querySelector('video')!
    expect(video).toHaveAttribute('poster', 'poster.jpg')
    expect(screen.getByRole('button', { name: 'Play Clip' })).toBeInTheDocument()
    await fireEvent.play(video)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pause Clip' })).toBeInTheDocument())
    await fireEvent.pause(video)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play Clip' })).toBeInTheDocument())
  })

  it('renders host-provided caption and subtitle tracks', () => {
    const { container } = render(MediaPlayer, {
      kind: 'video', src: 'clip.mp4', label: 'Clip',
      tracks: [
        { src: 'clip.en.vtt', kind: 'captions', srcLang: 'en', label: 'English captions', default: true },
        { src: 'clip.es.vtt', kind: 'subtitles', srcLang: 'es', label: 'Español' },
      ],
    })
    const tracks = container.querySelectorAll('video track')
    expect(tracks).toHaveLength(2)
    expect(tracks[0]).toHaveAttribute('kind', 'captions')
    expect(tracks[0]).toHaveAttribute('srclang', 'en')
    expect(tracks[0]).toHaveAttribute('default')
    expect(tracks[1]).toHaveAttribute('kind', 'subtitles')
    expect(tracks[1]).toHaveAttribute('srclang', 'es')
  })

  it('replaces source elements and qualifies errors by their owned source', async () => {
    const onError = vi.fn()
    const view = render(MediaPlayer, { kind: 'audio', src: 'first.wav', label: 'Preview', preload: 'none', onError })
    const first = view.container.querySelector('audio')!
    expect(first).toHaveAttribute('preload', 'none')
    await view.rerender({ kind: 'audio', src: 'second.wav', label: 'Preview', preload: 'none', onError })
    const second = view.container.querySelector('audio')!
    expect(first).not.toBe(second)
    await fireEvent.error(first)
    expect(onError).not.toHaveBeenCalled()
    await fireEvent.error(second); await fireEvent.error(second)
    expect(onError).toHaveBeenCalledExactlyOnceWith('second.wav')
  })

  it('applies fresh source-bound chapter seeks once and ignores stale or reused requests', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const props = { kind: 'audio' as const, src: 'chapter.wav', label: 'Chapter', duration: 60 }
    const view = render(MediaPlayer, { ...props, seekRequest: { id: 'first', src: 'chapter.wav', positionSeconds: 12, play: true } })
    const audio = view.container.querySelector('audio')!
    await waitFor(() => expect(audio.currentTime).toBe(12))
    expect(play).toHaveBeenCalledTimes(1)
    await view.rerender({ ...props, seekRequest: { id: 'first', src: 'chapter.wav', positionSeconds: 30, play: true } })
    expect(audio.currentTime).toBe(12)
    await view.rerender({ ...props, seekRequest: { id: 'second', src: 'chapter.wav', positionSeconds: 20 } })
    expect(audio.currentTime).toBe(20)
    await view.rerender({ ...props, src: 'other.wav', seekRequest: { id: 'second', src: 'chapter.wav', positionSeconds: 20, play: true } })
    expect(view.container.querySelector('audio')!.currentTime).toBe(0)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('does not defer mismatched or remote seek requests into a later local source', async () => {
    const props = { kind: 'audio' as const, src: 'current.wav', label: 'Track' }
    const view = render(MediaPlayer, { ...props, seekRequest: { id: 'stale', src: 'old.wav', positionSeconds: 12 } })
    await view.rerender({ ...props, src: 'old.wav', seekRequest: { id: 'stale', src: 'old.wav', positionSeconds: 12 } })
    expect(view.container.querySelector('audio')!.currentTime).toBe(0)
    const remote = { playing: false, currentTime: 0, duration: 60, volume: 1, onPlay: vi.fn(), onPause: vi.fn(), onSeek: vi.fn(), onVolumeChange: vi.fn() }
    await view.rerender({ ...props, remote, seekRequest: { id: 'remote', src: 'current.wav', positionSeconds: 20 } })
    await view.rerender({ ...props, remote: undefined, seekRequest: { id: 'remote', src: 'current.wav', positionSeconds: 20 } })
    expect(view.container.querySelector('audio')!.currentTime).toBe(0)
    expect(remote.onSeek).not.toHaveBeenCalled()
  })

  it('does not let a local playback group pause a remotely controlled sink', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const remote = { playing: true, currentTime: 0, duration: 60, volume: 1, onPlay: vi.fn(), onPause: vi.fn(), onSeek: vi.fn(), onVolumeChange: vi.fn() }
    const sink = render(MediaPlayer, { kind: 'audio', src: 'remote.wav', label: 'Remote', remote, playbackGroup: 'mixed-authority' })
    const remoteAudio = sink.container.querySelector('audio')!
    Object.defineProperty(remoteAudio, 'paused', { configurable: true, value: false })
    const pause = vi.spyOn(remoteAudio, 'pause').mockImplementation(() => {})
    const local = render(MediaPlayer, { kind: 'audio', src: 'local.wav', label: 'Local', playbackGroup: 'mixed-authority' })
    await fireEvent.play(local.container.querySelector('audio')!)
    expect(pause).not.toHaveBeenCalled()
    expect(remote.onPause).not.toHaveBeenCalled()
  })

  it('can swap between audio and video kinds on one mounted entry point', async () => {
    const { container, rerender } = render(MediaPlayer, { kind: 'audio', src: 'track.mp3', label: 'Track' })
    expect(container.querySelector('audio')).toBeInTheDocument()
    await rerender({ kind: 'video', src: 'clip.mp4', label: 'Clip', autoHideControls: false })
    expect(container.querySelector('video')).toBeInTheDocument()
    await rerender({ kind: 'audio', src: 'track.mp3', label: 'Track' })
    expect(container.querySelector('audio')).toBeInTheDocument()
  })
})

describe('Video audio tracks', () => {
  const tracks = [
    { id: 'ja', label: 'Original' },
    { id: 'en', label: 'English dub' },
  ]

  it('keeps selection controlled and returns focus after a keyboard choice', async () => {
    const onSelect = vi.fn(), onOpenChange = vi.fn()
    render(MediaPlayer, { kind: 'video', src: 'clip.mp4', label: 'Film', autoHideControls: false,
      audioTracks: { tracks, value: 'ja', onSelect, onOpenChange, hint: 'Changes audio for everyone.' } })
    const button = screen.getByRole('button', { name: /Audio tracks · Original/ })
    await fireEvent.click(button)
    expect(screen.getByText('Changes audio for everyone.')).toBeVisible()
    expect(screen.getByRole('option', { name: 'Original' })).toHaveAttribute('aria-selected', 'true')
    const input = screen.getByRole('combobox')
    await fireEvent.keyDown(input, { key: 'ArrowDown' })
    await fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith('en')
    expect(onOpenChange.mock.calls).toEqual([[true], [false]])
    await waitFor(() => expect(button).toHaveFocus())
    expect(button).toHaveAccessibleName('Audio tracks · Original')
  })

  it('shows only real choices and keeps unavailable tracks out of the options', async () => {
    const onSelect = vi.fn()
    const props = { kind: 'video' as const, src: 'clip.mp4', label: 'Film', autoHideControls: false }
    const { rerender } = render(MediaPlayer, { ...props, audioTracks: { tracks, loading: true, onSelect } })
    await fireEvent.click(screen.getByRole('button', { name: 'Audio tracks' }))
    expect(screen.getByText('Checking audio tracks…')).toBeInTheDocument()
    expect(screen.queryByRole('option')).toBeNull()
    await rerender({ ...props, audioTracks: { tracks, onSelect, error: 'Could not load audio.' } })
    expect(screen.getByText('Could not load audio.')).toBeInTheDocument()
    await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    await rerender({ ...props, audioTracks: { tracks, onSelect, disabled: true } })
    expect(screen.getByRole('button', { name: 'Audio tracks' })).toBeDisabled()
    expect(onSelect).not.toHaveBeenCalled()
  })
})

describe('video controls', () => {
  it('shows the title and centers playback beneath the timeline', async () => {
    const { container } = render(MediaPlayer, { kind: 'video', src: 'episode.mp4', label: 'Episode',
      title: 'A long episode title', autoHideControls: false, duration: 1420 })
    const controls = container.querySelector('.tint-video-controls')!
    expect(controls.querySelector('.leading')).toHaveTextContent('A long episode title')
    expect(controls.querySelector('.center button')).toHaveAccessibleName('Play Episode')
    expect(screen.queryByRole('button', { name: /^Chapters/ })).toBeNull()
    expect(controls.querySelector('.timeline [role=slider]')).toHaveAccessibleName('Seek Episode')
    expect(controls.querySelector('.row')).toHaveTextContent('0:00 / 23:40')
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('A long episode title')
  })

  it('browses without seeking, commits a chapter once and stops at the last marker', async () => {
    const { container } = render(MediaPlayer, { kind: 'video', src: 'episode.mp4', label: 'Episode', duration: 90,
      chapters: [{ start: 0, title: 'Intro' }, { start: 20, title: 'Story' }, { start: 70, title: 'Credits' }] })
    const video = container.querySelector('video')!
    const browse = screen.getByRole('button', { name: /^Chapters/ })
    await fireEvent.click(browse)
    const intro = screen.getByRole('button', { name: /Intro/ })
    await fireEvent.keyDown(intro, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: /Story/ })).toHaveFocus()
    expect(video.currentTime).toBe(0)
    await fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(browse).toHaveFocus()
    await fireEvent.click(screen.getByRole('button', { name: 'Next chapter' }))
    expect(video.currentTime).toBe(20)
    await fireEvent.click(browse)
    await fireEvent.click(screen.getByRole('button', { name: /Credits/ }))
    expect(video.currentTime).toBe(70)
    expect(screen.getByRole('button', { name: 'Next chapter' })).toHaveAttribute('aria-disabled', 'true')
    await fireEvent.click(screen.getByRole('button', { name: 'Previous chapter' }))
    expect(video.currentTime).toBe(20)
    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Credits')
  })
})
