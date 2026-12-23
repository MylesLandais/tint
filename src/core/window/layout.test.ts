import { describe, expect, it } from 'vitest'
import {
  WINDOW_TITLE, arrangeWindows, attachWindow, closeWindow, collapseWindow, detachWindow, dragWindow, emptyWindowLayout, onlyWindows, openWindow,
  placeWindow, pullTab, readWindowLayout, resizeWindow, resolveWindows, windowGroup, windowTarget, type WindowLayout, type WindowRect,
} from './layout'

const stage = { x: 200, y: 40, width: 1000, height: 700 }
const bounds = { stage, areas: { nav: { x: 0, y: 300, width: 200, height: 440 } } }
const rect = (x: number, y: number, width = 300, height = 200): WindowRect => ({ x, y, width, height })
const two = () => openWindow(openWindow(emptyWindowLayout(), 'a', { rect: rect(100, 100) }), 'b', { rect: rect(500, 100) })
const at = (layout: WindowLayout, id: string, where = bounds) => resolveWindows(layout, where).groups.find((group) => group.id === id)!.bounds

describe('window layout', () => {
  it('opens in front, and reopening keeps the place', () => {
    const layout = openWindow(two(), 'a')
    expect(layout.groups.map(({ id }) => id)).toEqual(['b', 'a'])
    expect(at(layout, 'a')).toEqual({ x: 300, y: 140, width: 300, height: 200 })
  })
  it('counts a negative position from the far edge', () => {
    const layout = openWindow(emptyWindowLayout(), 'a', { rect: rect(-320, -220) })
    expect(at(layout, 'a')).toEqual({ x: 880, y: 520, width: 300, height: 200 })
  })
  it('keeps windows on a smaller stage without losing their size', () => {
    const small = { stage: { ...stage, width: 640, height: 300 } }
    expect(at(two(), 'b', small as typeof bounds)).toEqual({ x: 540, y: 140, width: 300, height: 200 })
    expect(at(two(), 'b').x).toBe(700)
  })

  it.each([
    [{ x: 210, y: 400 }, { place: 'left' }],
    [{ x: 1190, y: 400 }, { place: 'right' }],
    [{ x: 700, y: 735 }, { place: 'bottom' }],
    [{ x: 100, y: 500 }, { place: 'area:nav' }],
    [{ x: 750, y: 150 }, { stack: 'b' }],
    [{ x: 750, y: 250 }, null],
    [{ x: 350, y: 150 }, null],
  ])('dropping at %o gives %o', (pointer, target) => {
    expect(windowTarget(two(), 'a', pointer, bounds)).toEqual(target)
  })

  it('shares a side between docked windows and reports the space taken', () => {
    const layout = placeWindow(placeWindow(two(), 'a', { place: 'right' }), 'b', { place: 'right' })
    expect(at(layout, 'a')).toEqual({ x: 820, y: 40, width: 380, height: 350 })
    expect(at(layout, 'b')).toEqual({ x: 820, y: 390, width: 380, height: 350 })
    expect(resolveWindows(layout, bounds).inset).toEqual({ left: 0, right: 380, bottom: 0 })
    const raised = openWindow(layout, 'a')
    expect(at(raised, 'a').y).toBe(40)
  })
  it('a floating window returns to where it was before docking', () => {
    const docked = placeWindow(two(), 'a', { place: 'left' })
    expect(at(placeWindow(docked, 'a', { place: 'float' }), 'a')).toEqual(at(two(), 'a'))
  })
  it('floats a window whose area is off screen', () => {
    const layout = placeWindow(two(), 'a', { place: 'area:nav' })
    expect(at(layout, 'a')).toEqual({ x: 0, y: 300, width: 200, height: 440 })
    expect(at(layout, 'a', { stage, areas: { nav: null } } as never)).toEqual(at(two(), 'a'))
  })

  it('stacks into tabs and pulls a tab out again', () => {
    const stacked = placeWindow(two(), 'a', { stack: 'b' })
    expect(stacked.groups).toHaveLength(1)
    expect(stacked.groups[0]).toMatchObject({ id: 'b', tabs: ['b', 'a'], active: 'a' })
    const pulled = pullTab(stacked, 'b', rect(10, 10))
    expect(windowGroup(pulled, 'b')).toMatchObject({ tabs: ['b'], place: 'float' })
    expect(windowGroup(pulled, 'a')!.id).not.toBe(windowGroup(pulled, 'b')!.id)
    expect(closeWindow(closeWindow(pulled, 'a'), 'b').groups).toEqual([])
  })
  it('closing the active tab shows its neighbour', () => {
    const layout = openWindow(placeWindow(two(), 'a', { stack: 'b' }), 'c', { stack: 'a' })
    expect(closeWindow(openWindow(layout, 'a'), 'a').groups[0]).toMatchObject({ tabs: ['b', 'c'], active: 'c' })
  })

  it('snaps to a neighbour, attaches, then moves as one until detached', () => {
    const near = dragWindow(two(), 'a', 94, 3, bounds)
    expect(at(near, 'a')).toMatchObject({ x: 400, y: 140 })
    const joined = attachWindow(near, 'a', bounds)
    expect(new Set(joined.groups.map(({ link }) => link)).size).toBe(1)
    const moved = dragWindow(joined, 'b', -50, 60, bounds)
    expect([at(moved, 'a').x, at(moved, 'b').x, at(moved, 'a').y, at(moved, 'b').y]).toEqual([350, 650, 200, 200])
    const apart = detachWindow(joined, 'a')
    expect(apart.groups.every(({ link }) => link === undefined)).toBe(true)
    expect(at(dragWindow(apart, 'a', -80, 0, bounds), 'b')).toEqual(at(joined, 'b'))
  })
  it('does not snap when asked not to, and never leaves the stage', () => {
    expect(at(dragWindow(two(), 'a', 94, 3, bounds, false), 'a')).toMatchObject({ x: 394, y: 143 })
    expect(at(dragWindow(two(), 'a', -9999, 9999, bounds), 'a')).toMatchObject({ x: 200, y: 540 })
  })
  it('docking an attached window releases the one left behind', () => {
    const joined = attachWindow(dragWindow(two(), 'a', 100, 0, bounds), 'a', bounds)
    expect(placeWindow(joined, 'a', { place: 'left' }).groups.some(({ link }) => link !== undefined)).toBe(false)
  })

  it('resizes the shared edge of attached windows together', () => {
    const joined = attachWindow(dragWindow(two(), 'a', 100, 0, bounds), 'a', bounds)
    const wide = resizeWindow(joined, 'a', 'right', 30, 0, bounds)
    expect(at(wide, 'a')).toMatchObject({ x: 400, width: 330 })
    expect(at(wide, 'b')).toMatchObject({ x: 730, width: 270 })
    expect(at(resizeWindow(joined, 'a', 'right', 500, 0, bounds), 'b').width).toBe(260)
  })
  it.each([['right', 40, 0, { x: 300, width: 340 }], ['left', 40, 0, { x: 340, width: 260 }], ['top-left', -50, -50, { x: 250, y: 90, width: 350, height: 250 }], ['bottom', 0, 9999, { y: 140, height: 600 }]] as const)(
    'resizes a floating window from the %s', (edge, dx, dy, expected) => {
      expect(at(resizeWindow(two(), 'a', edge, dx, dy, bounds), 'a')).toMatchObject(expected)
    })
  it('resizes a dock and the split inside it', () => {
    const layout = placeWindow(placeWindow(two(), 'a', { place: 'right' }), 'b', { place: 'right' })
    expect(at(resizeWindow(layout, 'a', 'left', -40, 0, bounds), 'b').width).toBe(420)
    const split = resizeWindow(layout, 'a', 'bottom', 0, 100, bounds)
    expect([at(split, 'a').height, at(split, 'b').height].map(Math.round)).toEqual([450, 250])
  })
  it('a collapsed window keeps only its title, and reopening restores it', () => {
    const shut = collapseWindow(two(), 'a', true)
    expect(at(shut, 'a').height).toBe(WINDOW_TITLE)
    expect(at(collapseWindow(shut, 'a', false), 'a').height).toBe(200)
    expect(resolveWindows(collapseWindow(placeWindow(two(), 'a', { place: 'bottom' }), 'a', true), bounds).inset.bottom).toBe(WINDOW_TITLE)
  })
  it('arranging leaves the bottom dock alone', () => {
    const layout = openWindow(two(), 'console', { place: 'bottom' })
    const docked = arrangeWindows(layout, 'dock')
    expect(docked.groups.map(({ place }) => place)).toEqual(['right', 'right', 'bottom'])
    expect(arrangeWindows(docked, 'float').groups.map(({ place }) => place)).toEqual(['float', 'float', 'bottom'])
  })
  it('puts every window in one tabbed group on a narrow stage', () => {
    const layout = placeWindow(two(), 'a', { place: 'area:nav' })
    const { groups, compact } = resolveWindows(layout, { stage: { x: 0, y: 0, width: 390, height: 800 } })
    expect(compact).toBe(true)
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ tabs: ['a', 'b'], active: 'a', bounds: { x: 0, y: 360, width: 390, height: 440 } })
    expect(resolveWindows(layout, { stage, compactBelow: 1100 }).compact).toBe(true)
  })

  it('shows only some windows', () => {
    const stacked = placeWindow(openWindow(two(), 'console', { place: 'bottom' }), 'a', { stack: 'b' })
    expect(onlyWindows(stacked, ['console', 'b']).groups.map(({ tabs, active }) => [tabs, active])).toEqual([[['console'], 'console'], [['b'], 'b']])
    expect(onlyWindows(stacked, []).groups).toEqual([])
  })

  it('restores a saved layout and drops windows that are gone', () => {
    const layout = attachWindow(dragWindow(two(), 'a', 100, 0, bounds), 'a', bounds)
    const saved: unknown = JSON.parse(JSON.stringify(layout))
    expect(readWindowLayout(saved, () => true)).toEqual(layout)
    const rest = readWindowLayout(saved, (tab) => tab === 'b')!
    expect(rest.groups).toHaveLength(1)
    expect(rest.groups[0]).not.toHaveProperty('link')
  })
  it.each([null, 7, {}, { version: 2, groups: [], sizes: {} }, { ...two(), sizes: { left: 1 } },
    { ...two(), groups: [{ ...two().groups[0], rect: { x: null, y: 0, width: 1, height: 1 } }] },
    { ...two(), groups: [{ ...two().groups[0], place: 'ceiling' }] },
    { ...two(), groups: [two().groups[0], two().groups[0]] }])('refuses a damaged layout: %o', (value) => {
    expect(readWindowLayout(value, () => true)).toBeNull()
  })
})
