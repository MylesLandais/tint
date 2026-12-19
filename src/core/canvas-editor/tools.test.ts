import { describe, expect, it } from 'vitest'
import { pressTool, toolForKey, type CanvasEditorToolDefinition } from './tools'

const tools: CanvasEditorToolDefinition<'select' | 'box' | 'brush'>[] = [
  { id: 'select', label: 'Select', shortcut: 'V' },
  { id: 'box', label: 'Bounding box', shortcut: 'b' },
  { id: 'brush', label: 'Brush', options: true },
]

describe('canvas editor tools', () => {
  it('pressing the active tool returns to the default tool', () => {
    expect(pressTool(tools, 'select', 'box')).toBe('box')
    expect(pressTool(tools, 'box', 'box')).toBe('select')
    expect(pressTool(tools, 'select', 'select')).toBe('select')
  })

  it('maps shortcuts case-insensitively and ignores keys that change nothing', () => {
    expect(toolForKey(tools, 'select', 'B')).toBe('box')
    expect(toolForKey(tools, 'box', 'b')).toBeUndefined()
    expect(toolForKey(tools, 'select', 'x')).toBeUndefined()
    expect(toolForKey(tools, 'select', 'Enter')).toBeUndefined()
  })

  it('ignores the shortcut of an unavailable tool', () => {
    const locked = tools.map((tool) => tool.id === 'box' ? { ...tool, disabled: true } : tool)
    expect(toolForKey(locked, 'select', 'b')).toBeUndefined()
  })

  it('escape leaves any tool for the default and is unused on the default', () => {
    expect(toolForKey(tools, 'brush', 'Escape')).toBe('select')
    expect(toolForKey(tools, 'select', 'Escape')).toBeUndefined()
  })
})
