import type { WindowRect } from '../../../core/window'

export type WindowItem = {
  id: string
  title: string
  /** Set to false for a window that must stay open. */
  closable?: boolean
  /** The host draws the content itself, at the rectangle `onFrames` reports. */
  external?: boolean
}
/** A place outside the stage where windows can be dropped, such as a sidebar. */
export type WindowArea = { id: string; label: string; element: HTMLElement | null }
/** Where a window's content is drawn. Null while it is closed or behind another tab. */
export type WindowFrame = { id: string; rect: WindowRect | null; zIndex: number }
export type ViewMenuLayout = 'float' | 'dock' | 'focus' | 'tile'
export type ViewMenuWindow = { id: string; label: string; open: boolean }
