import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import Slider from './Slider.svelte'

describe('Svelte media slider', () => {
  it('clamps its accessible value and emits keyboard seek intent', async () => {
    const onChange = vi.fn()
    render(Slider, { value: 98, onChange, 'aria-label': 'Seek Track' })
    const slider = screen.getByRole('slider', { name: 'Seek Track' })
    expect(slider).toHaveAttribute('aria-valuenow', '98')
    await fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await fireEvent.keyDown(slider, { key: 'Home' })
    expect(onChange).toHaveBeenNthCalledWith(1, 100)
    expect(onChange).toHaveBeenNthCalledWith(2, 0)
  })

  it('names the bottom-up vertical control and guards non-finite values', () => {
    render(Slider, { value: Number.NaN, onChange: vi.fn(), 'aria-label': 'Volume', orientation: 'vertical' })
    expect(screen.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('slider')).toHaveAttribute('aria-orientation', 'vertical')
  })
})


describe('shared playback commits', () => {
  it('commits held arrows once on release, cancels Escape and ignores repeated Page keys', async () => {
    const onCommit = vi.fn(), onChange = vi.fn()
    render(Slider, { value: 20, onChange, onCommit, 'aria-label': 'Shared seek' })
    const slider = screen.getByRole('slider', { name: 'Shared seek' })
    await fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await fireEvent.keyDown(slider, { key: 'ArrowRight', repeat: true })
    expect(onCommit).not.toHaveBeenCalled()
    await fireEvent.keyUp(slider, { key: 'ArrowRight' })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(30)
    await fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    await fireEvent.keyDown(slider, { key: 'Escape' })
    await fireEvent.keyUp(slider, { key: 'ArrowLeft' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    await fireEvent.keyDown(slider, { key: 'PageUp' })
    await fireEvent.keyDown(slider, { key: 'PageUp', repeat: true })
    expect(onCommit).toHaveBeenCalledTimes(2)
  })
  it('does not commit on focus loss or an unchanged Home action', async () => {
    const onCommit = vi.fn()
    render(Slider, { value: 0, onChange: vi.fn(), onCommit, 'aria-label': 'Cancel seek' })
    const slider = screen.getByRole('slider')
    await fireEvent.keyDown(slider, { key: 'Home' })
    await fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await fireEvent.blur(slider)
    await fireEvent.keyUp(slider, { key: 'ArrowRight' })
    expect(onCommit).not.toHaveBeenCalled()
  })
})

describe('video timeline', () => {
  const chapters = [{ start: 80, title: 'Story' }, { start: 20, title: 'Opening' },
    { start: 20, title: 'Duplicate' }, { start: 200, title: 'End' }, { start: -1, title: 'Invalid' }]
  const timeline = { duration: 200, chapters, source: 'first' }
  const props = { timeline, 'aria-label': 'Seek video', onChange: vi.fn() }

  it('shows bounded chapter markers and buffered islands, then seeks by chapter', async () => {
    const onCommit = vi.fn()
    const buffered = { length: 2, start: (i: number) => [0, 130][i], end: (i: number) => [20, 250][i] }
    const { rerender } = render(Slider, { ...props, timeline: { ...timeline, buffered }, value: 10, onCommit })
    const slider = screen.getByRole('slider')
    expect(slider.querySelectorAll('.marker')).toHaveLength(2)
    expect(slider.querySelectorAll('.buffer')[1]).toHaveStyle({ left: '65%', width: '35%' })
    expect(slider).toHaveAttribute('aria-valuetext', '0:20 · Opening')
    await fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(40)
    await rerender({ value: 42 })
    await fireEvent.keyDown(slider, { key: 'PageDown' })
    expect(onCommit).toHaveBeenLastCalledWith(10)
    await rerender({ value: 65 })
    await fireEvent.keyDown(slider, { key: 'PageDown' })
    expect(onCommit).toHaveBeenLastCalledWith(40)
    await fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onCommit).toHaveBeenCalledTimes(3)
  })

  it('previews seconds, commits once on release, and discards an obsolete gesture', async () => {
    const onCommit = vi.fn(), onScrubbingChange = vi.fn()
    const { rerender } = render(Slider, { ...props, value: 10, onCommit, onScrubbingChange })
    const slider = screen.getByRole('slider')
    await fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(slider).toHaveAttribute('aria-valuetext', '0:25 · Opening')
    expect(onCommit).not.toHaveBeenCalled()
    await fireEvent.keyUp(slider, { key: 'ArrowRight' })
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(12.5)
    await fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    await rerender({ timeline: { ...timeline, source: 'new' } })
    await fireEvent.keyUp(slider, { key: 'ArrowLeft' })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onScrubbingChange.mock.calls.flat()).toEqual([true, false, true, false])
  })

  it('cancels a pending seek and refuses new input while disabled', async () => {
    const onCommit = vi.fn()
    const { rerender } = render(Slider, { ...props, value: 10, onCommit })
    const slider = screen.getByRole('slider')
    await fireEvent.keyDown(slider, { key: 'ArrowRight' })
    await rerender({ disabled: true })
    await fireEvent.keyUp(slider, { key: 'ArrowRight' })
    await fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onCommit).not.toHaveBeenCalled()
    expect(slider).toHaveAttribute('aria-disabled', 'true')
    expect(slider).toHaveAttribute('aria-valuetext', '0:20 · Opening')
  })
})
