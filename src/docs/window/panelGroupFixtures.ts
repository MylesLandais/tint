import Activity from '@lucide/svelte/icons/activity'
import FileCode from '@lucide/svelte/icons/file-code'
import Film from '@lucide/svelte/icons/film'
import FolderTree from '@lucide/svelte/icons/folder-tree'
import Globe from '@lucide/svelte/icons/globe'
import MessageSquare from '@lucide/svelte/icons/message-square'
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
import Sparkles from '@lucide/svelte/icons/sparkles'
import Terminal from '@lucide/svelte/icons/terminal'
import type { PanelGroupTab, WindowTabPlacement, WindowTabPresentation } from '../../svelte/components/window'

export type PanelGroupLabelProfile = 'standard' | 'overflow' | 'no-icons'

export type PanelGroupScenario = {
  id: string
  label: string
  placement: WindowTabPlacement
  presentation: WindowTabPresentation
  tabCount: number
  closable: boolean
  profile: PanelGroupLabelProfile
  width: number
}

const ICONS = [FolderTree, FileCode, Activity, Terminal, MessageSquare, SlidersHorizontal, Film, Globe, Sparkles] as const
const STANDARD_TITLES = [
  'Explorer', 'Symbols', 'Activity', 'Console', 'Conversation', 'Inspector', 'Media', 'Browser', 'Canvas',
] as const
const OVERFLOW_TITLES = [
  'workspace_navigation_and_explorer_view.lua',
  'ポケモン・クエスト管理 (Unicode)',
  'very_long_diagnostic_summary_panel_with_extra_detail',
  'Changes · 14 modified files',
  'Résumé & Notes — 日本語テスト',
] as const

/** Shared deterministic fixture builder used by V0 contract tests, V2 visual regression, and the Design Lab playground. */
export function buildPanelGroupTabs(
  count: number,
  options: { closable?: boolean; profile?: PanelGroupLabelProfile } = {},
): PanelGroupTab[] {
  const { closable = true, profile = 'standard' } = options
  const out: PanelGroupTab[] = []
  for (let i = 0; i < count; i++) {
    const baseTitle = profile === 'overflow'
      ? OVERFLOW_TITLES[i % OVERFLOW_TITLES.length]!
      : STANDARD_TITLES[i % STANDARD_TITLES.length]!
    const title = i < (profile === 'overflow' ? OVERFLOW_TITLES.length : STANDARD_TITLES.length)
      ? baseTitle
      : `${baseTitle} ${i + 1}`
    out.push({
      id: `tab-${i + 1}`,
      title,
      ...(profile === 'no-icons' ? {} : { icon: ICONS[i % ICONS.length] }),
      ...(closable ? { closable: true } : {}),
      ...(i === 2 && profile !== 'no-icons' ? { badge: '3' } : {}),
    })
  }
  return out
}

/** Pairwise and high-risk PanelGroup configurations shared across docs and automated qualification. */
export const PANEL_GROUP_PAIRWISE_SCENARIOS: readonly PanelGroupScenario[] = [
  { id: 'top-icon-3', label: 'Horizontal icon tabs (default)', placement: 'top', presentation: 'icon', tabCount: 3, closable: false, profile: 'standard', width: 320 },
  { id: 'top-both-5', label: 'Horizontal icon + label tabs', placement: 'top', presentation: 'both', tabCount: 5, closable: true, profile: 'standard', width: 480 },
  { id: 'top-label-0', label: 'Empty tab group', placement: 'top', presentation: 'label', tabCount: 0, closable: false, profile: 'standard', width: 240 },
  { id: 'top-both-1', label: 'Single tab group', placement: 'top', presentation: 'both', tabCount: 1, closable: true, profile: 'standard', width: 240 },
  { id: 'bottom-icon-4', label: 'Bottom icon tabs', placement: 'bottom', presentation: 'icon', tabCount: 4, closable: false, profile: 'standard', width: 320 },
  { id: 'bottom-label-10', label: 'Bottom label overflow (10 tabs)', placement: 'bottom', presentation: 'label', tabCount: 10, closable: true, profile: 'overflow', width: 320 },
  { id: 'left-icon-6', label: 'Left compact icon tabs', placement: 'left', presentation: 'icon', tabCount: 6, closable: false, profile: 'standard', width: 280 },
  { id: 'left-both-3', label: 'Left labeled tabs', placement: 'left', presentation: 'both', tabCount: 3, closable: true, profile: 'standard', width: 360 },
  { id: 'right-icon-4', label: 'Right compact icon tabs', placement: 'right', presentation: 'icon', tabCount: 4, closable: false, profile: 'standard', width: 280 },
  { id: 'right-label-5', label: 'Right no-icon fallback', placement: 'right', presentation: 'icon', tabCount: 5, closable: true, profile: 'no-icons', width: 360 },
  { id: 'top-both-50-narrow', label: '50-tab narrow stress overflow', placement: 'top', presentation: 'both', tabCount: 50, closable: true, profile: 'overflow', width: 160 },
  { id: 'top-icon-50-wide', label: '50-tab wide icon bar', placement: 'top', presentation: 'icon', tabCount: 50, closable: false, profile: 'standard', width: 640 },
]
