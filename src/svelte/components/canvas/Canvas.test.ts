import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import { createMockPresentationClient } from '../../../core/presentation'
import Canvas from './Canvas.svelte'

describe('Canvas (Svelte host)', () => {
  it('renders GTA VI crew map items, toggles accessible item list, and reports SelectionRef', async () => {
    const client = createMockPresentationClient({ principal: 'crew.editor' })
    const snapshot = await client.queryView({ viewId: 'gta6.map' })
    const onSelectionChange = vi.fn()

    render(Canvas, {
      props: {
        snapshot,
        onSelectionChange,
      },
    })

    expect(screen.getByText('L1')).toBeInTheDocument()
    expect(screen.getByText('L52')).toBeInTheDocument()
    expect(screen.getByText('This landing went badly')).toBeInTheDocument()

    // Open keyboard-accessible item list and select a landmark
    await fireEvent.click(screen.getByRole('button', { name: 'Items' }))
    const option = screen.getByRole('option', { name: /Vice Regal Hotel/i })
    await fireEvent.click(option)

    expect(onSelectionChange).toHaveBeenCalledWith(
      expect.objectContaining({
        primary: expect.objectContaining({
          viewId: 'gta6.map',
          entityId: 'place.gtadb.L1',
        }),
      }),
    )
  })

  it('renders Social Graph view with unlocated place and disables edit tools for read-only viewer', async () => {
    const client = createMockPresentationClient({ principal: 'crew.viewer' })
    const mapSnap = await client.queryView({ viewId: 'gta6.map' })
    const graphSnap = await client.queryView({ viewId: 'gta6.graph' })

    const { unmount } = render(Canvas, { props: { snapshot: mapSnap } })
    expect(screen.getByRole('button', { name: 'Post here' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Draw' })).toBeDisabled()
    unmount()

    render(Canvas, { props: { snapshot: graphSnap } })
    expect(screen.getByText('Jack of Hearts Club (unlocated)')).toBeInTheDocument()
    expect(screen.getByText('unlocated')).toBeInTheDocument()
  })
})
