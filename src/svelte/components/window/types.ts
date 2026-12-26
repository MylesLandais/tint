import type { LucideIcon } from '@lucide/svelte'
import type { WindowRect, WindowTabPlacement, WindowTabPresentation } from '../../../core/window'

export type WindowItem = {
  id: string
  title: string
  /** Optional icon shown in horizontal/vertical panel tabs. */
  icon?: LucideIcon
  /** Set to false for a window that must stay open. */
  closable?: boolean
  /** The host draws the content itself, at the rectangle `onFrames` reports. */
  external?: boolean
}
export type PanelGroupTab = {
  id: string
  title: string
  icon?: LucideIcon
  badge?: string
  closable?: boolean
}
/** A place outside the stage where windows can be dropped, such as a sidebar. */
export type WindowArea = { id: string; label: string; element: HTMLElement | null }
/** Where a window's content is drawn. Null while it is closed or behind another tab. */
export type WindowFrame = { id: string; rect: WindowRect | null; zIndex: number }
export type ViewMenuLayout = 'float' | 'dock' | 'split' | 'focus' | 'tile'
export type ViewMenuWindow = { id: string; label: string; open: boolean }
export type { WindowTabPlacement, WindowTabPresentation }
