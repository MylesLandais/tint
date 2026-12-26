import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openWindow, placeWindow, windowGroup, type WindowLayout } from '../../../core/window'
import ViewMenu from './ViewMenu.svelte'
import WindowFixture from './WindowFixture.svelte'

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.hasAttribute('data-tint-windows')) return new DOMRect(200, 0, 1000, 700)
    if (this.hasAttribute('data-area')) return new DOMRect(0, 300, 200, 400)
    return new DOMRect(0, 0, 0, 0)
  })
})
const open = async (props: Record<string, unknown> = {}) => {
  let layout!: WindowLayout
  const onChange = vi.fn((next: WindowLayout) => { layout = next })
  const view = render(WindowFixture, { onChange, ...props })
  await screen.findByRole('group', { name: 'Conversation window' })
  // The drop area is measured on the next frame.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  return { ...view, onChange, layout: () => layout }
}
const bar = (name: string) => screen.getByRole('group', { name: `${name} window` }).querySelector('.title')!
const shield = () => document.querySelector('.shield')!
async function drag(node: Element, from: [number, number], to: [number, number], release = true) {
  const at = ([clientX, clientY]: [number, number]) => ({ pointerId: 1, button: 0, buttons: 1, clientX, clientY })
  await fireEvent.pointerDown(node, at(from))
  await fireEvent.pointerMove(shield(), at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]))
  await fireEvent.pointerMove(shield(), at(to))
  if (release) await fireEvent.pointerUp(shield(), at(to))
}

describe('WindowLayer', () => {
  it('keeps a window\'s content in place through docking, stacking and separating', async () => {
    const { layout } = await open()
    const draft = screen.getByLabelText('chat draft') as HTMLInputElement
    draft.value = 'half a sentence'
    for (const [to, check] of [
      [[205, 400], () => windowGroup(layout(), 'chat')!.place === 'left'],
      [[800, 50], () => windowGroup(layout(), 'chat')!.tabs.length === 2],
    ] as [[number, number], () => boolean][]) {
      await drag(bar('Conversation'), [260, 50], to)
      expect(check()).toBe(true)
      expect(screen.getByLabelText('chat draft')).toBe(draft)
    }
    await drag(screen.getByRole('tab', { name: 'Conversation' }), [800, 50], [500, 500])
    expect(windowGroup(layout(), 'chat')!.tabs).toEqual(['chat'])
    expect(screen.getByLabelText('chat draft')).toBe(draft)
    expect(draft.value).toBe('half a sentence')
  })
  it('ignores focus that returns to a window while it closes', async () => {
    const { layout, onChange } = await open()
    const frame = screen.getByRole('group', { name: 'Conversation window' }), draft = screen.getByLabelText('chat draft')
    screen.getByRole('button', { name: 'Close Conversation' }).click()
    const changes = onChange.mock.calls.length
    // Closed, but not off the page yet.
    for (const node of [frame, draft]) node.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await waitFor(() => expect(frame.isConnected).toBe(false))
    expect(onChange).toHaveBeenCalledTimes(changes)
    expect(windowGroup(layout(), 'chat')).toBeFalsy()
  })
  it('moves a window after an earlier release was lost', async () => {
    const { layout, onChange } = await open()
    await drag(bar('Conversation'), [260, 50], [205, 400], false)
    await drag(bar('Conversation'), [260, 50], [205, 400])
    expect(windowGroup(layout(), 'chat')!.place).toBe('left')
    const changes = onChange.mock.calls.length
    await drag(bar('Conversation'), [260, 50], [500, 400], false)
    expect(shield().classList.contains('pressed')).toBe(true)
    await fireEvent.pointerMove(shield(), { pointerId: 1, buttons: 0, clientX: 900, clientY: 400 })
    expect(shield().classList.contains('pressed')).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(changes)
  })
  it('shows only some windows and keeps the content of the rest', async () => {
    const { rerender } = await open()
    const draft = screen.getByLabelText('chat draft')
    await rerender({ visible: ['state'] })
    expect(screen.queryByRole('group', { name: 'Conversation window' })).toBeNull()
    expect(screen.getByRole('group', { name: 'State window' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Move State' })).toBeNull()
    expect(screen.getByLabelText('chat draft')).toBe(draft)
    await rerender({ visible: undefined })
    expect(screen.getByRole('group', { name: 'Conversation window' })).toBeTruthy()
  })
  it('previews a drop, and Escape cancels it', async () => {
    const { onChange } = await open()
    await drag(bar('Conversation'), [260, 50], [100, 500], false)
    expect(document.querySelector('.preview')).toHaveStyle({ left: '0px', top: '300px', width: '200px', height: '400px' })
    await fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelector('.preview')).toBeNull()
    await fireEvent.pointerUp(shield(), { pointerId: 1, clientX: 100, clientY: 500 })
    expect(onChange).not.toHaveBeenCalled()
  })
  it('offers every destination without dragging', async () => {
    const { layout } = await open()
    await fireEvent.click(screen.getByRole('button', { name: 'Move Conversation' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Float', 'Dock left', 'Dock right', 'Dock bottom', 'Navigation', 'Tab with State'])
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Navigation' }))
    expect(windowGroup(layout(), 'chat')!.place).toBe('area:nav')
  })
  it('moves and resizes with arrow keys', async () => {
    const { layout } = await open()
    const move = screen.getByRole('button', { name: 'Move Conversation' })
    await fireEvent.keyDown(move, { key: 'ArrowRight' })
    expect(windowGroup(layout(), 'chat')!.rect).toMatchObject({ x: 56, width: 300 })
    await fireEvent.keyDown(move, { key: 'ArrowDown', shiftKey: true })
    expect(windowGroup(layout(), 'chat')!.rect).toMatchObject({ y: 40, height: 256 })
  })
  it('switches and closes tabs from the keyboard, and respects closable', async () => {
    let start = openWindow({ version: 1, groups: [], sizes: { left: 300, right: 300, bottom: 200 } }, 'chat')
    start = openWindow(start, 'state', { stack: 'chat' })
    const { layout } = await open2(start)
    const state = screen.getByRole('tab', { name: 'State' })
    await fireEvent.keyDown(state, { key: 'ArrowLeft' })
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Conversation' })).toHaveFocus())
    expect(screen.queryByRole('button', { name: 'Close State' })).toBeNull()
    await fireEvent.keyDown(screen.getByRole('tab', { name: 'Conversation' }), { key: 'Delete' })
    expect(windowGroup(layout(), 'chat')).toBeUndefined()
  })
  async function open2(initial: WindowLayout) {
    let layout!: WindowLayout
    render(WindowFixture, { initial, onChange: (next: WindowLayout) => { layout = next } })
    await screen.findByRole('tablist')
    return { layout: () => layout }
  }
  it('reports where content the host draws belongs, and hides without closing', async () => {
    const onFrames = vi.fn()
    const initial = placeWindow(openWindow({ version: 1, groups: [], sizes: { left: 300, right: 300, bottom: 200 } }, 'game'), 'game', { place: 'right' })
    const { rerender } = render(WindowFixture, { initial, onFrames })
    await waitFor(() => expect(onFrames.mock.lastCall![0].find(({ id }: { id: string }) => id === 'game').rect).toEqual({ x: 900, y: 36, width: 300, height: 664 }))
    await rerender({ initial, onFrames, visible: [] })
    expect(onFrames.mock.lastCall![0].every(({ rect }: { rect: unknown }) => rect === null)).toBe(true)
  })
  it('renders split-tree groups with opaque panels, collapses, resizes via separator, maximizes, and keeps views mounted', async () => {
    let layout: WindowLayout = openWindow(openWindow({ version: 1, groups: [], sizes: { left: 300, right: 300, bottom: 200 } }, 'chat', { split: { target: 'primary', edge: 'left' } }), 'state', { split: { target: 'primary', edge: 'right' } })
    const onChange = vi.fn((next: WindowLayout) => { layout = next })
    render(WindowFixture, { initial: layout, onChange })
    const frame = await screen.findByRole('group', { name: 'Conversation window' })
    expect(frame).toHaveAttribute('data-place', 'split')
    const draft = screen.getByLabelText('chat draft') as HTMLInputElement
    draft.value = 'survives split resize, collapse, and maximize'

    const separators = screen.getAllByRole('separator', { name: 'Resize split' })
    expect(separators.length).toBeGreaterThanOrEqual(2)
    await fireEvent.keyDown(separators[0]!, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalled()

    await fireEvent.click(screen.getByRole('button', { name: 'Collapse Conversation' }))
    expect(windowGroup(layout, 'chat')?.collapsed).toBe(true)
    expect(screen.getByLabelText('chat draft')).toBe(draft)
    await fireEvent.click(screen.getByRole('button', { name: 'Expand Conversation' }))
    expect(windowGroup(layout, 'chat')?.collapsed).toBe(false)
    expect(screen.getByLabelText('chat draft')).toBe(draft)

    await fireEvent.click(screen.getByRole('button', { name: 'Maximize Conversation' }))
    expect(layout.maximized).toBe('chat')
    expect(screen.getByLabelText('chat draft')).toBe(draft)
    await fireEvent.click(screen.getByRole('button', { name: 'Restore Conversation' }))
    expect(layout.maximized).toBeUndefined()
    expect(screen.getByLabelText('chat draft')).toBe(draft)
    expect(draft.value).toBe('survives split resize, collapse, and maximize')
  })
})

describe('ViewMenu', () => {
  it('changes the layout and which windows are open from one button', async () => {
    const onChange = vi.fn(), onWindowChange = vi.fn()
    const page = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'themed' }))
    page.dataset.theme = 'nebula-beta'
    render(ViewMenu, { target: page, props: { value: 'float', onChange, windows: [{ id: 'state', label: 'State', open: false }], onWindowChange } })
    await fireEvent.click(screen.getByRole('button', { name: 'View' }))
    await fireEvent.click(screen.getByRole('checkbox', { name: 'State' }))
    expect(onWindowChange).toHaveBeenCalledWith('state', true)
    expect(screen.getByRole('button', { name: 'Float' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('dialog')).toHaveAttribute('data-theme', 'nebula-beta')
    await fireEvent.click(screen.getByRole('button', { name: 'Tile' }))
    expect(onChange).toHaveBeenCalledWith('tile')
    expect(screen.queryByRole('dialog')).toBeNull()
    page.remove()
  })
})
