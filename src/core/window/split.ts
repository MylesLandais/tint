/** Recursive split tree for docked window layouts. Pure functions with no DOM
 * or framework dependencies. Leaves are either a `WindowGroup` id or the
 * reserved `primary` leaf for host primary content. */
import type { WindowRect } from './layout'

export const PRIMARY_LEAF = 'primary' as const
export type WindowSplitDirection = 'horizontal' | 'vertical'
export type WindowSplitEdge = 'left' | 'right' | 'top' | 'bottom'
export type WindowTabPlacement = 'top' | 'bottom' | 'left' | 'right'
export type WindowTabPresentation = 'icon' | 'label' | 'both'

export type WindowSplitLeaf = { kind: 'group'; id: string } | { kind: 'primary' }
export type WindowSplitNode = {
  kind: 'split'
  id: string
  direction: WindowSplitDirection
  children: WindowTreeNode[]
  weights: number[]
}
export type WindowTreeNode = WindowSplitLeaf | WindowSplitNode

export type ResolvedSplitHandle = {
  splitId: string
  index: number
  direction: WindowSplitDirection
  rect: WindowRect
  firstSize: number
  secondSize: number
}

export type ResolvedTree = {
  rects: Map<string, WindowRect>
  primary: WindowRect | null
  handles: ResolvedSplitHandle[]
}

const MAX_DEPTH = 12
const MAX_NODES = 64
const HANDLE_THICKNESS = 6

const edgeDirection = (edge: WindowSplitEdge): WindowSplitDirection =>
  edge === 'left' || edge === 'right' ? 'horizontal' : 'vertical'
const edgeBefore = (edge: WindowSplitEdge): boolean => edge === 'left' || edge === 'top'
const leafKey = (leaf: WindowSplitLeaf): string => leaf.kind === 'primary' ? PRIMARY_LEAF : leaf.id
const normalizeTarget = (target: string): string => target === 'stage' ? PRIMARY_LEAF : target

/** All leaf ids (`group` ids plus `'primary'` if present) in a tree. */
export function treeLeaves(node: WindowTreeNode | undefined | null): Set<string> {
  const out = new Set<string>()
  const walk = (entry: WindowTreeNode) => {
    if (entry.kind === 'split') entry.children.forEach(walk)
    else out.add(leafKey(entry))
  }
  if (node) walk(node)
  return out
}

function splitIds(node: WindowTreeNode | undefined | null): Set<string> {
  const out = new Set<string>()
  const walk = (entry: WindowTreeNode) => {
    if (entry.kind !== 'split') return
    out.add(entry.id)
    entry.children.forEach(walk)
  }
  if (node) walk(node)
  return out
}

function nextSplitId(existing: Set<string>, base = 'split'): string {
  for (let n = 1; ; n++) {
    const id = `${base}-${n}`
    if (!existing.has(id)) return id
  }
}

function isCollapsedSubtree(node: WindowTreeNode, collapsed?: ReadonlySet<string>): boolean {
  if (!collapsed?.size) return false
  if (node.kind === 'primary') return false
  if (node.kind === 'group') return collapsed.has(node.id)
  return node.children.every((child) => isCollapsedSubtree(child, collapsed))
}

/** Drop group leaves not in `keep`, collapsing single-child splits. */
export function pruneTree(node: WindowTreeNode | undefined | null, keep: Set<string>): WindowTreeNode | null {
  if (!node) return null
  if (node.kind === 'primary') return node
  if (node.kind === 'group') return keep.has(node.id) ? node : null
  const children: WindowTreeNode[] = []
  const weights: number[] = []
  for (let i = 0; i < node.children.length; i++) {
    const kept = pruneTree(node.children[i]!, keep)
    if (kept) {
      children.push(kept)
      weights.push(node.weights[i] ?? 1)
    }
  }
  if (!children.length) return null
  if (children.length === 1) return children[0]!
  return { ...node, children, weights }
}

/** Insert or move `groupId` beside `target` (`groupId` or `'primary'`, with `'stage'` accepted as alias) at `edge`. */
export function insertTreeLeaf(
  tree: WindowTreeNode | undefined | null,
  groupId: string,
  target: string,
  edge: WindowSplitEdge,
): WindowTreeNode {
  const leaf: WindowSplitLeaf = { kind: 'group', id: groupId }
  const direction = edgeDirection(edge)
  const before = edgeBefore(edge)
  const normalizedTarget = normalizeTarget(target)

  // Remove any existing occurrence of groupId first so a move never duplicates leaves.
  const withoutMoving = tree ? pruneTree(tree, new Set([...treeLeaves(tree)].filter((id) => id !== groupId))) : null
  if (!withoutMoving) {
    const other: WindowSplitLeaf = normalizedTarget === PRIMARY_LEAF || normalizedTarget === groupId ? { kind: 'primary' } : { kind: 'group', id: normalizedTarget }
    return { kind: 'split', id: 'split-1', direction, children: before ? [leaf, other] : [other, leaf], weights: [1, 1] }
  }
  const ids = splitIds(withoutMoving)
  const effectiveTarget = treeLeaves(withoutMoving).has(normalizedTarget) ? normalizedTarget : [...treeLeaves(withoutMoving)][0]!

  let inserted = false
  const visit = (node: WindowTreeNode): WindowTreeNode => {
    if (node.kind !== 'split') {
      if (leafKey(node) !== effectiveTarget) return node
      inserted = true
      return {
        kind: 'split',
        id: nextSplitId(ids),
        direction,
        children: before ? [leaf, node] : [node, leaf],
        weights: [1, 1],
      }
    }
    if (node.direction === direction) {
      const idx = node.children.findIndex((child) => child.kind !== 'split' && leafKey(child) === effectiveTarget)
      if (idx >= 0) {
        inserted = true
        const weight = (node.weights[idx] ?? 1) / 2
        const at = before ? idx : idx + 1
        const children = [...node.children]
        const weights = [...node.weights]
        weights[idx] = weight
        children.splice(at, 0, leaf)
        weights.splice(at, 0, weight)
        return { ...node, children, weights }
      }
    }
    return { ...node, children: node.children.map(visit) }
  }

  const next = visit(withoutMoving)
  if (inserted) return next
  return { kind: 'split', id: nextSplitId(ids), direction, children: before ? [leaf, next] : [next, leaf], weights: [1, 1] }
}

/** Allocate pixel lengths along one axis, shrinking minimums proportionally on small stages. */
function allocate(weights: readonly number[], total: number, minSize: number): number[] {
  const count = weights.length
  if (!count) return []
  if (total <= 0) return weights.map(() => 0)
  const floor = Math.min(minSize, total / count)
  const sum = weights.reduce((acc, w) => acc + (w > 0 ? w : 1), 0) || count
  const raw = weights.map((w) => (total * (w > 0 ? w : 1)) / sum)
  // Enforce proportional floor without exceeding total.
  const sizes = [...raw]
  let deficit = 0
  let slackTotal = 0
  for (let i = 0; i < count; i++) {
    if (sizes[i]! < floor) {
      deficit += floor - sizes[i]!
      sizes[i] = floor
    } else {
      slackTotal += sizes[i]! - floor
    }
  }
  if (deficit > 0 && slackTotal > 0) {
    for (let i = 0; i < count; i++) {
      const slack = sizes[i]! - floor
      if (slack > 0) sizes[i] = sizes[i]! - deficit * (slack / slackTotal)
    }
  }
  return sizes
}

function allocateAxis(
  weights: readonly number[],
  total: number,
  minSize: number,
  collapsedFlags: readonly boolean[],
  collapsedSize: number,
): number[] {
  const collapsedCount = collapsedFlags.filter(Boolean).length
  if (collapsedCount === 0) return allocate(weights, total, minSize)
  if (collapsedCount === weights.length) return weights.map(() => (total > 0 ? total / weights.length : 0))
  const strip = Math.min(collapsedSize, total / weights.length)
  const openWeights: number[] = []
  for (let i = 0; i < weights.length; i++) if (!collapsedFlags[i]) openWeights.push(weights[i] ?? 1)
  const openSizes = allocate(openWeights, Math.max(0, total - collapsedCount * strip), minSize)
  let openIndex = 0
  return weights.map((_, i) => (collapsedFlags[i] ? strip : (openSizes[openIndex++] ?? 0)))
}

/** Project a split tree into concrete group rectangles, primary rectangle, and divider handles. */
export function resolveTree(
  node: WindowTreeNode,
  space: WindowRect,
  minWidth: number,
  minHeight: number,
  collapsedGroups?: ReadonlySet<string>,
  collapsedSize = 36,
): ResolvedTree {
  const rects = new Map<string, WindowRect>()
  const handles: ResolvedSplitHandle[] = []
  let primary: WindowRect | null = null

  const walk = (entry: WindowTreeNode, box: WindowRect) => {
    if (entry.kind === 'primary') { primary = box; return }
    if (entry.kind === 'group') { rects.set(entry.id, box); return }
    const across = entry.direction === 'horizontal'
    const total = across ? box.width : box.height
    const collapsedFlags = entry.children.map((child) => isCollapsedSubtree(child, collapsedGroups))
    const sizes = allocateAxis(entry.weights, total, across ? minWidth : minHeight, collapsedFlags, collapsedSize)
    let cursor = across ? box.x : box.y
    for (let i = 0; i < entry.children.length; i++) {
      const size = sizes[i] ?? 0
      const childBox: WindowRect = across
        ? { x: cursor, y: box.y, width: size, height: box.height }
        : { x: box.x, y: cursor, width: box.width, height: size }
      walk(entry.children[i]!, childBox)
      if (i + 1 < entry.children.length && !collapsedFlags[i] && !collapsedFlags[i + 1]) {
        const line = cursor + size
        const half = HANDLE_THICKNESS / 2
        handles.push({
          splitId: entry.id,
          index: i,
          direction: entry.direction,
          rect: across
            ? { x: line - half, y: box.y, width: HANDLE_THICKNESS, height: box.height }
            : { x: box.x, y: line - half, width: box.width, height: HANDLE_THICKNESS },
          firstSize: size,
          secondSize: sizes[i + 1] ?? 0,
        })
      }
      cursor += size
    }
  }
  walk(node, space)
  return { rects, primary, handles }
}

/** Resize the divider between `children[index]` and `children[index + 1]` by `delta` pixels. */
export function resizeTreeSplit(
  tree: WindowTreeNode,
  splitId: string,
  index: number,
  delta: number,
  space: WindowRect,
  minWidth: number,
  minHeight: number,
  collapsedGroups?: ReadonlySet<string>,
  collapsedSize = 36,
): WindowTreeNode {
  if (!Number.isFinite(delta) || delta === 0) return tree
  const visit = (entry: WindowTreeNode, box: WindowRect): WindowTreeNode => {
    if (entry.kind !== 'split') return entry
    const across = entry.direction === 'horizontal'
    const total = across ? box.width : box.height
    const minSize = across ? minWidth : minHeight
    const collapsedFlags = entry.children.map((child) => isCollapsedSubtree(child, collapsedGroups))
    const sizes = allocateAxis(entry.weights, total, minSize, collapsedFlags, collapsedSize)
    if (entry.id === splitId && index >= 0 && index + 1 < entry.children.length) {
      if (collapsedFlags[index] || collapsedFlags[index + 1]) return entry
      const first = sizes[index]!, second = sizes[index + 1]!
      const pair = first + second
      const floor = Math.min(minSize, pair / 2)
      const nextFirst = Math.max(floor, Math.min(pair - floor, first + delta))
      const nextSecond = pair - nextFirst
      const sumWeights = (entry.weights[index] ?? 1) + (entry.weights[index + 1] ?? 1)
      if (pair <= 0 || sumWeights <= 0) return entry
      const weights = [...entry.weights]
      weights[index] = (nextFirst / pair) * sumWeights
      weights[index + 1] = (nextSecond / pair) * sumWeights
      return { ...entry, weights }
    }
    let cursor = across ? box.x : box.y
    let changed = false
    const children = entry.children.map((child, i) => {
      const size = sizes[i] ?? 0
      const childBox: WindowRect = across
        ? { x: cursor, y: box.y, width: size, height: box.height }
        : { x: box.x, y: cursor, width: box.width, height: size }
      cursor += size
      const next = visit(child, childBox)
      if (next !== child) changed = true
      return next
    })
    return changed ? { ...entry, children } : entry
  }
  return visit(tree, space)
}

/** Validate a serialized split tree, dropping unknown group ids and collapsing empty splits.
 * Accepts both `'primary'` and legacy `'stage'` leaves, normalizing to `'primary'`. */
export function readTree(value: unknown, knownGroups: Set<string>): WindowTreeNode | null {
  let count = 0
  let hasPrimary = false
  const seenGroups = new Set<string>()
  const seenSplits = new Set<string>()

  const parse = (entry: unknown, depth: number): WindowTreeNode | null => {
    if (depth > MAX_DEPTH || ++count > MAX_NODES || typeof entry !== 'object' || entry === null) return null
    const raw = entry as Record<string, unknown>
    if (raw.kind === 'primary' || raw.kind === 'stage') {
      if (hasPrimary) return null
      hasPrimary = true
      return { kind: 'primary' }
    }
    if (raw.kind === 'group') {
      if (typeof raw.id !== 'string' || !knownGroups.has(raw.id) || seenGroups.has(raw.id)) return null
      seenGroups.add(raw.id)
      return { kind: 'group', id: raw.id }
    }
    if (raw.kind === 'split') {
      if (typeof raw.id !== 'string' || !raw.id || seenSplits.has(raw.id)) return null
      if (raw.direction !== 'horizontal' && raw.direction !== 'vertical') return null
      if (!Array.isArray(raw.children) || !Array.isArray(raw.weights) || raw.children.length !== raw.weights.length) return null
      seenSplits.add(raw.id)
      const children: WindowTreeNode[] = []
      const weights: number[] = []
      for (let i = 0; i < raw.children.length; i++) {
        const w = raw.weights[i]
        if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0) return null
        const child = parse(raw.children[i], depth + 1)
        if (child) {
          children.push(child)
          weights.push(w)
        }
      }
      if (!children.length) return null
      if (children.length === 1) return children[0]!
      return { kind: 'split', id: raw.id, direction: raw.direction, children, weights }
    }
    return null
  }
  return parse(value, 0)
}
