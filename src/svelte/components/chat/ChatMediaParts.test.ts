import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import { automationRunSummary, type ChatAutomationRunPart, type ChatMediaComparisonPart, type ChatVideoPart } from '../../../core/chat'
import ChatPart from './ChatPart.svelte'

const video: ChatVideoPart = {
  id: 'clip', type: 'video', title: 'Clip', src: '/clip.mp4',
  captions: [{ src: '/clip.vtt', srcLang: 'en', label: 'English', default: true }],
  audioTracks: [{ id: 'original', label: 'Original' }, { id: 'enhanced', label: 'Enhanced', src: '/enhanced.wav' }],
  actions: [{ id: 'inspect', label: 'Details' }, { id: 'retry', label: 'Retry', disabled: true, disabledReason: 'Still running' }],
}
const comparison: ChatMediaComparisonPart = {
  id: 'pair', type: 'media-comparison', title: 'Clip',
  before: { src: '/before.mp4', label: 'Original' }, after: { src: '/after.mp4', label: 'Restored' },
}

describe('chat media parts', () => {
  it('plays a separate sound track in place of the video sound', async () => {
    const { container } = render(ChatPart, { part: video })
    const media = container.querySelector('video')!
    expect(container.querySelector('audio')).toBeNull()
    expect(media.muted).toBe(false)
    await fireEvent.click(screen.getByRole('button', { name: 'Audio tracks · Original' }))
    await fireEvent.click(await screen.findByRole('option', { name: /Enhanced/ }))
    expect(container.querySelector('audio')).toHaveAttribute('src', '/enhanced.wav')
    expect(media.muted).toBe(true)
  })

  it('toggles captions with a pressed state', async () => {
    render(ChatPart, { part: video })
    const toggle = screen.getByRole('button', { name: 'Captions' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })

  it('reports an action ID and explains an unavailable action', async () => {
    const onAction = vi.fn()
    render(ChatPart, { part: video, messageId: 'm1', onAction })
    await fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    expect(onAction).toHaveBeenCalledWith({ messageId: 'm1', action: 'custom', actionId: 'inspect', partId: 'clip' })
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled()
    expect(screen.getByText('Retry: Still running')).toBeInTheDocument()
  })

  it('compares two versions on one transport', async () => {
    const { container } = render(ChatPart, { part: comparison })
    expect(container.querySelectorAll('video')).toHaveLength(2)
    expect(screen.getByRole('radio', { name: 'Compare' })).toBeChecked()
    expect(screen.getByRole('slider', { name: 'Divider between Original and Restored' })).toBeInTheDocument()
    await fireEvent.click(screen.getByRole('radio', { name: 'Original' }))
    expect(screen.queryByRole('slider', { name: /Divider/ })).toBeNull()
    expect(container.querySelector('.tint-media-comparison')).toHaveAttribute('data-view', 'before')
  })

  it('shows run state from the host', async () => {
    const run: ChatAutomationRunPart = {
      id: 'run', type: 'automation-run', title: 'Restore', runStatus: 'running',
      steps: [
        { id: 'a', label: 'Read', status: 'succeeded', reused: true },
        { id: 'b', label: 'Restore', status: 'running', detail: 'On a worker' },
        { id: 'c', label: 'Encode', status: 'queued' },
      ],
    }
    const { rerender } = render(ChatPart, { part: run })
    expect(screen.getByRole('status')).toHaveTextContent('Restore · 1 of 3 steps done')
    expect(screen.getByText('Reused')).toBeInTheDocument()
    await rerender({ part: { ...run, runStatus: 'failed', error: 'Worker lost' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Worker lost')
  })
})

describe('automationRunSummary', () => {
  it('states when nothing is reported', () => expect(automationRunSummary([])).toBe('No steps reported yet'))
})
