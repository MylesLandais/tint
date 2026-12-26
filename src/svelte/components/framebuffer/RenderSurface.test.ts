import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/svelte'
import RenderSurface from './RenderSurface.svelte'

describe('RenderSurface', () => {
  it('renders fallback empty status when source is null', () => {
    const { getByRole } = render(RenderSurface, { props: { source: null, emptyText: 'Connecting stream…' } })
    expect(getByRole('status').textContent).toBe('Connecting stream…')
  })

  it('renders still image sources without video element', () => {
    const { getByAltText, container } = render(RenderSurface, {
      props: { source: { kind: 'still', src: 'data:image/jpeg;base64,AA==', alt: 'Trainer preview' } },
    })
    expect(getByAltText('Trainer preview')).toBeTruthy()
    expect(container.querySelector('video')).toBeNull()
  })

  it('renders native video for MediaStream sources and forwards normalized keyboard input', async () => {
    const onInput = vi.fn()
    const stream = {} as MediaStream
    const { container } = render(RenderSurface, {
      props: {
        source: { kind: 'media-stream', stream, fallbackImage: 'data:image/jpeg;base64,AA==' },
        interactive: true,
        ariaLabel: 'Live session',
        onInput,
      },
    })
    const video = container.querySelector('video')
    expect(video).not.toBeNull()
    await fireEvent.keyDown(video!, { key: 'ArrowUp', code: 'ArrowUp' })
    expect(onInput).toHaveBeenCalledWith(expect.objectContaining({ type: 'keydown', key: 'ArrowUp', code: 'ArrowUp' }))
    await fireEvent.keyDown(video!, { key: 'Escape', code: 'Escape', shiftKey: true })
    expect(onInput).toHaveBeenLastCalledWith({ type: 'release_keys' })
  })
})
