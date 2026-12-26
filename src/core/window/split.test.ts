import { describe, expect, it } from 'vitest'
import {
  PRIMARY_LEAF, WINDOW_TITLE, arrangeWindows, closeWindow, collapseWindow, deleteNamedLayout, emptyWindowLayout,
  loadNamedLayout, maximizeWindow, moveTab, openWindow, readNamedLayouts, readWindowLayout, reorderTab,
  resizeSplit, resolveWindows, saveNamedLayout, setGroupTabs, splitWindow, windowGroup, windowTarget, type WindowLayout,
} from './layout'

const stage = { x: 0, y: 0, width: 1200, height: 800 }
const bounds = { stage }

describe('recursive split tree layouts', () => {
  it('splits groups around the reserved primary leaf and resolves exact non-overlapping rects', () => {
    let layout = openWindow(emptyWindowLayout(), 'explorer', { split: { target: PRIMARY_LEAF, edge: 'left' } })
    layout = openWindow(layout, 'chat', { split: { target: PRIMARY_LEAF, edge: 'right' } })
    layout = openWindow(layout, 'console', { split: { target: PRIMARY_LEAF, edge: 'bottom' } })
    const resolved = resolveWindows(layout, bounds)
    const box = (id: string) => resolved.groups.find((g) => g.id === id)!.bounds
    expect(box('explorer').x).toBe(0)
    expect(box('chat').x + box('chat').width).toBeCloseTo(1200)
    expect(resolved.primary.x).toBeCloseTo(box('explorer').width)
    expect(resolved.primary).toEqual(resolved.stage)
    expect(resolved.primary.y).toBe(0)
    expect(box('console').y).toBeCloseTo(resolved.primary.height)
    expect(box('console').y + box('console').height).toBeCloseTo(800)
    expect(resolved.splits.length).toBeGreaterThanOrEqual(3)
  })

  it('resizes a split divider and enforces proportional minimums on small stages', () => {
    let layout = openWindow(emptyWindowLayout(), 'left', { split: { target: PRIMARY_LEAF, edge: 'left' } })
    const before = resolveWindows(layout, bounds)
    const handle = before.splits[0]!
    const resized = resizeSplit(layout, handle.splitId, handle.index, 120, bounds)
    const after = resolveWindows(resized, bounds)
    expect(after.groups[0]!.bounds.width).toBeCloseTo(before.groups[0]!.bounds.width + 120)
    expect(after.primary.width).toBeCloseTo(before.primary.width - 120)

    // Small stage narrower than 2 * WINDOW_MIN.width shrinks proportionally without overflow.
    const tight = resolveWindows(resized, { stage: { x: 0, y: 0, width: 400, height: 300 }, compactBelow: 200 })
    expect(tight.groups[0]!.bounds.width + tight.primary.width).toBeCloseTo(400)
    expect(tight.groups[0]!.bounds.width).toBeGreaterThan(0)
    expect(tight.primary.width).toBeGreaterThan(0)
  })

  it('prunes closed split leaves and collapses single-child splits cleanly', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: PRIMARY_LEAF, edge: 'left' } })
    layout = openWindow(layout, 'b', { split: { target: 'a', edge: 'bottom' } })
    layout = closeWindow(layout, 'b')
    expect(layout.tree?.kind).toBe('split')
    layout = closeWindow(layout, 'a')
    expect(layout.tree).toBeUndefined()
  })

  it('detects split drop targets on split group edges, split group center join, and primary edges', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: PRIMARY_LEAF, edge: 'left' } })
    layout = openWindow(layout, 'b', { rect: { x: 200, y: 200, width: 300, height: 200 } })
    expect(windowTarget(layout, 'b', { x: 30, y: 400 }, bounds)).toEqual({ split: 'a', edge: 'left' })
    expect(windowTarget(layout, 'b', { x: 300, y: 400 }, bounds)).toEqual({ stack: 'a' })
    expect(windowTarget(layout, 'b', { x: 1180, y: 400 }, bounds)).toEqual({ split: PRIMARY_LEAF, edge: 'right' })
    expect(windowTarget(layout, 'b', { x: 200, y: 12 }, bounds)).toEqual({ stack: 'a' })
  })

  it('collapses and expands split panels along their split axis while reclaiming space', () => {
    let layout = openWindow(emptyWindowLayout(), 'left', { split: { target: PRIMARY_LEAF, edge: 'left' } })
    layout = openWindow(layout, 'bottom', { split: { target: PRIMARY_LEAF, edge: 'bottom' } })
    const expanded = resolveWindows(layout, bounds)
    const collapsedLeft = collapseWindow(layout, 'left', true)
    const afterLeft = resolveWindows(collapsedLeft, bounds)
    expect(afterLeft.groups.find((g) => g.id === 'left')!.bounds.width).toBe(WINDOW_TITLE)
    expect(afterLeft.primary.width).toBeGreaterThan(expanded.primary.width)

    const collapsedBoth = collapseWindow(collapsedLeft, 'bottom', true)
    const afterBoth = resolveWindows(collapsedBoth, bounds)
    expect(afterBoth.groups.find((g) => g.id === 'bottom')!.bounds.height).toBe(WINDOW_TITLE)
    expect(afterBoth.primary.height).toBeCloseTo(800 - WINDOW_TITLE)
  })

  it('moves tabs arbitrarily across groups, reorders tabs, and prunes emptied groups', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: PRIMARY_LEAF, edge: 'left' } })
    layout = openWindow(layout, 'b', { stack: 'a' })
    layout = openWindow(layout, 'c', { split: { target: PRIMARY_LEAF, edge: 'right' } })

    // Reorder within group a: [a, b] -> [b, a]
    layout = reorderTab(layout, 'a', 0, 1)
    expect(windowGroup(layout, 'a')!.tabs).toEqual(['b', 'a'])

    // Move single tab 'b' from group a to group c at index 0
    layout = moveTab(layout, 'b', { stack: 'c', index: 0 })
    expect(windowGroup(layout, 'a')!.tabs).toEqual(['a'])
    expect(windowGroup(layout, 'c')!.tabs).toEqual(['b', 'c'])
    expect(windowGroup(layout, 'c')!.active).toBe('b')

    // Move last tab 'a' into group c — source group 'a' is pruned from groups and tree
    layout = moveTab(layout, 'a', { stack: 'c' })
    expect(layout.groups.map((g) => g.id)).toEqual(['c'])
    expect(windowGroup(layout, 'c')!.tabs).toEqual(['b', 'c', 'a'])

    // Split a single tab out of multi-tab group c into a new bottom split
    layout = moveTab(layout, 'b', { split: PRIMARY_LEAF, edge: 'bottom' })
    expect(windowGroup(layout, 'c')!.tabs).toEqual(['c', 'a'])
    expect(windowGroup(layout, 'b')!.place).toBe('split')
  })

  it('persists named personal layouts and normalizes legacy stage leaves', () => {
    let layout = openWindow(emptyWindowLayout(), 'a', { split: { target: 'stage', edge: 'left' }, tabPresentation: 'icon', tabPlacement: 'bottom' })
    layout = setGroupTabs(layout, 'a', { tabPlacement: 'top', tabPresentation: 'both' })
    layout = maximizeWindow(layout, 'a')
    const maxResolved = resolveWindows(layout, bounds)
    expect(maxResolved.maximized).toBe('a')
    expect(maxResolved.groups[0]!.bounds).toEqual(stage)
    expect(maxResolved.splits).toEqual([])

    const roundTrip = readWindowLayout(JSON.parse(JSON.stringify(layout)), (tab) => tab === 'a')
    expect(roundTrip).toEqual(layout)

    // Legacy serialized tree using `{ kind: 'stage' }` normalizes cleanly to `{ kind: 'primary' }`.
    const legacyJson = JSON.parse(JSON.stringify(layout).replace('"primary"', '"stage"'))
    const migrated = readWindowLayout(legacyJson, (tab) => tab === 'a')
    expect(migrated).toEqual(layout)

    // Named layouts save, load, persist, and delete cleanly.
    let presets = saveNamedLayout({}, 'Coding', layout)
    presets = saveNamedLayout(presets, 'Watch Together', arrangeWindows(layout, 'float'))
    const restored = readNamedLayouts(JSON.parse(JSON.stringify(presets)), (tab) => tab === 'a')
    expect(Object.keys(restored)).toEqual(['Coding', 'Watch Together'])
    expect(loadNamedLayout(restored, 'Coding', (tab) => tab === 'a')).toEqual(layout)
    expect(Object.keys(deleteNamedLayout(restored, 'Coding'))).toEqual(['Watch Together'])

    // Unknown groups in serialized tree are pruned safely.
    const withGhost: WindowLayout = { ...layout, maximized: null }
    const filtered = readWindowLayout(JSON.parse(JSON.stringify(withGhost)), () => false)
    expect(filtered?.groups).toEqual([])
    expect(filtered?.tree).toBeUndefined()

    // Switching back to float preserves every open group while clearing the split tree.
    const floated = arrangeWindows(splitWindow(openWindow(emptyWindowLayout(), 'a'), 'a', PRIMARY_LEAF, 'left'), 'float')
    expect(floated.groups[0]!.place).toBe('float')
    expect(floated.tree).toBeUndefined()
  })
})
