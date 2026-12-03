import { fireEvent, render } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import type { ChatDocumentArtifactPart } from '../../../core/chat'
import ChatPart from './ChatPart.svelte'

const documentPart: ChatDocumentArtifactPart = {
  id: 'doc',
  type: 'artifact',
  kind: 'document',
  title: 'Sample notes',
  data: {
    title: 'Sample notes',
    summary: 'The video demonstrates a timeline.',
    href: '/documents/doc/body',
    source: { id: 'source', title: 'Video source', url: 'https://example.com/video' },
    status: 'complete',
  },
}

describe('document artifacts', () => {
  it('keeps the card collapsed and requests Markdown on expansion', async () => {
    const onOpenDocument = vi.fn()
    const view = render(ChatPart, { part: documentPart, onOpenDocument })
    expect(view.getByText('Sample notes')).toBeVisible()
    expect(view.getByRole('link', { name: 'Video source' })).toHaveAttribute('href', 'https://example.com/video')
    expect(onOpenDocument).not.toHaveBeenCalled()
    expect(view.getByRole('button', { name: 'Open document' })).toHaveAttribute('aria-expanded', 'false')
    await fireEvent.click(view.getByRole('button', { name: 'Open document' }))
    expect(onOpenDocument).toHaveBeenCalledOnce()
    await view.rerender({ part: {
      ...documentPart,
      data: { ...documentPart.data, markdown: [
        '| Time | Evidence |', '| --- | --- |', '| [00:10](https://example.com/video?t=10) | Timeline |',
        '', '<img src=x onerror=alert(1)>', '', '[unsafe](javascript:alert%281%29)',
      ].join('\n') },
    } })
    expect(view.getByRole('table')).toBeVisible()
    expect(view.getByRole('link', { name: '00:10' })).toHaveAttribute('href', 'https://example.com/video?t=10')
    expect(view.container.querySelector('img, [onerror], [href^="javascript:"]')).toBeNull()
    await fireEvent.click(view.getByRole('button', { name: 'Close document' }))
    expect(view.queryByRole('table')).toBeNull()
  })
})
