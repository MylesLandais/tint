<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import ChevronUp from '@lucide/svelte/icons/chevron-up'
  import Link2 from '@lucide/svelte/icons/link-2'
  import Maximize2 from '@lucide/svelte/icons/maximize-2'
  import Minimize2 from '@lucide/svelte/icons/minimize-2'
  import Move from '@lucide/svelte/icons/move'
  import X from '@lucide/svelte/icons/x'
  import { tick, untrack, type Snippet } from 'svelte'
  import {
    PRIMARY_LEAF, WINDOW_TITLE, attachWindow, closeWindow, collapseWindow, detachWindow, dragWindow, maximizeWindow, moveTab, openWindow, placeWindow, pullTab, raiseWindow, onlyWindows,
    reorderTab, resizeSplit, resizeWindow, resolveWindows, setGroupTabs, windowTarget,
    type ResolvedGroup, type ResolvedSplitHandle, type WindowEdge, type WindowLayout, type WindowPlace, type WindowRect, type WindowSplitDirection, type WindowTarget,
  } from '../../../core/window'
  import Icon from '../icon/Icon.svelte'
  import Menu from '../menu/Menu.svelte'
  import type { WindowArea, WindowFrame, WindowItem } from './types'

  type Props = {
    items: readonly WindowItem[]
    layout: WindowLayout
    /** Called once a change is finished, never during a drag. */
    onLayoutChange: (layout: WindowLayout) => void
    /** Draws one window's content by id. */
    content: Snippet<[string]>
    areas?: readonly WindowArea[]
    /** Show only these windows. The others stay open and keep their content. */
    visible?: readonly string[]
    /** Below this stage width every window becomes a tab in one group at the bottom. */
    compactBelow?: number
    /** Lowest z-index used. Each window takes two. */
    zIndex?: number
    /** Where the content of each open window is drawn. */
    onFrames?: (frames: WindowFrame[]) => void
    /** Space legacy side docks take from the stage: shrink what is underneath, or let it show through. */
    onInset?: (inset: { left: number; right: number; bottom: number }) => void
    /** Resolved rectangle of the host primary area (the `primary` leaf in a split tree, or inset stage). */
    onPrimary?: (rect: WindowRect) => void
    /** Alias for `onPrimary` retained for existing callers. */
    onStage?: (rect: WindowRect) => void
    class?: string
  }
  let { items, layout, onLayoutChange, content, areas = [], visible, compactBelow, zIndex = 10, onFrames, onInset, onPrimary, onStage, class: className }: Props = $props()

  const uid = $props.id()
  let root = $state<HTMLDivElement>()
  let shield = $state<HTMLDivElement>()
  let stage = $state.raw<WindowRect>({ x: 0, y: 0, width: 0, height: 0 })
  let spots = $state.raw<Record<string, WindowRect | null>>({})
  let draft = $state.raw<WindowLayout | null>(null)
  let target = $state.raw<WindowTarget | null>(null)
  type TabDropTarget = { stack: string; index: number; line: WindowRect }
  let tabDrop = $state.raw<TabDropTarget | null>(null)
  let menu = $state<string | null>(null)

  const shown = $derived(draft ?? layout)
  const bounds = $derived({ stage, areas: spots, compactBelow })
  const every = $derived(resolveWindows(shown, bounds))
  const view = $derived(visible ? resolveWindows(onlyWindows(shown, visible), bounds) : every)
  /** Rearranging needs every window in view. */
  const fixed = $derived(view.compact || visible !== undefined)
  const measured = $derived(stage.width > 0)
  const byId = $derived(new Map(items.map((item) => [item.id, item])))
  const title = (id: string) => byId.get(id)?.title ?? id
  const iconOf = (id: string) => byId.get(id)?.icon
  const closable = (id: string) => byId.get(id)?.closable !== false

  // The stage moves for reasons no observer reports, such as a sidebar sliding.
  // Keep the last non-zero size when hidden (display: none) so views never unmount.
  $effect(() => {
    const node = root
    if (!node) return
    const read = (element: Element | null): WindowRect | null => {
      const box = element?.getBoundingClientRect()
      return box && box.width > 0 && box.height > 0 ? { x: box.x, y: box.y, width: box.width, height: box.height } : null
    }
    let request = 0, last = ''
    const follow = () => {
      const next = read(node)
      if (next) {
        const places = Object.fromEntries(areas.map(({ id, element }) => [id, read(element)]))
        const key = JSON.stringify([next, places])
        if (key !== last) { last = key; stage = next; spots = places }
      }
      request = requestAnimationFrame(follow)
    }
    untrack(follow)
    return () => cancelAnimationFrame(request)
  })

  const RAIL_ICON = 36
  const RAIL_WIDE = 128
  function headerSize(group: ResolvedGroup): number {
    const placement = group.tabPlacement ?? 'top'
    if (placement === 'top' || placement === 'bottom') return WINDOW_TITLE
    return group.tabPresentation === 'icon' ? RAIL_ICON : RAIL_WIDE
  }
  function contentRect(group: ResolvedGroup): WindowRect {
    const { bounds: box } = group
    const placement = group.tabPlacement ?? 'top'
    const size = headerSize(group)
    if (placement === 'bottom') return { x: box.x, y: box.y, width: box.width, height: Math.max(0, box.height - size) }
    if (placement === 'left') return { x: box.x + size, y: box.y, width: Math.max(0, box.width - size), height: box.height }
    if (placement === 'right') return { x: box.x, y: box.y, width: Math.max(0, box.width - size), height: box.height }
    return { x: box.x, y: box.y + size, width: box.width, height: Math.max(0, box.height - size) }
  }
  /** Position of each open window's group in the stack. */
  const seats = (groups: readonly ResolvedGroup[], hidden: boolean, maximized: string | null) =>
    groups.flatMap((group, index) => group.tabs.map((tab) => [tab, { group, index, hidden: hidden || (maximized !== null && maximized !== group.id) }] as const))
  const drawn = $derived(new Map([...seats(every.groups, true, null), ...seats(view.groups, false, view.maximized)]))
  $effect(() => {
    onFrames?.(items.map(({ id }) => {
      const place = drawn.get(id)
      const seen = measured && place && !place.hidden && place.group.active === id && !place.group.collapsed
      return { id, rect: seen ? contentRect(place.group) : null, zIndex: zIndex + (place?.index ?? 0) * 2 + 1 }
    }))
  })
  $effect(() => { onInset?.(!measured ? { left: 0, right: 0, bottom: 0 } : view.inset) })
  $effect(() => {
    if (!measured) return
    onPrimary?.(view.primary)
    onStage?.(view.stage)
  })

  const box = ({ x, y, width, height }: WindowRect) => `left:${x}px;top:${y}px;width:${width}px;height:${height}px`
  const change = (next: WindowLayout) => { if (next !== layout) onLayoutChange(next) }

  type Drag =
    | { pointer: number; x: number; y: number; base: WindowLayout; id: string; kind: WindowEdge | 'move' | 'press' | 'tab'; tab?: string }
    | { pointer: number; x: number; y: number; base: WindowLayout; kind: 'split'; splitId: string; index: number; direction: WindowSplitDirection }
  let drag = $state.raw<Drag | null>(null)

  function begin(event: PointerEvent, group: ResolvedGroup, kind: WindowEdge | 'move' | 'press', tab?: string) {
    // The same pointer pressing again means its release was lost, such as to a frame.
    if (event.button !== 0 || (drag && drag.pointer !== event.pointerId)) return
    cancel()
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, base: raiseWindow(layout, group.id), id: group.id, kind, tab }
    // The window under the pointer may be redrawn, and a frame below would take the pointer.
    shield?.setPointerCapture?.(event.pointerId)
  }

  function beginSplit(event: PointerEvent, handle: ResolvedSplitHandle) {
    if (event.button !== 0 || fixed || (drag && drag.pointer !== event.pointerId)) return
    event.preventDefault()
    cancel()
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, base: layout, kind: 'split', splitId: handle.splitId, index: handle.index, direction: handle.direction }
    shield?.setPointerCapture?.(event.pointerId)
  }

  function press(event: PointerEvent, group: ResolvedGroup) {
    const node = event.target as Element
    const tab = node.closest<HTMLElement>('[role="tab"]')?.dataset.tab
    if (!tab && node.closest('button, [data-tint-trigger]')) return
    begin(event, group, 'press', tab)
  }

  function titleRect(group: ResolvedGroup): WindowRect {
    const { bounds: box } = group
    const placement = group.tabPlacement ?? 'top'
    const size = headerSize(group)
    if (placement === 'bottom') return { x: box.x, y: box.y + Math.max(0, box.height - size), width: box.width, height: size }
    if (placement === 'left') return { x: box.x, y: box.y, width: size, height: box.height }
    if (placement === 'right') return { x: box.x + Math.max(0, box.width - size), y: box.y, width: size, height: box.height }
    return { x: box.x, y: box.y, width: box.width, height: size }
  }

  /** Hit-test a group's tab bar to compute an exact tab insertion index and indicator line. */
  function findTabInsert(pointer: { x: number; y: number }, excludeGroupId?: string): TabDropTarget | null {
    if (!root) return null
    for (let i = view.groups.length - 1; i >= 0; i--) {
      const group = view.groups[i]!
      if (group.collapsed || group.id === excludeGroupId) continue
      const bar = titleRect(group)
      if (pointer.x < bar.x || pointer.y < bar.y || pointer.x >= bar.x + bar.width || pointer.y >= bar.y + bar.height) continue
      const frameEl = root.querySelector<HTMLElement>(`.frame[data-group-id="${CSS.escape(group.id)}"]`)
      if (!frameEl) continue
      const tabEls = [...frameEl.querySelectorAll<HTMLElement>('[role="tab"]')]
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width > 0 && rect.height > 0)
      if (!tabEls.length) {
        const single = frameEl.querySelector<HTMLElement>('.single-title')?.getBoundingClientRect()
        if (!single || single.width <= 0 || single.height <= 0) return null
        const before = pointer.x < single.left + single.width / 2
        const x = before ? single.left + 2 : single.right - 2
        return { stack: group.id, index: before ? 0 : group.tabs.length, line: { x: x - 1, y: bar.y + 4, width: 2, height: Math.max(12, bar.height - 8) } }
      }
      const placement = group.tabPlacement ?? 'top'
      const vertical = placement === 'left' || placement === 'right'
      let index = tabEls.length
      let pos = vertical ? tabEls.at(-1)!.rect.bottom : tabEls.at(-1)!.rect.right
      for (let t = 0; t < tabEls.length; t++) {
        const r = tabEls[t]!.rect
        const mid = vertical ? r.top + r.height / 2 : r.left + r.width / 2
        if ((vertical ? pointer.y : pointer.x) < mid) {
          index = t
          pos = vertical ? r.top : r.left
          break
        }
      }
      const line: WindowRect = vertical
        ? { x: bar.x + 4, y: pos - 1, width: Math.max(12, bar.width - 8), height: 2 }
        : { x: pos - 1, y: bar.y + 4, width: 2, height: Math.max(12, bar.height - 8) }
      return { stack: group.id, index, line }
    }
    return null
  }

  /** Start moving: drag an individual tab directly, or lift a docked/floating group under the pointer. */
  function lift(event: PointerEvent, state: Extract<Drag, { id: string }>) {
    const group = view.groups.find(({ id }) => id === state.id)
    if (!group || fixed) return cancel()
    let { base } = state
    if (state.tab && group.tabs.length > 1) {
      state.base = base
      state.kind = 'tab'
      return
    }
    if (group.place !== 'float') {
      const { width, height } = group.rect
      const grabbed = Math.min(state.x - group.bounds.x, width / 2)
      base = placeWindow(base, group.id, { place: 'float' })
      base = { ...base, groups: base.groups.map((entry) => entry.id === group.id
        ? { ...entry, rect: { x: Math.max(0, state.x - stage.x - grabbed), y: Math.max(0, state.y - stage.y - WINDOW_TITLE / 2), width, height } } : entry) }
    } else if (event.altKey) base = detachWindow(base, state.id)
    state.base = base
    state.kind = 'move'
  }

  function moved(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return
    if (!event.buttons) return cancel()
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (drag.kind === 'split') {
      draft = resizeSplit(drag.base, drag.splitId, drag.index, drag.direction === 'horizontal' ? dx : dy, bounds)
      return
    }
    if (drag.kind === 'press') {
      if (Math.hypot(dx, dy) < 6) return
      lift(event, drag)
      if (!drag) return
    }
    const pointer = { x: event.clientX, y: event.clientY }
    if (drag.kind === 'tab') {
      const dragId = drag.id
      const insert = findTabInsert(pointer)
      if (insert) {
        tabDrop = insert
        target = null
        return
      }
      tabDrop = null
      const source = view.groups.find(({ id }) => id === dragId)
      const excludeId = source && source.tabs.length > 1 ? '' : dragId
      const candidate = windowTarget(drag.base, excludeId, pointer, bounds)
      target = candidate && 'stack' in candidate && candidate.stack === dragId ? null : candidate
      return
    }
    if (drag.kind === 'move') {
      draft = dragWindow(drag.base, drag.id, dx, dy, bounds, !event.altKey)
      const insert = findTabInsert(pointer, drag.id)
      if (insert) {
        tabDrop = insert
        target = null
      } else {
        tabDrop = null
        target = windowTarget(draft, drag.id, pointer, bounds)
      }
    } else if (drag.kind !== 'press') draft = resizeWindow(drag.base, drag.id, drag.kind, dx, dy, bounds)
  }

  function released(event: PointerEvent) {
    const active = drag
    if (!active || event.pointerId !== active.pointer) return
    let next = draft
    if (active.kind === 'press') next = active.tab ? openWindow(layout, active.tab) : raiseWindow(layout, active.id)
    else if (active.kind === 'tab' && active.tab) {
      const source = active.base.groups.find((g) => g.id === active.id)
      if (tabDrop) {
        if (tabDrop.stack === active.id && source) {
          const from = source.tabs.indexOf(active.tab)
          const to = tabDrop.index > from ? tabDrop.index - 1 : tabDrop.index
          next = reorderTab(active.base, active.id, from, to)
        } else {
          next = moveTab(active.base, active.tab, { stack: tabDrop.stack, index: tabDrop.index })
        }
      } else if (target) {
        next = moveTab(active.base, active.tab, target)
      } else if (source) {
        const dropRect: WindowRect = {
          x: Math.max(0, event.clientX - stage.x - 60),
          y: Math.max(0, event.clientY - stage.y - WINDOW_TITLE / 2),
          width: source.rect.width,
          height: source.rect.height,
        }
        next = moveTab(active.base, active.tab, { place: 'float', rect: dropRect })
      }
    } else if (active.kind === 'move' && next) {
      if (tabDrop) {
        const moving = next.groups.find((g) => g.id === active.id)
        if (moving && moving.tabs.length === 1) next = moveTab(next, moving.tabs[0]!, { stack: tabDrop.stack, index: tabDrop.index })
        else next = placeWindow(next, active.id, { stack: tabDrop.stack })
      } else {
        next = target ? placeWindow(next, active.id, target) : attachWindow(next, active.id, bounds)
      }
    }
    cancel()
    if (next) change(next)
  }
  function cancel() { drag = null; draft = null; target = null; tabDrop = null }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && drag) { event.preventDefault(); event.stopPropagation(); cancel() }
  }

  const preview = $derived.by(() => {
    const active = drag
    if (tabDrop || !target || !active || active.kind === 'split') return null
    if ('stack' in target) {
      const host = target.stack
      return view.groups.find((group) => group.id === host)?.bounds ?? null
    }
    if (active.kind === 'tab' && active.tab) {
      const tab = active.tab
      const simulated = moveTab(active.base, tab, target)
      const movedGroup = simulated.groups.find((g) => g.tabs.includes(tab))
      return movedGroup ? (resolveWindows(simulated, bounds).groups.find((g) => g.id === movedGroup.id)?.bounds ?? null) : null
    }
    if (!draft) return null
    const dragId = active.id
    return resolveWindows(placeWindow(draft, dragId, target), bounds).groups.find((group) => group.id === dragId)?.bounds ?? null
  })

  const places: { place: WindowPlace; label: string }[] = [
    { place: 'float', label: 'Float' }, { place: 'left', label: 'Dock left' }, { place: 'right', label: 'Dock right' }, { place: 'bottom', label: 'Dock bottom' },
  ]
  function destinations(group: ResolvedGroup) {
    const inSplit = group.place === 'split' || Boolean(layout.tree)
    const several = group.tabs.length > 1
    const others = layout.groups.filter(({ id }) => id !== group.id)
    const tabIconItems = inSplit
      ? [
          { id: 'tabs:icon', label: 'Icon tabs', disabled: group.tabPresentation === 'icon', onSelect: () => change(setGroupTabs(layout, group.id, { tabPresentation: 'icon' })) },
          { id: 'tabs:both', label: 'Icon and label tabs', disabled: (group.tabPresentation ?? 'both') === 'both', onSelect: () => change(setGroupTabs(layout, group.id, { tabPresentation: 'both' })) },
          { id: 'tabs:label', label: 'Label tabs', disabled: group.tabPresentation === 'label', onSelect: () => change(setGroupTabs(layout, group.id, { tabPresentation: 'label' })) },
          { id: 'split:left', label: 'Split left', onSelect: () => change(placeWindow(layout, group.id, { split: PRIMARY_LEAF, edge: 'left' })) },
          { id: 'split:right', label: 'Split right', onSelect: () => change(placeWindow(layout, group.id, { split: PRIMARY_LEAF, edge: 'right' })) },
          { id: 'split:bottom', label: 'Split bottom', onSelect: () => change(placeWindow(layout, group.id, { split: PRIMARY_LEAF, edge: 'bottom' })) },
        ]
      : []
    const moveSingleTabItems = several
      ? others.map(({ id, active }) =>
          ({ id: `move-tab:${id}`, label: `Move ${title(group.active)} to ${title(active)}`, onSelect: () => change(moveTab(layout, group.active, { stack: id })) }))
      : []
    return [
      ...[...places, ...areas.filter(({ id }) => spots[id]).map(({ id, label }) => ({ place: `area:${id}` as const, label }))]
        .map(({ place, label }) => ({ id: place, label, disabled: group.place === place, onSelect: () => change(placeWindow(layout, group.id, { place })) })),
      ...others.map(({ id, active }) =>
        ({ id: `stack:${id}`, label: `Tab with ${title(active)}`, onSelect: () => change(placeWindow(layout, group.id, { stack: id })) })),
      ...moveSingleTabItems,
      ...(several ? [{ id: 'pull', label: `Separate ${title(group.active)}`, onSelect: () => change(pullTab(layout, group.active, { ...group.rect, x: Math.max(0, group.rect.x) + 24, y: Math.max(0, group.rect.y) + 24 })) }] : []),
      ...tabIconItems,
    ]
  }
  /** Arrows move a floating window. With Shift they resize any window. */
  function nudge(event: KeyboardEvent, group: ResolvedGroup) {
    const step = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, [number, number]>)[event.key]
    if (!step || menu || fixed) return
    event.preventDefault()
    const [dx, dy] = step
    if (!event.shiftKey) { change(attachWindow(dragWindow(layout, group.id, dx, dy, bounds, false), group.id, bounds)); return }
    const edge: WindowEdge = group.place === 'right' && dx ? 'left' : group.place === 'bottom' && dy ? 'top' : dx ? 'right' : 'bottom'
    change(resizeWindow(layout, group.id, edge, dx, dy, bounds))
  }
  function nudgeSplit(event: KeyboardEvent, handle: ResolvedSplitHandle) {
    if (fixed) return
    const delta = handle.direction === 'horizontal'
      ? (event.key === 'ArrowLeft' ? -24 : event.key === 'ArrowRight' ? 24 : 0)
      : (event.key === 'ArrowUp' ? -24 : event.key === 'ArrowDown' ? 24 : 0)
    if (!delta) return
    event.preventDefault()
    change(resizeSplit(layout, handle.splitId, handle.index, delta, bounds))
  }
  async function tabKeys(event: KeyboardEvent, group: ResolvedGroup, tab: string) {
    const placement = group.tabPlacement ?? 'top'
    const vertical = placement === 'left' || placement === 'right'
    const count = group.tabs.length, index = group.tabs.indexOf(tab)
    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft'
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight'
    const next = event.key === nextKey ? (index + 1) % count : event.key === prevKey ? (index - 1 + count) % count
      : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : -1
    if (event.key === 'Delete' && closable(tab)) { event.preventDefault(); change(closeWindow(layout, tab)); return }
    if (next < 0) return
    event.preventDefault()
    if (event.altKey && (event.key === prevKey || event.key === nextKey)) {
      change(reorderTab(layout, group.id, index, next))
      await tick()
      root?.querySelector<HTMLElement>(`[role="tab"][data-tab="${CSS.escape(tab)}"]`)?.focus()
      return
    }
    const id = group.tabs[next]!
    change(openWindow(layout, id))
    await tick()
    root?.querySelector<HTMLElement>(`[role="tab"][data-tab="${CSS.escape(id)}"]`)?.focus()
  }
  const floatingEdges: WindowEdge[] = ['left', 'right', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right']
  function edges(group: ResolvedGroup): WindowEdge[] {
    if (view.compact || group.place === 'split' || view.maximized === group.id) return []
    if (group.place === 'float') return group.collapsed ? ['left', 'right'] : floatingEdges
    if (group.place === 'bottom') return ['top', 'right']
    return group.place === 'left' ? ['right', 'bottom'] : group.place === 'right' ? ['left', 'bottom'] : ['bottom']
  }
  const raise = (id: string) => { if (!drag) change(raiseWindow(layout, id)) }
  /** Focus can return to a window while it closes, such as from a dialog that closed it. */
  const raiseItem = (id: string) => { const place = drawn.get(id); if (place) raise(place.group.id) }
  const showTabIcon = (group: ResolvedGroup, tab: string) => Boolean(iconOf(tab)) && group.tabPresentation !== 'label'
  const showTabLabel = (group: ResolvedGroup, tab: string) => group.tabPresentation !== 'icon' || !iconOf(tab)
</script>

<svelte:window onkeydowncapture={keydown} />
<div bind:this={root} class={['tint-window-layer', className]} data-tint-windows>
  {#each items as item (item.id)}
    {@const place = drawn.get(item.id)}
    {#if place && measured}
      {@const { group, index, hidden } = place}
      {@const front = group.active === item.id}
      {@const several = group.tabs.length > 1}
      {@const tabPlacement = group.tabPlacement ?? 'top'}
      {@const verticalTabs = tabPlacement === 'left' || tabPlacement === 'right'}
      {@const isMaximized = view.maximized === group.id}
      {@const collapsedRail = Boolean(group.collapsed && group.place === 'split' && group.bounds.width <= WINDOW_TITLE + 4)}
      {#if front && !hidden}
        <!-- The frame sits before the active window's content, so focus follows what is seen. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="frame" role="group" aria-label={`${item.title} window`} data-window={item.id} data-group-id={group.id} data-place={group.place}
          data-tab-placement={tabPlacement} data-tab-presentation={group.tabPresentation ?? 'both'}
          data-collapsed={group.collapsed ? 'true' : undefined} data-collapsed-rail={collapsedRail ? 'true' : undefined}
          style={`${box(group.bounds)};z-index:${zIndex + index * 2}`} onfocusin={() => raiseItem(item.id)}>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="title" class:movable={!fixed} onpointerdown={(event) => press(event, group)}>
            {#if collapsedRail}
              <button type="button" class="rail-expand" aria-label={`Expand ${item.title}`} aria-expanded="false" title={`Expand ${item.title}`}
                onclick={() => change(collapseWindow(layout, group.id, false))}>
                {#if iconOf(item.id)}<Icon icon={iconOf(item.id)!} size="sm" />{:else}<Icon icon={Maximize2} size="sm" />{/if}
              </button>
            {:else if several}
              <div class="tabs" role="tablist" aria-label={`${item.title} window tabs`} aria-orientation={verticalTabs ? 'vertical' : 'horizontal'}>
                {#each group.tabs as tab (tab)}
                  {@const glyph = iconOf(tab)}
                  {@const hasLabel = showTabLabel(group, tab)}
                  <span class="tab" class:active={tab === group.active} class:dragging-tab={drag?.kind === 'tab' && drag.tab === tab} role="presentation">
                    <button type="button" role="tab" aria-keyshortcuts={closable(tab) ? 'Delete' : undefined} id={`${uid}-${tab}-tab`} data-tab={tab}
                      aria-selected={tab === group.active} aria-controls={byId.get(tab)?.external ? undefined : `${uid}-${tab}`}
                      aria-label={hasLabel ? undefined : title(tab)} title={hasLabel ? undefined : title(tab)}
                      tabindex={tab === group.active ? 0 : -1} onclick={(event) => { if (event.detail === 0) change(openWindow(layout, tab)) }}
                      onkeydown={(event) => void tabKeys(event, group, tab)}>
                      {#if showTabIcon(group, tab) && glyph}<Icon icon={glyph} size="sm" />{/if}
                      {#if hasLabel}<span>{title(tab)}</span>{/if}
                    </button>
                    {#if closable(tab) && hasLabel}<button type="button" class="close-tab" tabindex="-1" aria-hidden="true" title={`Close ${title(tab)}`} onclick={() => change(closeWindow(layout, tab))}><Icon icon={X} size="xs" /></button>{/if}
                  </span>
                {/each}
              </div>
            {:else}
              {@const glyph = iconOf(item.id)}
              <strong class="single-title">{#if glyph && group.tabPresentation !== 'label'}<Icon icon={glyph} size="sm" />{/if}<span>{item.title}</span></strong>
            {/if}
            {#if !collapsedRail}
              <span class="controls">
                {#if group.link !== undefined}
                  <button type="button" aria-label={`Detach ${item.title}`} title="Attached. Click to detach" onclick={() => change(detachWindow(layout, group.id))}><Icon icon={Link2} size="sm" /></button>
                {/if}
                {#if !fixed}
                  {#if group.place === 'split' || isMaximized}
                    <button type="button" aria-label={`${isMaximized ? 'Restore' : 'Maximize'} ${item.title}`} title={isMaximized ? 'Restore' : 'Maximize'}
                      onclick={() => change(maximizeWindow(layout, isMaximized ? null : group.id))}><Icon icon={isMaximized ? Minimize2 : Maximize2} size="sm" /></button>
                  {/if}
                  <Menu open={menu === group.id} onOpenChange={(open) => { menu = open ? group.id : null }} label={`Move ${item.title}`} items={destinations(group)}>
                    {#snippet trigger(props)}
                      <button type="button" {...props} aria-label={`Move ${item.title}`} title="Move. Arrow keys move, Shift and arrows resize" onkeydown={(event) => nudge(event, group)}><Icon icon={Move} size="sm" /></button>
                    {/snippet}
                  </Menu>
                  {#if !isMaximized}
                    <button type="button" aria-label={`${group.collapsed ? 'Expand' : 'Collapse'} ${item.title}`} aria-expanded={!group.collapsed} title={group.collapsed ? 'Expand' : 'Collapse'}
                      onclick={() => change(collapseWindow(layout, group.id, !group.collapsed))}><Icon icon={group.collapsed ? ChevronUp : ChevronDown} size="sm" /></button>
                  {/if}
                {/if}
                {#if !several && closable(item.id)}<button type="button" aria-label={`Close ${item.title}`} title="Close" onclick={() => change(closeWindow(layout, item.id))}><Icon icon={X} size="sm" /></button>{/if}
              </span>
            {/if}
          </div>
        </div>
        {#each edges(group) as edge (edge)}
          <!-- Keyboard resizing is on the Move button. -->
          <div class="edge" data-edge={edge} aria-hidden="true" style={`${box(group.bounds)};z-index:${zIndex + index * 2 + 1}`}>
            <i role="presentation" onpointerdown={(event) => begin(event, group, edge)}></i>
          </div>
        {/each}
      {/if}
      {#if !item.external}
        <!-- Hidden, not removed or resized to nothing, so drafts and scroll positions stay. -->
        <!-- svelte-ignore a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
        <div class="content" data-place={group.place} id={`${uid}-${item.id}`} role={several ? 'tabpanel' : undefined} aria-labelledby={several ? `${uid}-${item.id}-tab` : undefined}
          class:hidden={hidden || !front || group.collapsed} inert={hidden || !front || group.collapsed}
          style={`${box(contentRect(group.collapsed ? { ...group, bounds: { ...group.bounds, width: Math.max(group.bounds.width, group.rect.width), height: Math.max(group.bounds.height, group.rect.height) } } : group))};z-index:${zIndex + index * 2 + 1}`}
          onpointerdowncapture={() => raiseItem(item.id)} onfocusin={() => raiseItem(item.id)}>{@render content(item.id)}</div>
      {/if}
    {/if}
  {/each}
  {#if measured && !fixed}
    {#each view.splits as handle (`${handle.splitId}:${handle.index}`)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div class="split-handle" role="separator" tabindex="0"
        aria-orientation={handle.direction === 'horizontal' ? 'vertical' : 'horizontal'}
        aria-label="Resize split"
        aria-valuenow={Math.round(handle.firstSize)}
        data-direction={handle.direction}
        style={`${box(handle.rect)};z-index:${zIndex + shown.groups.length * 2 + 1}`}
        onpointerdown={(event) => beginSplit(event, handle)}
        onkeydown={(event) => nudgeSplit(event, handle)}></div>
    {/each}
  {/if}
  {#if preview}<div class="preview" style={`${box(preview)};z-index:${zIndex + shown.groups.length * 2 + 1}`}></div>{/if}
  {#if tabDrop}<div class="drop-line" data-drop-line style={`${box(tabDrop.line)};z-index:${zIndex + shown.groups.length * 2 + 2}`}></div>{/if}
  <div bind:this={shield} class="shield" class:pressed={drag !== null} class:dragging={draft !== null || drag?.kind === 'tab'} style={`z-index:${zIndex + shown.groups.length * 2 + 2}`} aria-hidden="true"
    onpointermove={moved} onpointerup={released} onpointercancel={cancel} onlostpointercapture={cancel}></div>
</div>

<style>
  /* No stacking context here: the host may place other fixed content between windows. */
  .tint-window-layer { position: absolute; inset: 0; pointer-events: none; }
  .frame, .content, .edge, .preview, .drop-line, .split-handle { position: fixed; box-sizing: border-box; }
  .frame, .content, .edge > i, .split-handle { pointer-events: auto; }
  .hidden { visibility: hidden; }
  /* Windows over a live canvas are flat glass: square, one border, no shadow. */
  .frame, .content {
    --tint-radius-sm: var(--tint-radius-none);
    --tint-radius-md: var(--tint-radius-none);
    --tint-radius-lg: var(--tint-radius-none);
    color: var(--tint-ink);
    font-size: var(--tint-font-size-sm);
  }
  /* Docked split panels and host areas use opaque theme surfaces; floating/side overlays use glass. */
  :is(.frame, .content):not([data-place^='area:']):not([data-place='split']) {
    color-scheme: dark;
    --tint-muted: color-mix(in srgb, var(--tint-chrome-ink) 82%, var(--tint-bg));
    color: var(--tint-chrome-ink);
  }
  .frame { display: flex; flex-direction: column; border: 1px solid var(--tint-chrome-border); background: var(--tint-chrome); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
  .frame[data-place^='area:'] { background: var(--tint-surface); -webkit-backdrop-filter: none; backdrop-filter: none; }
  .frame[data-place='split'] { border-color: var(--tint-border); background: var(--tint-surface); -webkit-backdrop-filter: none; backdrop-filter: none; }
  .frame[data-tab-placement='bottom'] { flex-direction: column-reverse; }
  .frame[data-tab-placement='left'] { flex-direction: row; }
  .frame[data-tab-placement='right'] { flex-direction: row-reverse; }

  .content { overflow: auto; border: 1px solid transparent; border-top: 0; }
  .content[data-place='split'] { background: var(--tint-surface); }

  .title { display: flex; box-sizing: border-box; height: 35px; align-items: stretch; border-bottom: 1px solid var(--tint-chrome-border); user-select: none; }
  .frame[data-place='split'] > .title { background: var(--tint-panel); border-color: var(--tint-border); }
  .frame[data-tab-placement='bottom'] > .title { border-bottom: 0; border-top: 1px solid var(--tint-chrome-border); }
  .frame[data-place='split'][data-tab-placement='bottom'] > .title { border-top-color: var(--tint-border); }
  .frame[data-tab-placement='left'] > .title, .frame[data-tab-placement='right'] > .title {
    flex-direction: column;
    height: 100%;
    width: 128px;
    border-bottom: 0;
  }
  .frame[data-tab-placement='left'][data-tab-presentation='icon'] > .title,
  .frame[data-tab-placement='right'][data-tab-presentation='icon'] > .title { width: 36px; }
  .frame[data-tab-placement='left'] > .title { border-inline-end: 1px solid var(--tint-border); }
  .frame[data-tab-placement='right'] > .title { border-inline-start: 1px solid var(--tint-border); }
  .frame[data-collapsed-rail='true'] > .title { flex-direction: column; height: 100%; width: 100%; border-bottom: 0; align-items: center; padding-block: var(--tint-space-1); }
  .rail-expand { width: 28px; height: 28px; }

  .movable { cursor: grab; touch-action: none; }
  .single-title { display: flex; min-width: 0; flex: 1; align-items: center; gap: var(--tint-space-1); overflow: hidden; padding-inline: var(--tint-space-3); font-weight: 600; }
  .single-title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tabs { display: flex; min-width: 0; flex: 1; overflow-x: auto; scrollbar-width: none; }
  .frame[data-tab-placement='left'] .tabs, .frame[data-tab-placement='right'] .tabs { flex-direction: column; overflow-x: hidden; overflow-y: auto; }
  .tab { display: flex; flex: none; align-items: stretch; border-inline-end: 1px solid var(--tint-chrome-border); }
  .frame[data-place='split'] .tab { border-color: var(--tint-border); }
  .frame[data-tab-placement='left'] .tab, .frame[data-tab-placement='right'] .tab { border-inline-end: 0; border-bottom: 1px solid var(--tint-border); }
  .tab.dragging-tab { opacity: 0.45; }
  .tab:not(.active) { color: var(--tint-muted); }
  .tab.active { box-shadow: inset 0 2px var(--tint-accent); background: var(--tint-accent-soft); color: inherit; }
  .frame[data-place='split'] .tab.active { background: var(--tint-surface); color: var(--tint-ink); }
  .frame[data-tab-placement='bottom'] .tab.active { box-shadow: inset 0 -2px var(--tint-accent); }
  .frame[data-tab-placement='left'] .tab.active { box-shadow: inset 2px 0 var(--tint-accent); }
  .frame[data-tab-placement='right'] .tab.active { box-shadow: inset -2px 0 var(--tint-accent); }

  button { display: inline-flex; align-items: center; justify-content: center; gap: var(--tint-space-1); min-width: 28px; border: 0; padding: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
  [role='tab'] { padding-inline: var(--tint-space-2) var(--tint-space-1); }
  .tab > :last-child[role='tab'] { padding-inline-end: var(--tint-space-2); }
  .frame[data-tab-presentation='icon'] [role='tab'] { padding-inline: var(--tint-space-2); }
  .close-tab { min-width: 22px; }
  .controls { display: flex; flex: none; align-items: stretch; margin-inline-start: auto; }
  .frame[data-place='split'] .controls { border-inline-start: 1px solid var(--tint-border); background: var(--tint-panel); }
  .frame[data-tab-placement='left'] .controls, .frame[data-tab-placement='right'] .controls { flex-direction: column; margin-inline-start: 0; margin-top: auto; }
  .controls :global(.tint-menu-anchor) { display: flex; }
  .controls button:hover, .tab button:hover { background: var(--tint-accent-soft); }
  button:focus-visible, .split-handle:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: -2px; }

  .split-handle { touch-action: none; background: transparent; }
  .split-handle[data-direction='horizontal'] { cursor: col-resize; }
  .split-handle[data-direction='vertical'] { cursor: row-resize; }
  .split-handle:hover, .split-handle:focus-visible { background: color-mix(in srgb, var(--tint-accent) 45%, transparent); }

  .edge { pointer-events: none; }
  .edge > i { position: absolute; }
  .edge[data-edge='left'] > i { inset: 0 auto 0 -3px; width: 7px; cursor: ew-resize; }
  .edge[data-edge='right'] > i { inset: 0 -3px 0 auto; width: 7px; cursor: ew-resize; }
  .edge[data-edge='top'] > i { inset: -3px 0 auto; height: 6px; cursor: ns-resize; }
  .edge[data-edge='bottom'] > i { inset: auto 0 -3px; height: 7px; cursor: ns-resize; }
  .edge[data-edge*='-'] > i { width: 14px; height: 14px; }
  .edge[data-edge='top-left'] > i { inset: -4px auto auto -4px; cursor: nwse-resize; }
  .edge[data-edge='top-right'] > i { inset: -4px -4px auto auto; cursor: nesw-resize; }
  .edge[data-edge='bottom-left'] > i { inset: auto auto -4px -4px; cursor: nesw-resize; }
  .edge[data-edge='bottom-right'] > i { inset: auto -4px -4px auto; cursor: nwse-resize; }
  .edge > i { touch-action: none; }
  .preview { border: 1px solid var(--tint-accent); background: color-mix(in srgb, var(--tint-accent) 14%, transparent); pointer-events: none; }
  .drop-line { pointer-events: none; background: var(--tint-accent); border-radius: 1px; box-shadow: 0 0 0 1px color-mix(in srgb, var(--tint-accent) 30%, transparent); }
  .shield { position: fixed; inset: 0 auto auto 0; width: 0; height: 0; }
  /* Up from the press: a frame below can take the pointer despite the capture. */
  .shield.pressed { inset: 0; width: auto; height: auto; pointer-events: auto; }
  .shield.dragging { cursor: grabbing; }
  @media (pointer: coarse) { .controls button { min-width: 40px; } }
</style>
