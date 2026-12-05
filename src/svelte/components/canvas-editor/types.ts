import type { LucideIcon } from '@lucide/svelte'
import type { Snippet } from 'svelte'
import type { CanvasEditorToolDefinition } from '../../../core/canvas-editor'

export type CanvasEditorTool<Id extends string = string> = CanvasEditorToolDefinition<Id> & { icon: LucideIcon }

export type CanvasEditorProps<Id extends string = string> = {
  /** Names the tool palette, for example "Annotation tools". */
  label: string
  /** The first tool is the default one, normally Select. */
  tools: readonly CanvasEditorTool<Id>[]
  tool: Id
  onToolChange: (tool: Id) => void
  anchor?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'
  /** Vertical by default; a bottom-center palette usually reads better horizontal. */
  orientation?: 'vertical' | 'horizontal'
  /**
   * Escape returns to the default tool. Turn this off when the host gives Escape
   * other jobs first, such as closing a panel, and changes the tool itself.
   */
  escapeToDefault?: boolean
  disabled?: boolean
  /** The canvas. It receives the active tool and decides what pointer input does with it. */
  children: Snippet<[Id]>
  /** Settings for the active tool, shown while a tool with `options` is active. */
  panel?: Snippet<[Id]>
  class?: string
}
