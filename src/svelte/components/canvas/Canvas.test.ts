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

  it('creates a stroke and opens the composer entirely by keyboard', async () => {
    const client = createMockPresentationClient()
    const snapshot = await client.queryView({ viewId: 'dotgrid.canvas' })
    const onCommand = vi.fn()
    render(Canvas, { props: { snapshot, onCommand } })
    const stage = screen.getByRole('application', { name: snapshot.view.title })
    await fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    expect(stage).toHaveFocus()
    await fireEvent.keyDown(stage, { key: 'Enter' })
    await fireEvent.keyDown(stage, { key: 'ArrowRight' })
    await fireEvent.keyDown(stage, { key: 'Enter' })
    expect(onCommand).toHaveBeenCalledWith(expect.objectContaining({
      type: 'drawing.create',
      payload: expect.objectContaining({ geometry: { kind: 'line_string', positions: [expect.any(Array), expect.any(Array)] } }),
    }))
    await fireEvent.keyDown(stage, { key: 'p' })
    expect(screen.getByRole('button', { name: 'Post here' })).toHaveAttribute('aria-pressed', 'true')
    await fireEvent.keyDown(stage, { key: 'ArrowDown' })
    await fireEvent.keyDown(stage, { key: 'Enter' })
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveFocus()
  })

  it('renders Social Graph view with unlocated place and disables edit tools for read-only viewer', async () => {
    const client = createMockPresentationClient({ principal: 'crew.viewer' })
    const mapSnap = await client.queryView({ viewId: 'gta6.map' })
    const graphSnap = await client.queryView({ viewId: 'gta6.graph' })

    const { unmount } = render(Canvas, { props: { snapshot: mapSnap } })
    expect(screen.getByRole('button', { name: 'Post here' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Draw' })).toBeDisabled()
    unmount()

    const onSelectionChange = vi.fn()
    render(Canvas, { props: { snapshot: graphSnap, onSelectionChange } })
    expect(screen.getByText('Jack of Hearts Club (unlocated)')).toBeInTheDocument()
    expect(screen.getByText('unlocated')).toBeInTheDocument()
    await fireEvent.click(screen.getByRole('button', { name: /Jack of Hearts Club/ }), { detail: 0 })
    expect(onSelectionChange).toHaveBeenCalledWith(expect.objectContaining({
      primary: expect.objectContaining({ viewId: 'gta6.graph', placementId: expect.any(String) }),
    }))
  })

  it('uses host layer defaults, preserves user overrides on refresh, and resets them for another view', async () => {
    const client = createMockPresentationClient()
    const map = await client.queryView({ viewId: 'gta6.map' })
    const snapshot = { ...map, layers: map.layers.map(layer => ({
      ...layer, defaultVisible: layer.id !== 'places',
    })) }
    const { rerender } = render(Canvas, { props: { snapshot } })
    expect(screen.queryByText('L1')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }))
    await fireEvent.click(screen.getByRole('button', { name: 'All' }))
    expect(screen.getByText('L1')).toBeInTheDocument()
    await rerender({ snapshot: { ...snapshot, projectionId: 'refreshed' } })
    expect(screen.getByText('L1')).toBeInTheDocument()
    await rerender({ snapshot: { ...snapshot, view: { ...map.view, id: 'another-view' } } })
    expect(screen.queryByText('L1')).toBeNull()
  })

  it('opens the inspector only for a matching entity and primary selection in the current view', async () => {
    const client = createMockPresentationClient()
    const snapshot = await client.queryView({ viewId: 'gta6.map' })
    const selectedEntity = await client.getEntity('place.gtadb.L1')
    const props = { snapshot, selectedEntity }
    const primary = { entityId: 'place.gtadb.L1', renderItemId: 'item.L1', viewId: snapshot.view.id }
    const { rerender } = render(Canvas, { props })
    const inspector = () => screen.queryByRole('complementary', { name: 'Selected item inspector' })
    expect(inspector()).toBeNull()
    await rerender({ ...props, selection: { items: [primary], primary } })
    expect(inspector()).toBeInTheDocument()
    await rerender({ ...props, selection: { items: [primary], primary: { ...primary, entityId: 'place.gtadb.L2' } } })
    expect(inspector()).toBeNull()
    await rerender({ ...props, selection: { items: [primary], primary: { ...primary, viewId: 'gta6.graph' } } })
    expect(inspector()).toBeNull()
  })
})
