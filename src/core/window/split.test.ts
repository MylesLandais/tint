import { describe, expect, it } from 'vitest'
import {
  arrangeWindows, closeWindow, emptyWindowLayout, maximizeWindow, openWindow, readWindowLayout,
  resizeSplit, resolveWindows, setGroupTabs, splitWindow, windowTarget, type WindowLayout,
} from './layout'

const stage = { x: 0, y: 0, width: 1200, height: 800 }
const bounds = { stage }

describe('recursive split tree layouts', () => {
  it('splits groups around the reserved stage leaf and resolves exact non-overlapping rects', () => {
    let layout = openWindow(emptyWindowLayout(), 'explorer', { split: { target: 'stage', edge: 'left' } })
    layout = openWindow(layout, 'chat', { split: { target: 'stage', edge: 'right' } })
    layout = openWindow(layout, 'console', { split: { target: 'stage', edge: 'bottom' } })
    const resolved = resolveWindows(layout, bounds)
    const box = (id: string) => resolved.groups.find((g) => g.id === id)!.bounds
    expect(box('explorer').x).toBe(0)
    expect(box('chat').x + box('chat').width).toBeCloseTo(1200)
    expect(resolved.stage.x).toBeCloseTo(box('explorer').width)
    expect(resolved.stage.y).toBe(0)
    expect(box('console').y).toBeCloseTo(resolved.stage.height)
    expect(box('console').y + box('console').height).toBeCloseTo(800)
    expect(resolved.splits.length).toBeGreaterThanOrEqual(3)
  })

  it('resizes a split divider and enforces proportional minimums on small stages', () => {
    let layout = openWindow(emptyWindowLayout(), 'left', { split: { target: 'stage', edge: 'left' } })
    const before = resolveWindows(layout, bounds)
    const handle = before.splits[0]!
    const resized = resizeSplit(layout, handle.splitId, handle.index, 120, bounds)
    const after = resolveWindows(resized, bounds)
    expect(after.groups[0]!.bounds.width).toBeCloseTo(before.groups[0]!.bounds.width + 120)
    expect(after.stage.width).toBeCloseTo(before.stage.width - 120)

    // Small stage narrower than 2 * WINDOW_MIN.width shrinks proportionally without overflow.
    const tight = resolveWindows(resized, { stage: { x: 0, y: 0, width: 400, height: 300 }, compactBelow: 200 })
    expect(tight.groups[0]!.bounds.width + tight.stage.width).toBeCloseTo(400)
    expect(tight.groups[0]!.bounds.width).toBeGreaterThan(0)
    expect(tight.stage.width).toBeGreaterThan(0)
  })

  it('prunes closed split leaves and collapses single-child splits cleanly', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: 'stage', edge: 'left' } })
    layout = openWindow(layout, 'b', { split: { target: 'a', edge: 'bottom' } })
    layout = closeWindow(layout, 'b')
    expect(layout.tree?.kind).toBe('split')
    layout = closeWindow(layout, 'a')
    expect(layout.tree).toBeUndefined()
  })

  it('detects split drop targets on split group edges and stage edges', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: 'stage', edge: 'left' } })
    layout = openWindow(layout, 'b', { rect: { x: 200, y: 200, width: 300, height: 200 } })
    expect(windowTarget(layout, 'b', { x: 30, y: 400 }, bounds)).toEqual({ split: 'a', edge: 'left' })
    expect(windowTarget(layout, 'b', { x: 1180, y: 400 }, bounds)).toEqual({ split: 'stage', edge: 'right' })
    expect(windowTarget(layout, 'b', { x: 200, y: 12 }, bounds)).toEqual({ stack: 'a' })
  })

  it('maximizes and restores a split group, and persists tab presentation & tree through readWindowLayout', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: 'stage', edge: 'left' }, tabPresentation: 'icon', tabPlacement: 'bottom' })
    layout = setGroupTabs(layout, 'a', { tabPlacement: 'top', tabPresentation: 'both' })
    layout = maximizeWindow(layout, 'a')
    const maxResolved = resolveWindows(layout, bounds)
    expect(maxResolved.maximized).toBe('a')
    expect(maxResolved.groups[0]!.bounds).toEqual(stage)
    expect(maxResolved.splits).toEqual([])

    const roundTrip = readWindowLayout(JSON.parse(JSON.stringify(layout)), (tab) => tab === 'a')
    expect(roundTrip).toEqual(layout)

    // Unknown groups in serialized tree are pruned safely.
    const withGhost: WindowLayout = { ...layout, maximized: null }
    const filtered = readWindowLayout(JSON.parse(JSON.stringify(withGhost)), () => false)
    expect(filtered?.groups).toEqual([])
    expect(filtered?.tree).toBeUndefined()

    // Switching back to float preserves every open group while clearing the split tree.
    const floated = arrangeWindows(splitWindow(openWindow(emptyWindowLayout(), 'a'), 'a', 'stage', 'left'), 'float')
    expect(floated.groups[0]!.place).toBe('float')
    expect(floated.tree).toBeUndefined()
  })
})
