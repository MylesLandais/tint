/**
 * A canvas editor has exactly one active tool. The first tool is the default,
 * normally Select: pressing the active tool again, or Escape, returns to it.
 */
export type CanvasEditorToolDefinition<Id extends string = string> = {
  id: Id
  label: string
  /** One printable key, case-insensitive, without modifiers. */
  shortcut?: string
  /** The tool has settings, shown in a panel beside the palette while it is active. */
  options?: boolean
  /** Shown but unavailable, for example without permission to edit. */
  disabled?: boolean
}

export function defaultTool<Id extends string>(tools: readonly CanvasEditorToolDefinition<Id>[]): Id | undefined {
  return tools[0]?.id
}

/** The tool a palette press selects: pressing the active tool releases it. */
export function pressTool<Id extends string>(
  tools: readonly CanvasEditorToolDefinition<Id>[], active: Id, pressed: Id,
): Id {
  const fallback = defaultTool(tools) ?? pressed
  return pressed === active ? fallback : pressed
}

/** The tool a key selects, if any. Escape leaves any tool for the default one. */
export function toolForKey<Id extends string>(
  tools: readonly CanvasEditorToolDefinition<Id>[], active: Id, key: string,
): Id | undefined {
  if (key === 'Escape') {
    const fallback = defaultTool(tools)
    return fallback !== undefined && fallback !== active ? fallback : undefined
  }
  if (key.length !== 1) return undefined
  const match = tools.find((tool) => !tool.disabled && tool.shortcut?.toLowerCase() === key.toLowerCase())
  return match && match.id !== active ? match.id : undefined
}
