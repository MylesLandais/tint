import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { ANNOTATION_GLYPHS } from '../icon/glyphs'
import CanvasEditor from './CanvasEditor.svelte'

const tools = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: ANNOTATION_GLYPHS.select },
  { id: 'box', label: 'Bounding box', shortcut: 'B', icon: ANNOTATION_GLYPHS.box },
  { id: 'brush', label: 'Brush', icon: ANNOTATION_GLYPHS.brush, options: true },
]
const surface = createRawSnippet((tool: () => string) => ({
  render: () => `<div role="application" aria-label="Surface" tabindex="0" data-tool="${tool()}"></div>`,
}))
const panel = createRawSnippet(() => ({ render: () => '<label>Size <input type="number" /></label>' }))

function setup(tool = 'select') {
  const onToolChange = vi.fn()
  const view = render(CanvasEditor, { label: 'Tools', tools, tool, onToolChange, children: surface, panel })
  return { onToolChange, view }
}

describe('CanvasEditor', () => {
  it('shows one pressed tool and returns to the default when it is pressed again', async () => {
    const { onToolChange } = setup('box')
    const box = screen.getByRole('button', { name: 'Bounding box' })
    expect(box).toHaveAttribute('aria-pressed', 'true')
    expect(box).toHaveAttribute('aria-keyshortcuts', 'B')
    await fireEvent.click(box)
    expect(onToolChange).toHaveBeenLastCalledWith('select')
    await fireEvent.click(screen.getByRole('button', { name: 'Brush' }))
    expect(onToolChange).toHaveBeenLastCalledWith('brush')
  })

  it('switches tools from the keyboard but not while typing or with modifiers', async () => {
    const { onToolChange } = setup()
    const canvas = screen.getByRole('application', { name: 'Surface' })
    await fireEvent.keyDown(canvas, { key: 'b', ctrlKey: true })
    expect(onToolChange).not.toHaveBeenCalled()
    await fireEvent.keyDown(canvas, { key: 'b' })
    expect(onToolChange).toHaveBeenLastCalledWith('box')
  })

  it('leaves Escape to the canvas when the canvas used it', async () => {
    const { onToolChange } = setup('box')
    const canvas = screen.getByRole('application', { name: 'Surface' })
    canvas.addEventListener('keydown', (event) => event.preventDefault(), { once: true })
    await fireEvent.keyDown(canvas, { key: 'Escape' })
    expect(onToolChange).not.toHaveBeenCalled()
    await fireEvent.keyDown(canvas, { key: 'Escape' })
    expect(onToolChange).toHaveBeenLastCalledWith('select')
  })

  it('can leave Escape to the host and keeps unavailable tools unpressable', async () => {
    const onToolChange = vi.fn()
    const locked = tools.map((item) => item.id === 'box' ? { ...item, disabled: true } : item)
    render(CanvasEditor, { label: 'Tools', tools: locked, tool: 'brush', onToolChange, escapeToDefault: false, children: surface })
    await fireEvent.keyDown(screen.getByRole('application', { name: 'Surface' }), { key: 'Escape' })
    await fireEvent.keyDown(screen.getByRole('application', { name: 'Surface' }), { key: 'b' })
    expect(onToolChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Bounding box' })).toBeDisabled()
  })

  it('shows the settings panel only for an active tool that has settings', async () => {
    const { onToolChange, view } = setup('box')
    expect(screen.queryByRole('region', { name: 'Brush settings' })).toBeNull()
    await view.rerender({ label: 'Tools', tools, tool: 'brush', onToolChange, children: surface, panel })
    const region = screen.getByRole('region', { name: 'Brush settings' })
    expect(screen.getByRole('button', { name: 'Brush' })).toHaveAttribute('aria-controls', region.id)
    await fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'b' })
    expect(onToolChange).not.toHaveBeenCalled()
  })
})
