/** Rules for windows that float over a stage, dock to its edges, arrange in a
 * recursive split tree, stack into tabs or attach to each other. Pure
 * functions: a view draws what `resolveWindows` returns and never moves a
 * window's content in the document. */
import {
  PRIMARY_LEAF, insertTreeLeaf, pruneTree, readTree, resizeTreeSplit, resolveTree, treeLeaves,
  type ResolvedSplitHandle, type WindowSplitEdge, type WindowTabPlacement, type WindowTabPresentation, type WindowTreeNode,
} from './split'
export { PRIMARY_LEAF }

export type WindowRect = { x: number; y: number; width: number; height: number }
export type WindowSide = 'left' | 'right' | 'bottom'
/** `float`, `split` (inside `layout.tree`), a side of the stage, or a host area. */
export type WindowPlace = 'float' | 'split' | WindowSide | `area:${string}`
export type WindowEdge = 'left' | 'right' | 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

export type WindowGroup = {
  id: string
  tabs: string[]
  active: string
  place: WindowPlace
  /** Position in the stage while floating. A negative x or y counts from the far edge. */
  rect: WindowRect
  collapsed?: boolean
  /** Share of a dock or area that holds several groups. */
  weight?: number
  /** Floating groups with the same link are attached and move together. */
  link?: string
  /** Where this group's tab bar sits. Defaults to horizontal `top`. */
  tabPlacement?: WindowTabPlacement
  /** How this group's tabs render when icons are provided. */
  tabPresentation?: WindowTabPresentation
}
/** Groups are in stacking order: the last one is in front. */
export type WindowLayout = {
  version: 1
  groups: WindowGroup[]
  sizes: Record<WindowSide, number>
  /** Optional recursive split tree for docked groups and the reserved `primary` leaf. */
  tree?: WindowTreeNode
  /** Group id temporarily expanded to fill the stage. */
  maximized?: string | null
}
export type WindowTarget = { place: WindowPlace } | { stack: string } | { split: string; edge: WindowSplitEdge }
export type WindowTabTarget =
  | { stack: string; index?: number }
  | { split: string; edge: WindowSplitEdge }
  | { place: WindowPlace; rect?: WindowRect }
export type NamedWindowLayouts = Readonly<Record<string, WindowLayout>>
export type WindowBounds = {
  stage: WindowRect
  areas?: Readonly<Record<string, WindowRect | null>>
  /** Below this stage width every window becomes a tab in one group. */
  compactBelow?: number
}
export type ResolvedGroup = WindowGroup & { bounds: WindowRect }
export type ResolvedWindows = {
  groups: ResolvedGroup[]
  /** Space the legacy side docks take from each side of the stage. */
  inset: Record<WindowSide, number>
  /** Resolved rectangle for the host primary surface (split `primary` leaf or inset stage). */
  primary: WindowRect
  /** Alias for `primary` retained for existing callers. */
  stage: WindowRect
  /** Resizable divider handles for active split nodes. */
  splits: ResolvedSplitHandle[]
  compact: boolean
  maximized: string | null
}

export const WINDOW_TITLE = 36
export const WINDOW_MIN: Readonly<{ width: number; height: number }> = { width: 260, height: 140 }
export const WINDOW_COMPACT = 620
const EDGE = 28
const SNAP = 10
const SIDES = ['left', 'right', 'bottom'] as const

export const emptyWindowLayout = (sizes: Partial<Record<WindowSide, number>> = {}): WindowLayout =>
  ({ version: 1, groups: [], sizes: { left: 360, right: 380, bottom: 160, ...sizes } })

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const isSide = (place: WindowPlace): place is WindowSide => (SIDES as readonly string[]).includes(place)
const within = (rect: WindowRect, x: number, y: number) => x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height
const patch = (layout: WindowLayout, id: string, change: (group: WindowGroup) => WindowGroup): WindowLayout =>
  ({ ...layout, groups: layout.groups.map((group) => group.id === id ? change(group) : group) })

export const windowGroup = (layout: WindowLayout, tab: string) => layout.groups.find(({ tabs }) => tabs.includes(tab))

/** A link needs two groups that still float; the split tree keeps only active `split` groups. */
function tidy(layout: WindowLayout): WindowLayout {
  const linked = (group: WindowGroup) => group.link !== undefined && group.place === 'float'
    && layout.groups.some((other) => other.id !== group.id && other.link === group.link && other.place === 'float')
  const groups = layout.groups.map((group) => {
    if (group.link === undefined || linked(group)) return group
    const { link: _, ...rest } = group
    return rest
  })
  const splitGroupIds = new Set(groups.filter((g) => g.place === 'split').map((g) => g.id))
  const nextTree = layout.tree ? pruneTree(layout.tree, splitGroupIds) : null
  // Drop tree if it no longer holds any split groups (only bare primary leaf left).
  const keepTree = nextTree && [...treeLeaves(nextTree)].some((id) => id !== PRIMARY_LEAF) ? nextTree : undefined
  const maximized = layout.maximized && groups.some((g) => g.id === layout.maximized) ? layout.maximized : undefined
  const { tree: _t, maximized: _m, ...rest } = layout
  return { ...rest, groups, ...(keepTree ? { tree: keepTree } : {}), ...(maximized ? { maximized } : {}) }
}

export function raiseWindow(layout: WindowLayout, id: string): WindowLayout {
  const group = layout.groups.find((entry) => entry.id === id)
  if (!group || layout.groups.at(-1) === group) return layout
  return { ...layout, groups: [...layout.groups.filter((entry) => entry !== group), group] }
}

/** Show a window, in front. One that is already open keeps its place. */
export function openWindow(
  layout: WindowLayout,
  tab: string,
  at: {
    place?: WindowPlace
    rect?: WindowRect
    stack?: string
    split?: { target: string; edge: WindowSplitEdge }
    tabPlacement?: WindowTabPlacement
    tabPresentation?: WindowTabPresentation
  } = {},
): WindowLayout {
  const open = windowGroup(layout, tab)
  if (open) return raiseWindow(patch(layout, open.id, (group) => ({ ...group, active: tab, collapsed: false })), open.id)
  const host = at.stack === undefined ? undefined : windowGroup(layout, at.stack)
  if (host) return raiseWindow(patch(layout, host.id, (group) => ({ ...group, tabs: [...group.tabs, tab], active: tab, collapsed: false })), host.id)
  const offset = 24 * (layout.groups.length % 6)
  const id = freeId(layout, tab)
  const group: WindowGroup = {
    id, tabs: [tab], active: tab, place: at.split ? 'split' : (at.place ?? 'float'),
    rect: at.rect ?? { x: 24 + offset, y: 24 + offset, width: 420, height: 320 },
    ...(at.tabPlacement ? { tabPlacement: at.tabPlacement } : {}),
    ...(at.tabPresentation ? { tabPresentation: at.tabPresentation } : {}),
  }
  const next: WindowLayout = { ...layout, groups: [...layout.groups, group] }
  return at.split ? splitWindow(next, id, at.split.target, at.split.edge) : next
}

function freeId(layout: WindowLayout, tab: string) {
  let id = tab
  for (let n = 2; layout.groups.some((group) => group.id === id); n++) id = `${tab}~${n}`
  return id
}

export function closeWindow(layout: WindowLayout, tab: string): WindowLayout {
  const group = windowGroup(layout, tab)
  if (!group) return layout
  if (group.tabs.length === 1) return tidy({ ...layout, groups: layout.groups.filter((entry) => entry !== group) })
  const tabs = group.tabs.filter((entry) => entry !== tab)
  const active = group.active === tab ? tabs[Math.min(group.tabs.indexOf(tab), tabs.length - 1)]! : group.active
  return patch(layout, group.id, (entry) => ({ ...entry, tabs, active }))
}

/** Take one tab out of its group into a floating window at `rect`. */
export function pullTab(layout: WindowLayout, tab: string, rect: WindowRect): WindowLayout {
  const group = windowGroup(layout, tab)
  if (!group || group.tabs.length === 1) return layout
  const rest = closeWindow(layout, tab)
  return { ...rest, groups: [...rest.groups, { id: freeId(rest, tab), tabs: [tab], active: tab, place: 'float', rect }] }
}

/** Reorder a tab inside its own group. */
export function reorderTab(layout: WindowLayout, groupId: string, fromIndex: number, toIndex: number): WindowLayout {
  const group = layout.groups.find((entry) => entry.id === groupId)
  if (!group || fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= group.tabs.length || toIndex >= group.tabs.length) return layout
  const tabs = [...group.tabs]
  const [moved] = tabs.splice(fromIndex, 1)
  tabs.splice(toIndex, 0, moved!)
  return patch(layout, groupId, (entry) => ({ ...entry, tabs }))
}

/** Move a single tab from any group into another group (at an optional index), split leaf, or place. */
export function moveTab(layout: WindowLayout, tab: string, target: WindowTabTarget): WindowLayout {
  const source = windowGroup(layout, tab)
  if (!source) return layout
  if ('stack' in target) {
    const dest = layout.groups.find((entry) => entry.id === target.stack)
    if (!dest) return layout
    if (dest.id === source.id) {
      const from = source.tabs.indexOf(tab)
      const to = target.index === undefined ? from : clamp(target.index, 0, source.tabs.length - 1)
      const reordered = reorderTab(layout, source.id, from, to)
      return raiseWindow(patch(reordered, source.id, (entry) => ({ ...entry, active: tab, collapsed: false })), source.id)
    }
    const without = closeWindow(layout, tab)
    const inserted = patch(without, dest.id, (entry) => {
      const tabs = [...entry.tabs]
      const at = target.index === undefined ? tabs.length : clamp(target.index, 0, tabs.length)
      tabs.splice(at, 0, tab)
      return { ...entry, tabs, active: tab, collapsed: false }
    })
    return raiseWindow(tidy(inserted), dest.id)
  }
  if (source.tabs.length === 1) {
    const moved = placeWindow(layout, source.id, target)
    return 'rect' in target && target.rect ? patch(moved, source.id, (entry) => ({ ...entry, rect: target.rect! })) : moved
  }
  const without = closeWindow(layout, tab)
  const id = freeId(without, tab)
  const next: WindowLayout = {
    ...without,
    groups: [...without.groups, { id, tabs: [tab], active: tab, place: 'float', rect: ('rect' in target && target.rect) ? target.rect : source.rect }],
  }
  return placeWindow(next, id, target)
}

export function placeWindow(layout: WindowLayout, id: string, target: WindowTarget): WindowLayout {
  const group = layout.groups.find((entry) => entry.id === id)
  if (!group) return layout
  if ('split' in target) {
    const moved = patch(layout, id, ({ weight: _, link: _l, collapsed: _c, ...entry }) => ({ ...entry, place: 'split' }))
    const tree = insertTreeLeaf(moved.tree, id, target.split, target.edge)
    return raiseWindow(tidy({ ...moved, tree }), id)
  }
  if ('stack' in target) {
    const host = layout.groups.find((entry) => entry.id === target.stack)
    if (!host || host === group) return layout
    const merged = { ...host, tabs: [...host.tabs, ...group.tabs], active: group.active, collapsed: false }
    return tidy({ ...layout, groups: [...layout.groups.filter((entry) => entry !== group && entry !== host), merged] })
  }
  return raiseWindow(tidy(patch(layout, id, ({ weight: _, ...entry }) => ({ ...entry, place: target.place, collapsed: target.place === 'float' ? entry.collapsed : false }))), id)
}

/** Insert or move a group into the split tree beside `target` (a group id or `'primary'`). */
export const splitWindow = (layout: WindowLayout, id: string, target: string, edge: WindowSplitEdge): WindowLayout =>
  placeWindow(layout, id, { split: target, edge })

/** Update a group's tab bar placement and/or icon/label presentation. */
export function setGroupTabs(
  layout: WindowLayout,
  id: string,
  options: { tabPlacement?: WindowTabPlacement; tabPresentation?: WindowTabPresentation },
): WindowLayout {
  return patch(layout, id, (group) => ({
    ...group,
    ...(options.tabPlacement !== undefined ? { tabPlacement: options.tabPlacement } : {}),
    ...(options.tabPresentation !== undefined ? { tabPresentation: options.tabPresentation } : {}),
  }))
}

/** Temporarily expand one group to fill the stage, or pass null to restore. */
export function maximizeWindow(layout: WindowLayout, id: string | null): WindowLayout {
  if (!id || !layout.groups.some((g) => g.id === id)) {
    const { maximized: _, ...rest } = layout
    return rest
  }
  return raiseWindow({ ...layout, maximized: id }, id)
}

/** Resize a divider inside `layout.tree`. */
export function resizeSplit(layout: WindowLayout, splitId: string, index: number, delta: number, bounds: WindowBounds): WindowLayout {
  if (!layout.tree) return layout
  const { inset } = resolveWindows({ ...layout, tree: undefined }, bounds)
  const space: WindowRect = {
    x: bounds.stage.x + inset.left,
    y: bounds.stage.y,
    width: Math.max(0, bounds.stage.width - inset.left - inset.right),
    height: Math.max(0, bounds.stage.height - inset.bottom),
  }
  const collapsed = new Set(layout.groups.filter((g) => g.place === 'split' && g.collapsed).map((g) => g.id))
  const tree = resizeTreeSplit(layout.tree, splitId, index, delta, space, WINDOW_MIN.width, WINDOW_MIN.height, collapsed, WINDOW_TITLE)
  return tree === layout.tree ? layout : { ...layout, tree }
}

export const detachWindow = (layout: WindowLayout, id: string): WindowLayout =>
  tidy(patch(layout, id, ({ link: _, ...group }) => group))

export const collapseWindow = (layout: WindowLayout, id: string, collapsed: boolean): WindowLayout =>
  patch(layout, id, (group) => ({ ...group, collapsed }))

/** Only these windows, without changing the layout they belong to. */
export function onlyWindows(layout: WindowLayout, visible: readonly string[]): WindowLayout {
  const groups = layout.groups.flatMap((group) => {
    const tabs = group.tabs.filter((tab) => visible.includes(tab))
    return tabs.length ? [{ ...group, tabs, active: tabs.includes(group.active) ? group.active : tabs[0]! }] : []
  })
  return tidy({ ...layout, groups })
}

/** Dock every floating window on the right, or float every side/split window. The bottom and areas stay. */
export function arrangeWindows(layout: WindowLayout, mode: 'float' | 'dock'): WindowLayout {
  const groups = layout.groups.map((group) => {
    if (mode === 'dock' && (group.place === 'float' || group.place === 'split')) return { ...group, place: 'right' as const, collapsed: false }
    if (mode === 'float' && (group.place === 'left' || group.place === 'right' || group.place === 'split')) return { ...group, place: 'float' as const }
    return group
  })
  return tidy({ ...layout, tree: undefined, maximized: undefined, groups })
}

/** A floating rectangle in viewport coordinates, kept inside the stage. */
function floating({ rect, collapsed }: WindowGroup, stage: WindowRect): WindowRect {
  const width = clamp(rect.width, Math.min(WINDOW_MIN.width, stage.width), stage.width)
  const height = clamp(rect.height, WINDOW_TITLE, Math.max(WINDOW_TITLE, stage.height))
  const x = rect.x < 0 ? stage.width + rect.x : rect.x
  const y = rect.y < 0 ? stage.height + rect.y : rect.y
  return {
    x: stage.x + clamp(x, 0, stage.width - width),
    y: stage.y + clamp(y, 0, Math.max(0, stage.height - (collapsed ? WINDOW_TITLE : height))),
    width, height: collapsed ? WINDOW_TITLE : height,
  }
}

function share(groups: WindowGroup[], space: WindowRect, across: boolean): ResolvedGroup[] {
  const shut = across ? 0 : groups.filter(({ collapsed }) => collapsed).length * WINDOW_TITLE
  const total = groups.reduce((sum, { collapsed, weight = 1 }) => sum + (collapsed && !across ? 0 : weight), 0) || 1
  let at = across ? space.x : space.y
  return groups.map((group) => {
    const free = (across ? space.width : space.height) - shut
    const size = group.collapsed && !across ? WINDOW_TITLE : free * (group.weight ?? 1) / total
    const bounds = across
      ? { x: at, y: group.collapsed ? space.y + space.height - WINDOW_TITLE : space.y, width: size, height: group.collapsed ? WINDOW_TITLE : space.height }
      : { x: space.x, y: at, width: space.width, height: size }
    at += size
    return { ...group, bounds }
  })
}

/** Where every group is drawn. Order follows the layout, so later groups are in front. */
export function resolveWindows(layout: WindowLayout, { stage, areas = {}, compactBelow = WINDOW_COMPACT }: WindowBounds): ResolvedWindows {
  const none = { left: 0, right: 0, bottom: 0 }
  if (stage.width < compactBelow) {
    const front = layout.groups.at(-1)
    if (!front) return { groups: [], inset: none, primary: stage, stage, splits: [], compact: true, maximized: null }
    const height = Math.round(stage.height * 0.55)
    // Keep one order, whichever window is in front.
    const tabs = layout.groups.flatMap((group) => group.tabs).sort()
    const compactStage = { ...stage, height: Math.max(0, stage.height - height) }
    return { compact: true, maximized: null, splits: [], inset: { ...none, bottom: height },
      primary: compactStage, stage: compactStage,
      groups: [{
        ...front, tabs, collapsed: false, bounds: { x: stage.x, y: stage.y + stage.height - height, width: stage.width, height },
      }] }
  }
  const maximized = layout.maximized && layout.groups.some((g) => g.id === layout.maximized) ? layout.maximized : null
  const treeSet = treeLeaves(layout.tree)
  // A window in an area that is not on screen, or a split group missing from the tree, floats so it stays reachable.
  const place = (group: WindowGroup): WindowPlace => {
    if (group.place.startsWith('area:') && !areas[group.place.slice(5)]) return 'float'
    if (group.place === 'split' && (!layout.tree || !treeSet.has(group.id))) return 'float'
    return group.place
  }
  const at = (where: WindowPlace) => layout.groups.filter((group) => place(group) === where)
  // Keep a dock's order by id: raising a docked window must not move it.
  const docked = (where: WindowPlace) => at(where).sort((a, b) => a.id < b.id ? -1 : 1)
  const most = stage.width * 0.45
  const inset = {
    left: at('left').length ? clamp(layout.sizes.left, WINDOW_MIN.width, most) : 0,
    right: at('right').length ? clamp(layout.sizes.right, WINDOW_MIN.width, most) : 0,
    bottom: 0,
  }
  const low = docked('bottom')
  if (low.length) inset.bottom = low.every(({ collapsed }) => collapsed) ? WINDOW_TITLE : clamp(layout.sizes.bottom, 96, stage.height * 0.7)
  const found = new Map<string, WindowRect>()
  const add = (groups: ResolvedGroup[]) => { for (const { id, bounds } of groups) found.set(id, bounds) }
  add(share(docked('left'), { ...stage, width: inset.left }, false))
  add(share(docked('right'), { ...stage, x: stage.x + stage.width - inset.right, width: inset.right }, false))
  add(share(low, { x: stage.x + inset.left, y: stage.y + stage.height - inset.bottom, width: stage.width - inset.left - inset.right, height: inset.bottom }, true))
  for (const [id, rect] of Object.entries(areas)) if (rect) add(share(docked(`area:${id}`), rect, false))
  const innerStage: WindowRect = {
    x: stage.x + inset.left,
    y: stage.y,
    width: Math.max(0, stage.width - inset.left - inset.right),
    height: Math.max(0, stage.height - inset.bottom),
  }
  let resolvedStage = innerStage
  let splits: ResolvedSplitHandle[] = []
  if (layout.tree && !maximized) {
    const collapsedSplits = new Set(at('split').filter((group) => group.collapsed).map((group) => group.id))
    const resolved = resolveTree(layout.tree, innerStage, WINDOW_MIN.width, WINDOW_MIN.height, collapsedSplits, WINDOW_TITLE)
    for (const [id, rect] of resolved.rects) found.set(id, rect)
    if (resolved.primary) resolvedStage = resolved.primary
    splits = resolved.handles
  }
  for (const group of at('float')) found.set(group.id, floating(group, stage))
  if (maximized) {
    for (const group of at('split')) found.set(group.id, floating(group, stage))
    found.set(maximized, stage)
  }
  return {
    compact: false, inset, primary: resolvedStage, stage: resolvedStage, splits, maximized,
    groups: layout.groups.map((group) => ({ ...group, place: place(group), bounds: found.get(group.id) ?? floating(group, stage) })),
  }
}

/** Edge split band inside a target rectangle (24% of each edge, capped at 72px). */
function splitEdgeIn(rect: WindowRect, pointer: { x: number; y: number }): WindowSplitEdge | null {
  if (!within(rect, pointer.x, pointer.y)) return null
  const bandX = Math.min(72, rect.width * 0.24)
  const bandY = Math.min(72, rect.height * 0.24)
  if (pointer.x < rect.x + bandX) return 'left'
  if (pointer.x >= rect.x + rect.width - bandX) return 'right'
  if (pointer.y < rect.y + bandY) return 'top'
  if (pointer.y >= rect.y + rect.height - bandY) return 'bottom'
  return null
}

/** What dropping the dragged group here would do. Null leaves it floating. */
export function windowTarget(layout: WindowLayout, id: string, pointer: { x: number; y: number }, bounds: WindowBounds): WindowTarget | null {
  for (const [area, rect] of Object.entries(bounds.areas ?? {})) if (rect && within(rect, pointer.x, pointer.y)) return { place: `area:${area}` }
  const resolved = resolveWindows(layout, bounds)
  const under = [...resolved.groups].reverse().find((group) => group.id !== id && within(group.bounds, pointer.x, pointer.y))
  if (under) {
    const placement = under.tabPlacement ?? 'top'
    const onTitle = placement === 'bottom'
      ? pointer.y >= under.bounds.y + under.bounds.height - WINDOW_TITLE
      : placement === 'left'
        ? pointer.x < under.bounds.x + WINDOW_TITLE
        : placement === 'right'
          ? pointer.x >= under.bounds.x + under.bounds.width - WINDOW_TITLE
          : pointer.y < under.bounds.y + WINDOW_TITLE
    if (onTitle) return { stack: under.id }
    if (under.place === 'split') {
      const edge = splitEdgeIn(under.bounds, pointer)
      if (edge) return { split: under.id, edge }
      return { stack: under.id }
    }
  }
  if (layout.tree) {
    const edge = splitEdgeIn(resolved.primary, pointer)
    if (edge) return { split: PRIMARY_LEAF, edge }
  }
  const { x, y, width, height } = bounds.stage
  if (pointer.x < x + EDGE) return { place: 'left' }
  if (pointer.x >= x + width - EDGE) return { place: 'right' }
  if (pointer.y >= y + height - EDGE) return { place: 'bottom' }
  return null
}

const linkOf = (group: WindowGroup) => (other: WindowGroup) => other.id === group.id || (group.link !== undefined && other.link === group.link)
const overlaps = (a: number, aSize: number, b: number, bSize: number) => a < b + bSize && b < a + aSize

/** Move a floating group, and those attached to it, by a distance from `from`. */
export function dragWindow(from: WindowLayout, id: string, dx: number, dy: number, bounds: WindowBounds, snap = true): WindowLayout {
  const group = from.groups.find((entry) => entry.id === id)
  if (!group) return from
  const { stage } = bounds
  const shown = resolveWindows(from, bounds).groups
  const moving = shown.filter((entry) => entry.place === 'float' && linkOf(group)(entry))
  const lead = shown.find((entry) => entry.id === id)
  if (!lead || lead.place !== 'float') return from
  const left = Math.min(...moving.map((entry) => entry.bounds.x)), top = Math.min(...moving.map((entry) => entry.bounds.y))
  const right = Math.max(...moving.map((entry) => entry.bounds.x + entry.bounds.width)), bottom = Math.max(...moving.map((entry) => entry.bounds.y + entry.bounds.height))
  dx = clamp(dx, Math.min(0, stage.x - left), Math.max(0, stage.x + stage.width - right))
  dy = clamp(dy, Math.min(0, stage.y - top), Math.max(0, stage.y + stage.height - bottom))
  if (snap) {
    const others = shown.filter((entry) => entry.place === 'float' && !moving.includes(entry)).map((entry) => entry.bounds)
    const box = { x: lead.bounds.x + dx, y: lead.bounds.y + dy, width: lead.bounds.width, height: lead.bounds.height }
    dx += pull(box, others, 'x', 'width', 'y', 'height')
    dy += pull({ ...box, x: lead.bounds.x + dx }, others, 'y', 'height', 'x', 'width')
  }
  const ids = new Set(moving.map((entry) => entry.id))
  return { ...from, groups: from.groups.map((entry) => {
    if (!ids.has(entry.id)) return entry
    const { bounds: at } = moving.find((item) => item.id === entry.id)!
    return { ...entry, place: 'float', rect: { ...entry.rect, x: at.x - stage.x + dx, y: at.y - stage.y + dy } }
  }) }
}

/** Shortest distance that lines this box up with a neighbour, or 0. */
function pull(box: WindowRect, others: WindowRect[], at: 'x' | 'y', size: 'width' | 'height', cross: 'x' | 'y', crossSize: 'width' | 'height'): number {
  let best = 0, distance = SNAP + 1
  const near = (value: number) => { if (Math.abs(value) < distance) { distance = Math.abs(value); best = value } }
  for (const other of others) {
    if (!overlaps(box[cross] - SNAP, box[crossSize] + SNAP * 2, other[cross], other[crossSize])) continue
    near(other[at] + other[size] - box[at])
    near(other[at] - box[at] - box[size])
    // Level edges only count between windows that are side by side.
    if (!overlaps(box[at], box[size], other[at], other[size])) continue
    near(other[at] - box[at])
    near(other[at] + other[size] - box[at] - box[size])
  }
  return best
}

const touch = (a: WindowRect, b: WindowRect) =>
  ((Math.abs(a.x + a.width - b.x) < 1 || Math.abs(b.x + b.width - a.x) < 1) && overlaps(a.y, a.height, b.y, b.height))
  || ((Math.abs(a.y + a.height - b.y) < 1 || Math.abs(b.y + b.height - a.y) < 1) && overlaps(a.x, a.width, b.x, b.width))

/** Attach a dropped group to the floating windows whose edges it touches. */
export function attachWindow(layout: WindowLayout, id: string, bounds: WindowBounds): WindowLayout {
  const shown = resolveWindows(layout, bounds).groups.filter((group) => group.place === 'float')
  const group = shown.find((entry) => entry.id === id)
  if (!group) return layout
  const joined = shown.filter((entry) => entry.id !== id && touch(entry.bounds, group.bounds))
  if (!joined.length) return layout
  const links = new Set([group, ...joined].flatMap(({ link }) => link ?? []))
  const members = new Set([group, ...joined].map((entry) => entry.id))
  const link = [...links][0] ?? id
  return { ...layout, groups: layout.groups.map((entry) => members.has(entry.id) || (entry.link !== undefined && links.has(entry.link)) ? { ...entry, link } : entry) }
}

/** Resize by a distance from `from`. A shared edge moves both attached windows;
 * a docked window changes its dock, or its share of it. */
export function resizeWindow(from: WindowLayout, id: string, edge: WindowEdge, dx: number, dy: number, bounds: WindowBounds): WindowLayout {
  const { groups: shown, inset } = resolveWindows(from, bounds)
  const group = shown.find((entry) => entry.id === id)
  if (!group) return from
  const { stage } = bounds
  if (isSide(group.place) || group.place.startsWith('area:')) {
    const side = group.place
    if (side === 'left' && edge === 'right') return { ...from, sizes: { ...from.sizes, left: clamp(inset.left + dx, WINDOW_MIN.width, stage.width * 0.45) } }
    if (side === 'right' && edge === 'left') return { ...from, sizes: { ...from.sizes, right: clamp(inset.right - dx, WINDOW_MIN.width, stage.width * 0.45) } }
    if (side === 'bottom' && edge === 'top') return { ...from, sizes: { ...from.sizes, bottom: clamp(inset.bottom - dy, 96, stage.height * 0.7) } }
    const across = side === 'bottom'
    if (edge !== (across ? 'right' : 'bottom')) return from
    const row = shown.filter((entry) => entry.place === side).sort((a, b) => a.id < b.id ? -1 : 1)
    const next = row[row.findIndex((entry) => entry.id === id) + 1]
    if (!next || next.collapsed || group.collapsed) return from
    const size = across ? 'width' : 'height', least = across ? WINDOW_MIN.width : WINDOW_MIN.height
    const both = group.bounds[size] + next.bounds[size]
    const first = both < least * 2 ? both / 2 : clamp(group.bounds[size] + (across ? dx : dy), least, both - least)
    const open = row.filter((entry) => !entry.collapsed)
    const total = open.reduce((sum, entry) => sum + entry.bounds[size], 0)
    const share = (entry: ResolvedGroup) => (entry.id === id ? first : entry.id === next.id ? both - first : entry.bounds[size]) / total * open.length
    return { ...from, groups: from.groups.map((entry) => {
      const drawn = open.find((item) => item.id === entry.id)
      return drawn ? { ...entry, weight: share(drawn) } : entry
    }) }
  }
  const box = group.bounds, others = shown.filter((entry) => entry.place === 'float' && entry.id !== id && linkOf(group)(entry))
  const changed = new Map<string, WindowRect>([[id, { ...box }]])
  const move = (axis: 'x' | 'y', far: boolean, delta: number) => {
    const size = axis === 'x' ? 'width' : 'height', least = WINDOW_MIN[size]
    const line = box[axis] + (far ? box[size] : 0)
    const facing = others.filter((entry) => !entry.collapsed || axis === 'x').filter((entry) =>
      Math.abs(entry.bounds[axis] + (far ? 0 : entry.bounds[size]) - line) < 1)
    const grow = far ? delta : -delta
    const room = far ? stage[axis] + stage[size] - line : line - stage[axis]
    const most = facing.length ? Math.min(...facing.map((entry) => entry.bounds[size] - least)) : room
    const by = clamp(grow, Math.min(0, least - box[size]), Math.max(0, most))
    const own = changed.get(id)!
    own[size] = box[size] + by
    if (!far) own[axis] = box[axis] - by
    for (const entry of facing) {
      const rect = changed.get(entry.id) ?? { ...entry.bounds }
      rect[size] = entry.bounds[size] - by
      if (far) rect[axis] = entry.bounds[axis] + by
      changed.set(entry.id, rect)
    }
  }
  if (edge.includes('left')) move('x', false, dx)
  if (edge.includes('right')) move('x', true, dx)
  if (!group.collapsed && edge.includes('top')) move('y', false, dy)
  if (!group.collapsed && edge.includes('bottom')) move('y', true, dy)
  return { ...from, groups: from.groups.map((entry) => {
    const rect = changed.get(entry.id)
    if (!rect) return entry
    return { ...entry, rect: { x: rect.x - stage.x, y: rect.y - stage.y, width: rect.width, height: entry.collapsed ? entry.rect.height : rect.height } }
  }) }
}

/** Read a saved layout. Anything that does not fit the format is refused whole;
 * windows that no longer exist are dropped. */
export function readWindowLayout(value: unknown, known: (tab: string) => boolean): WindowLayout | null {
  const object = (entry: unknown): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null
  const number = (entry: unknown): entry is number => typeof entry === 'number' && Number.isFinite(entry)
  if (!object(value) || value.version !== 1 || !Array.isArray(value.groups) || value.groups.length > 64 || !object(value.sizes)) return null
  const sizes = value.sizes
  if (!SIDES.every((side) => number(sizes[side]))) return null
  const seen = new Set<string>(), ids = new Set<string>(), groups: WindowGroup[] = []
  const placements = new Set(['top', 'bottom', 'left', 'right'])
  const presentations = new Set(['icon', 'label', 'both'])
  for (const entry of value.groups as unknown[]) {
    if (!object(entry) || typeof entry.id !== 'string' || ids.has(entry.id) || !Array.isArray(entry.tabs) || !object(entry.rect)) return null
    const { x, y, width, height } = entry.rect
    if (![x, y, width, height].every(number) || typeof entry.place !== 'string') return null
    if (entry.place !== 'float' && entry.place !== 'split' && !isSide(entry.place as WindowPlace) && !entry.place.startsWith('area:')) return null
    ids.add(entry.id)
    const tabs = (entry.tabs as unknown[]).filter((tab): tab is string => typeof tab === 'string' && !seen.has(tab) && known(tab))
    for (const tab of tabs) seen.add(tab)
    if (!tabs.length) continue
    groups.push({
      id: entry.id, tabs, active: tabs.includes(entry.active as string) ? entry.active as string : tabs[0]!, place: entry.place as WindowPlace,
      rect: { x, y, width, height } as WindowRect,
      ...(entry.collapsed === true ? { collapsed: true } : {}),
      ...(number(entry.weight) && entry.weight > 0 ? { weight: entry.weight } : {}),
      ...(typeof entry.link === 'string' ? { link: entry.link } : {}),
      ...(typeof entry.tabPlacement === 'string' && placements.has(entry.tabPlacement) ? { tabPlacement: entry.tabPlacement as WindowTabPlacement } : {}),
      ...(typeof entry.tabPresentation === 'string' && presentations.has(entry.tabPresentation) ? { tabPresentation: entry.tabPresentation as WindowTabPresentation } : {}),
    })
  }
  const splitIds = new Set(groups.filter((g) => g.place === 'split').map((g) => g.id))
  const tree = value.tree !== undefined ? readTree(value.tree, splitIds) ?? undefined : undefined
  const maximized = typeof value.maximized === 'string' && groups.some((g) => g.id === value.maximized) ? value.maximized : undefined
  return tidy({
    version: 1, groups, sizes: { left: sizes.left as number, right: sizes.right as number, bottom: sizes.bottom as number },
    ...(tree ? { tree } : {}),
    ...(maximized ? { maximized } : {}),
  })
}

const MAX_NAMED_LAYOUTS = 32

/** Store a personal named layout preset (pure, storage-agnostic). */
export function saveNamedLayout(layouts: NamedWindowLayouts, name: string, layout: WindowLayout): NamedWindowLayouts {
  const key = name.trim()
  if (!key) return layouts
  return { ...layouts, [key]: tidy(layout) }
}

/** Retrieve a named layout preset, optionally filtering to currently known tabs. */
export function loadNamedLayout(
  layouts: NamedWindowLayouts,
  name: string,
  known?: (tab: string) => boolean,
): WindowLayout | null {
  const stored = layouts[name.trim()]
  if (!stored) return null
  return known ? readWindowLayout(stored, known) : stored
}

/** Remove a named layout preset. */
export function deleteNamedLayout(layouts: NamedWindowLayouts, name: string): NamedWindowLayouts {
  const key = name.trim()
  if (!(key in layouts)) return layouts
  const { [key]: _, ...rest } = layouts
  return rest
}

/** Validate a persisted map of named layouts, dropping malformed entries. */
export function readNamedLayouts(value: unknown, known: (tab: string) => boolean): NamedWindowLayouts {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: Record<string, WindowLayout> = {}
  let count = 0
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= MAX_NAMED_LAYOUTS) break
    const name = key.trim()
    if (!name) continue
    const parsed = readWindowLayout(raw, known)
    if (parsed) { out[name] = parsed; count++ }
  }
  return out
}
