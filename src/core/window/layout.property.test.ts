import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  PRIMARY_LEAF, WINDOW_TITLE, arrangeWindows, attachWindow, closeWindow, collapseWindow,
  deleteNamedLayout, detachWindow, dragWindow, emptyWindowLayout, loadNamedLayout, maximizeWindow,
  moveTab, onlyWindows, openWindow, placeWindow, pullTab, readNamedLayouts, readWindowLayout,
  reorderTab, resizeSplit, resizeWindow, resolveWindows, saveNamedLayout, setGroupTabs,
  splitWindow, treeLeaves, windowGroup,
  type WindowBounds, type WindowEdge, type WindowLayout, type WindowPlace, type WindowSplitEdge,
  type WindowTabPlacement, type WindowTabPresentation, type WindowTreeNode,
} from './index'

const VIEW_POOL = ['scripts', 'state', 'console', 'editor', 'chat', 'media', 'embed', 'canvas'] as const
const KNOWN = (tab: string) => (VIEW_POOL as readonly string[]).includes(tab)
const SPLIT_EDGES: readonly WindowSplitEdge[] = ['left', 'right', 'top', 'bottom']
const PLACES: readonly WindowPlace[] = ['float', 'left', 'right', 'bottom', 'area:nav']
const RESIZE_EDGES: readonly WindowEdge[] = ['left', 'right', 'top', 'bottom', 'top-left', 'bottom-right']
const TAB_PLACEMENTS: readonly WindowTabPlacement[] = ['top', 'bottom', 'left', 'right']
const TAB_PRESENTATIONS: readonly WindowTabPresentation[] = ['icon', 'label', 'both']

const DESKTOP_BOUNDS: WindowBounds = {
  stage: { x: 0, y: 0, width: 1920, height: 1080 },
  areas: { nav: { x: 0, y: 0, width: 240, height: 1080 } },
}
const COMPACT_BOUNDS: WindowBounds = {
  stage: { x: 0, y: 0, width: 1280, height: 720 },
  areas: { nav: { x: 0, y: 0, width: 220, height: 720 } },
}
const MOBILE_BOUNDS: WindowBounds = {
  stage: { x: 0, y: 0, width: 390, height: 844 },
}

type Op =
  | { type: 'open'; tab: string; mode: 'float' | 'left' | 'right' | 'bottom' | 'split' | 'stack'; edge: WindowSplitEdge; stackIdx: number }
  | { type: 'close'; tab: string }
  | { type: 'place'; groupIdx: number; place: WindowPlace }
  | { type: 'split'; groupIdx: number; targetIdx: number; edge: WindowSplitEdge; targetPrimary: boolean }
  | { type: 'stack'; fromIdx: number; toIdx: number }
  | { type: 'moveTabStack'; tab: string; toIdx: number; index: number }
  | { type: 'moveTabSplit'; tab: string; edge: WindowSplitEdge; targetPrimary: boolean; targetIdx: number }
  | { type: 'moveTabPlace'; tab: string; place: WindowPlace }
  | { type: 'reorderTab'; groupIdx: number; from: number; to: number }
  | { type: 'pullTab'; tab: string; x: number; y: number }
  | { type: 'collapse'; groupIdx: number; collapsed: boolean }
  | { type: 'maximize'; groupIdx: number; clear: boolean }
  | { type: 'resizeSplit'; handleIdx: number; delta: number }
  | { type: 'drag'; groupIdx: number; dx: number; dy: number }
  | { type: 'resize'; groupIdx: number; edge: WindowEdge; dx: number; dy: number }
  | { type: 'attach'; groupIdx: number }
  | { type: 'detach'; groupIdx: number }
  | { type: 'setTabs'; groupIdx: number; placement: WindowTabPlacement; presentation: WindowTabPresentation }
  | { type: 'arrange'; mode: 'float' | 'dock' }

const viewArb = fc.constantFrom(...VIEW_POOL)
const edgeArb = fc.constantFrom(...SPLIT_EDGES)
const placeArb = fc.constantFrom(...PLACES)
const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ type: fc.constant('open' as const), tab: viewArb, mode: fc.constantFrom('float' as const, 'left' as const, 'right' as const, 'bottom' as const, 'split' as const, 'stack' as const), edge: edgeArb, stackIdx: fc.nat(8) }),
  fc.record({ type: fc.constant('close' as const), tab: viewArb }),
  fc.record({ type: fc.constant('place' as const), groupIdx: fc.nat(8), place: placeArb }),
  fc.record({ type: fc.constant('split' as const), groupIdx: fc.nat(8), targetIdx: fc.nat(8), edge: edgeArb, targetPrimary: fc.boolean() }),
  fc.record({ type: fc.constant('stack' as const), fromIdx: fc.nat(8), toIdx: fc.nat(8) }),
  fc.record({ type: fc.constant('moveTabStack' as const), tab: viewArb, toIdx: fc.nat(8), index: fc.nat(8) }),
  fc.record({ type: fc.constant('moveTabSplit' as const), tab: viewArb, edge: edgeArb, targetPrimary: fc.boolean(), targetIdx: fc.nat(8) }),
  fc.record({ type: fc.constant('moveTabPlace' as const), tab: viewArb, place: placeArb }),
  fc.record({ type: fc.constant('reorderTab' as const), groupIdx: fc.nat(8), from: fc.nat(6), to: fc.nat(6) }),
  fc.record({ type: fc.constant('pullTab' as const), tab: viewArb, x: fc.integer({ min: 0, max: 1200 }), y: fc.integer({ min: 0, max: 700 }) }),
  fc.record({ type: fc.constant('collapse' as const), groupIdx: fc.nat(8), collapsed: fc.boolean() }),
  fc.record({ type: fc.constant('maximize' as const), groupIdx: fc.nat(8), clear: fc.boolean() }),
  fc.record({ type: fc.constant('resizeSplit' as const), handleIdx: fc.nat(8), delta: fc.integer({ min: -400, max: 400 }) }),
  fc.record({ type: fc.constant('drag' as const), groupIdx: fc.nat(8), dx: fc.integer({ min: -400, max: 400 }), dy: fc.integer({ min: -300, max: 300 }) }),
  fc.record({ type: fc.constant('resize' as const), groupIdx: fc.nat(8), edge: fc.constantFrom(...RESIZE_EDGES), dx: fc.integer({ min: -250, max: 250 }), dy: fc.integer({ min: -250, max: 250 }) }),
  fc.record({ type: fc.constant('attach' as const), groupIdx: fc.nat(8) }),
  fc.record({ type: fc.constant('detach' as const), groupIdx: fc.nat(8) }),
  fc.record({ type: fc.constant('setTabs' as const), groupIdx: fc.nat(8), placement: fc.constantFrom(...TAB_PLACEMENTS), presentation: fc.constantFrom(...TAB_PRESENTATIONS) }),
  fc.record({ type: fc.constant('arrange' as const), mode: fc.constantFrom('float' as const, 'dock' as const) }),
)

function applyOp(layout: WindowLayout, op: Op): WindowLayout {
  const pickGroup = (idx: number) => layout.groups.length ? layout.groups[idx % layout.groups.length] : undefined
  switch (op.type) {
    case 'open': {
      if (op.mode === 'split') return openWindow(layout, op.tab, { split: { target: PRIMARY_LEAF, edge: op.edge } })
      if (op.mode === 'stack') {
        const host = pickGroup(op.stackIdx)
        return openWindow(layout, op.tab, host ? { stack: host.active } : {})
      }
      return openWindow(layout, op.tab, { place: op.mode })
    }
    case 'close': return closeWindow(layout, op.tab)
    case 'place': {
      const g = pickGroup(op.groupIdx)
      return g ? placeWindow(layout, g.id, { place: op.place }) : layout
    }
    case 'split': {
      const g = pickGroup(op.groupIdx)
      if (!g) return layout
      const target = op.targetPrimary ? PRIMARY_LEAF : (pickGroup(op.targetIdx)?.id ?? PRIMARY_LEAF)
      return splitWindow(layout, g.id, target, op.edge)
    }
    case 'stack': {
      const a = pickGroup(op.fromIdx), b = pickGroup(op.toIdx)
      return a && b ? placeWindow(layout, a.id, { stack: b.id }) : layout
    }
    case 'moveTabStack': {
      const dest = pickGroup(op.toIdx)
      return dest ? moveTab(layout, op.tab, { stack: dest.id, index: op.index }) : layout
    }
    case 'moveTabSplit': {
      const target = op.targetPrimary ? PRIMARY_LEAF : (pickGroup(op.targetIdx)?.id ?? PRIMARY_LEAF)
      return moveTab(layout, op.tab, { split: target, edge: op.edge })
    }
    case 'moveTabPlace': return moveTab(layout, op.tab, { place: op.place })
    case 'reorderTab': {
      const g = pickGroup(op.groupIdx)
      return g ? reorderTab(layout, g.id, op.from, op.to) : layout
    }
    case 'pullTab': return pullTab(layout, op.tab, { x: op.x, y: op.y, width: 320, height: 240 })
    case 'collapse': {
      const g = pickGroup(op.groupIdx)
      return g ? collapseWindow(layout, g.id, op.collapsed) : layout
    }
    case 'maximize': {
      const g = pickGroup(op.groupIdx)
      return maximizeWindow(layout, op.clear || !g ? null : g.id)
    }
    case 'resizeSplit': {
      const resolved = resolveWindows(layout, DESKTOP_BOUNDS)
      if (!resolved.splits.length) return layout
      const handle = resolved.splits[op.handleIdx % resolved.splits.length]!
      return resizeSplit(layout, handle.splitId, handle.index, op.delta, DESKTOP_BOUNDS)
    }
    case 'drag': {
      const g = pickGroup(op.groupIdx)
      return g ? dragWindow(layout, g.id, op.dx, op.dy, DESKTOP_BOUNDS) : layout
    }
    case 'resize': {
      const g = pickGroup(op.groupIdx)
      return g ? resizeWindow(layout, g.id, op.edge, op.dx, op.dy, DESKTOP_BOUNDS) : layout
    }
    case 'attach': {
      const g = pickGroup(op.groupIdx)
      return g ? attachWindow(layout, g.id, DESKTOP_BOUNDS) : layout
    }
    case 'detach': {
      const g = pickGroup(op.groupIdx)
      return g ? detachWindow(layout, g.id) : layout
    }
    case 'setTabs': {
      const g = pickGroup(op.groupIdx)
      return g ? setGroupTabs(layout, g.id, { tabPlacement: op.placement, tabPresentation: op.presentation }) : layout
    }
    case 'arrange': return arrangeWindows(layout, op.mode)
  }
}

function assertFiniteRect(rect: { x: number; y: number; width: number; height: number }) {
  expect(Number.isFinite(rect.x)).toBe(true)
  expect(Number.isFinite(rect.y)).toBe(true)
  expect(Number.isFinite(rect.width)).toBe(true)
  expect(Number.isFinite(rect.height)).toBe(true)
  expect(rect.width).toBeGreaterThanOrEqual(0)
  expect(rect.height).toBeGreaterThanOrEqual(0)
}

function assertValidTree(node: WindowTreeNode, splitGroups: Set<string>) {
  const seenSplits = new Set<string>()
  const seenGroups = new Set<string>()
  let primaryCount = 0
  const walk = (entry: WindowTreeNode) => {
    if (entry.kind === 'primary') { primaryCount++; return }
    if (entry.kind === 'group') {
      expect(seenGroups.has(entry.id)).toBe(false)
      expect(splitGroups.has(entry.id)).toBe(true)
      seenGroups.add(entry.id)
      return
    }
    expect(seenSplits.has(entry.id)).toBe(false)
    seenSplits.add(entry.id)
    expect(entry.children.length).toBeGreaterThanOrEqual(2)
    expect(entry.weights.length).toBe(entry.children.length)
    for (const w of entry.weights) {
      expect(Number.isFinite(w)).toBe(true)
      expect(w).toBeGreaterThan(0)
    }
    entry.children.forEach(walk)
  }
  walk(node)
  expect(primaryCount).toBeLessThanOrEqual(1)
  expect(seenGroups).toEqual(splitGroups)
}

function assertLayoutInvariants(layout: WindowLayout) {
  expect(layout.version).toBe(1)
  const seenGroupIds = new Set<string>()
  const seenTabs = new Set<string>()
  for (const group of layout.groups) {
    // Unique group ids, non-empty tabs, unique view identities, valid active tab
    expect(seenGroupIds.has(group.id)).toBe(false)
    seenGroupIds.add(group.id)
    expect(group.tabs.length).toBeGreaterThan(0)
    expect(group.tabs).toContain(group.active)
    for (const tab of group.tabs) {
      expect(seenTabs.has(tab)).toBe(false)
      seenTabs.add(tab)
    }
  }
  if (layout.maximized) expect(seenGroupIds.has(layout.maximized)).toBe(true)

  const splitGroups = new Set(layout.groups.filter((g) => g.place === 'split').map((g) => g.id))
  if (layout.tree) {
    assertValidTree(layout.tree, splitGroups)
    expect([...treeLeaves(layout.tree)].some((id) => id !== PRIMARY_LEAF)).toBe(true)
  } else {
    expect(splitGroups.size).toBe(0)
  }

  for (const bounds of [DESKTOP_BOUNDS, COMPACT_BOUNDS, MOBILE_BOUNDS]) {
    const resolved = resolveWindows(layout, bounds)
    assertFiniteRect(resolved.primary)
    expect(resolved.primary).toEqual(resolved.stage)
    for (const g of resolved.groups) assertFiniteRect(g.bounds)
    for (const h of resolved.splits) {
      assertFiniteRect(h.rect)
      expect(Number.isFinite(h.firstSize) && h.firstSize >= 0).toBe(true)
      expect(Number.isFinite(h.secondSize) && h.secondSize >= 0).toBe(true)
    }
  }
}

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
const RUNS = Math.max(100, Number(env?.TINT_PROPERTY_RUNS ?? 400))
const SEED = env?.TINT_PROPERTY_SEED !== undefined ? Number(env.TINT_PROPERTY_SEED) : undefined
const FC_OPTS = Number.isFinite(SEED) ? { numRuns: RUNS, seed: SEED } : { numRuns: RUNS }

describe('V3 property-based compositor invariants (fast-check)', () => {
  it(`preserves all layout, tree, geometry, determinism, and round-trip invariants across ${RUNS} operation sequences`, () => {
    fc.assert(
      fc.property(fc.array(opArb, { minLength: 1, maxLength: 35 }), (ops) => {
        let layout = emptyWindowLayout()
        for (const op of ops) {
          const beforeTabs = new Set(layout.groups.flatMap((g) => g.tabs))
          const next = applyOp(layout, op)
          // Determinism: identical input + op produces identical output.
          expect(applyOp(layout, op)).toEqual(next)
          assertLayoutInvariants(next)

          // Lossless movement: non-open/non-close operations never lose or invent views.
          if (op.type !== 'open' && op.type !== 'close') {
            const afterTabs = new Set(next.groups.flatMap((g) => g.tabs))
            expect(afterTabs).toEqual(beforeTabs)
          }
          layout = next
        }

        // Serialization round-trip invariant (normalizing optional `collapsed: false` flags).
        const roundTrip = readWindowLayout(JSON.parse(JSON.stringify(layout)), KNOWN)
        expect(roundTrip).not.toBeNull()
        assertLayoutInvariants(roundTrip!)
        expect(roundTrip!.groups.flatMap((g) => g.tabs)).toEqual(layout.groups.flatMap((g) => g.tabs))
        expect(roundTrip!.tree).toEqual(layout.tree)
        expect(roundTrip!.maximized).toEqual(layout.maximized)

        // Named-layout round trip and deletion.
        const saved = saveNamedLayout({}, 'Personal', roundTrip!)
        const restoredMap = readNamedLayouts(JSON.parse(JSON.stringify(saved)), KNOWN)
        expect(loadNamedLayout(restoredMap, 'Personal', KNOWN)).toEqual(roundTrip)
        expect(deleteNamedLayout(restoredMap, 'Personal')).toEqual({})

        // Filtering via onlyWindows preserves invariants.
        const filtered = onlyWindows(layout, VIEW_POOL.slice(0, 3))
        assertLayoutInvariants(filtered)
      }),
      FC_OPTS,
    )
  }, 60_000)

  it('safely rejects corrupted or hostile serialized layouts without throwing', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (raw) => {
        const parsed = readWindowLayout(raw, KNOWN)
        if (parsed !== null) assertLayoutInvariants(parsed)
        const named = readNamedLayouts(raw, KNOWN)
        for (const entry of Object.values(named)) assertLayoutInvariants(entry)
      }),
      { numRuns: 500 },
    )
  })

  it('migrates legacy stage-leaf layouts and shrinks ultrawide layouts safely onto compact viewports', () => {
    let layout = openWindow(emptyWindowLayout(), 'scripts', { split: { target: 'stage', edge: 'left' } })
    layout = openWindow(layout, 'editor', { split: { target: 'stage', edge: 'right' } })
    layout = openWindow(layout, 'console', { split: { target: 'stage', edge: 'bottom' } })
    layout = collapseWindow(layout, 'scripts', true)

    const legacyPayload = JSON.parse(JSON.stringify(layout).replaceAll('"primary"', '"stage"'))
    const migrated = readWindowLayout(legacyPayload, KNOWN)!
    assertLayoutInvariants(migrated)
    expect(treeLeaves(migrated.tree).has(PRIMARY_LEAF)).toBe(true)

    // Saved on 3440x1440, resolved on 1280x720 and 390x844 mobile without overflow or NaN.
    const ultrawide = resolveWindows(migrated, { stage: { x: 0, y: 0, width: 3440, height: 1440 } })
    expect(ultrawide.groups.find((g) => g.id === 'scripts')!.bounds.width).toBe(WINDOW_TITLE)
    const compact = resolveWindows(migrated, COMPACT_BOUNDS)
    expect(compact.groups.find((g) => g.id === 'scripts')!.bounds.width).toBe(WINDOW_TITLE)
    const mobile = resolveWindows(migrated, MOBILE_BOUNDS)
    expect(mobile.compact).toBe(true)
    expect(windowGroup(migrated, 'editor')).toBeDefined()
  })
})
