import type { Snippet } from 'svelte'

export type MenuItem = {
  id: string
  label: string | Snippet
  /** Supply a single glyph on every item for a compact picker. Keep label accessible. */
  symbol?: string
  selected?: boolean
  disabled?: boolean
  danger?: boolean
  onSelect?: () => void
}

export type MenuSeparator = { id: string; type: 'separator' }

export type MenuTriggerProps = {
  id: string
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls': string
  'data-tint-trigger': string
  onclick: (event: MouseEvent) => void
}
