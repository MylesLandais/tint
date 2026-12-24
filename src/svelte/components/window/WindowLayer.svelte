<script lang="ts">
  import Link2 from '@lucide/svelte/icons/link-2'
  import Maximize2 from '@lucide/svelte/icons/maximize-2'
  import Minus from '@lucide/svelte/icons/minus'
  import Move from '@lucide/svelte/icons/move'
  import X from '@lucide/svelte/icons/x'
  import { tick, untrack, type Snippet } from 'svelte'
  import {
    WINDOW_TITLE, attachWindow, closeWindow, collapseWindow, detachWindow, dragWindow, openWindow, placeWindow, pullTab, raiseWindow, onlyWindows,
    resizeWindow, resolveWindows, windowTarget, type ResolvedGroup, type WindowEdge, type WindowLayout, type WindowPlace, type WindowRect, type WindowTarget,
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
    /** Space docks take from the stage: shrink what is underneath, or let it show through. */
    onInset?: (inset: { left: number; right: number; bottom: number }) => void
    class?: string
  }
  let { items, layout, onLayoutChange, content, areas = [], visible, compactBelow, zIndex = 10, onFrames, onInset, class: className }: Props = $props()

  const uid = $props.id()
  let root = $state<HTMLDivElement>()
  let shield = $state<HTMLDivElement>()
  let stage = $state.raw<WindowRect>({ x: 0, y: 0, width: 0, height: 0 })
  let spots = $state.raw<Record<string, WindowRect | null>>({})
  let draft = $state.raw<WindowLayout | null>(null)
  let target = $state.raw<WindowTarget | null>(null)
  let menu = $state<string | null>(null)

  const shown = $derived(draft ?? layout)
  const bounds = $derived({ stage, areas: spots, compactBelow })
  const every = $derived(resolveWindows(shown, bounds))
  const view = $derived(visible ? resolveWindows(onlyWindows(shown, visible), bounds) : every)
  /** Rearranging needs every window in view. */
  const fixed = $derived(view.compact || visible !== undefined)
  const measured = $derived(stage.width > 0)
  const title = (id: string) => items.find((item) => item.id === id)?.title ?? id
  const closable = (id: string) => items.find((item) => item.id === id)?.closable !== false

  // The stage moves for reasons no observer reports, such as a sidebar sliding.
  $effect(() => {
    const node = root
    if (!node) return
    const read = (element: Element | null): WindowRect | null => {
      const box = element?.getBoundingClientRect()
      return box && box.width > 0 && box.height > 0 ? { x: box.x, y: box.y, width: box.width, height: box.height } : null
    }
    let request = 0, last = ''
    const follow = () => {
      const next = read(node) ?? { x: 0, y: 0, width: 0, height: 0 }
      const places = Object.fromEntries(areas.map(({ id, element }) => [id, read(element)]))
      const key = JSON.stringify([next, places])
      if (key !== last) { last = key; stage = next; spots = places }
      request = requestAnimationFrame(follow)
    }
    untrack(follow)
    return () => cancelAnimationFrame(request)
  })

  function contentRect({ bounds: box }: ResolvedGroup): WindowRect {
    return { x: box.x, y: box.y + WINDOW_TITLE, width: box.width, height: Math.max(0, box.height - WINDOW_TITLE) }
  }
  /** Position of each open window's group in the stack. */
  const seats = (groups: readonly ResolvedGroup[], hidden: boolean) =>
    groups.flatMap((group, index) => group.tabs.map((tab) => [tab, { group, index, hidden }] as const))
  const drawn = $derived(new Map([...seats(every.groups, true), ...seats(view.groups, false)]))
  $effect(() => {
    onFrames?.(items.map(({ id }) => {
      const place = drawn.get(id)
      const seen = measured && place && !place.hidden && place.group.active === id && !place.group.collapsed
      return { id, rect: seen ? contentRect(place.group) : null, zIndex: zIndex + (place?.index ?? 0) * 2 + 1 }
    }))
  })
  $effect(() => { onInset?.(!measured ? { left: 0, right: 0, bottom: 0 } : view.inset) })

  const box = ({ x, y, width, height }: WindowRect) => `left:${x}px;top:${y}px;width:${width}px;height:${height}px`
  const change = (next: WindowLayout) => { if (next !== layout) onLayoutChange(next) }

  type Drag = { pointer: number; x: number; y: number; base: WindowLayout; id: string; kind: WindowEdge | 'move' | 'press'; tab?: string }
  let drag = $state.raw<Drag | null>(null)

  function begin(event: PointerEvent, group: ResolvedGroup, kind: Drag['kind'], tab?: string) {
    // The same pointer pressing again means its release was lost, such as to a frame.
    if (event.button !== 0 || (drag && drag.pointer !== event.pointerId)) return
    cancel()
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, base: raiseWindow(layout, group.id), id: group.id, kind, tab }
    // The window under the pointer may be redrawn, and a frame below would take the pointer.
    shield?.setPointerCapture?.(event.pointerId)
  }

  function press(event: PointerEvent, group: ResolvedGroup) {
    const node = event.target as Element
    const tab = node.closest<HTMLElement>('[role="tab"]')?.dataset.tab
    if (!tab && node.closest('button, [data-tint-trigger]')) return
    begin(event, group, 'press', tab)
  }

  /** Start moving: take a pulled tab or a docked window out under the pointer. */
  function lift(event: PointerEvent, state: Drag) {
    const group = view.groups.find(({ id }) => id === state.id)
    if (!group || fixed) return cancel()
    let { base } = state
    if (state.tab && group.tabs.length > 1) {
      const { width, height } = group.rect
      base = pullTab(base, state.tab, { x: state.x - stage.x - 60, y: state.y - stage.y - WINDOW_TITLE / 2, width, height })
      state.id = base.groups.at(-1)!.id
    } else if (group.place !== 'float') {
      const { width, height } = group.rect
      const grabbed = Math.min(state.x - group.bounds.x, width / 2)
      base = { ...base, groups: base.groups.map((entry) => entry.id === group.id
        ? { ...entry, place: 'float' as const, rect: { x: Math.max(0, state.x - stage.x - grabbed), y: Math.max(0, state.y - stage.y - WINDOW_TITLE / 2), width, height } } : entry) }
    } else if (event.altKey) base = detachWindow(base, state.id)
    state.base = base
    state.kind = 'move'
  }

  function moved(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return
    if (!event.buttons) return cancel()
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (drag.kind === 'press') {
      if (Math.hypot(dx, dy) < 6) return
      lift(event, drag)
      if (!drag) return
    }
    if (drag.kind === 'move') {
      draft = dragWindow(drag.base, drag.id, dx, dy, bounds, !event.altKey)
      target = windowTarget(draft, drag.id, { x: event.clientX, y: event.clientY }, bounds)
    } else if (drag.kind !== 'press') draft = resizeWindow(drag.base, drag.id, drag.kind, dx, dy, bounds)
  }

  function released(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return
    const { kind, id, tab } = drag
    let next = draft
    if (kind === 'press') next = tab ? openWindow(layout, tab) : raiseWindow(layout, id)
    else if (kind === 'move' && next) next = target ? placeWindow(next, id, target) : attachWindow(next, id, bounds)
    cancel()
    if (next) change(next)
  }
  function cancel() { drag = null; draft = null; target = null }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && drag) { event.preventDefault(); event.stopPropagation(); cancel() }
  }

  const preview = $derived.by(() => {
    if (!draft || !target || !drag) return null
    const { id } = drag
    if ('stack' in target) {
      const host = target.stack
      return view.groups.find((group) => group.id === host)?.bounds ?? null
    }
    return resolveWindows(placeWindow(draft, id, target), bounds).groups.find((group) => group.id === id)?.bounds ?? null
  })

  const places: { place: WindowPlace; label: string }[] = [
    { place: 'float', label: 'Float' }, { place: 'left', label: 'Dock left' }, { place: 'right', label: 'Dock right' }, { place: 'bottom', label: 'Dock bottom' },
  ]
  function destinations(group: ResolvedGroup) {
    return [
      ...[...places, ...areas.filter(({ id }) => spots[id]).map(({ id, label }) => ({ place: `area:${id}` as const, label }))]
        .map(({ place, label }) => ({ id: place, label, disabled: group.place === place, onSelect: () => change(placeWindow(layout, group.id, { place })) })),
      ...layout.groups.filter(({ id }) => id !== group.id).map(({ id, active }) =>
        ({ id: `stack:${id}`, label: `Tab with ${title(active)}`, onSelect: () => change(placeWindow(layout, group.id, { stack: id })) })),
      ...(group.tabs.length > 1 ? [{ id: 'pull', label: `Separate ${title(group.active)}`, onSelect: () => change(pullTab(layout, group.active, { ...group.rect, x: Math.max(0, group.rect.x) + 24, y: Math.max(0, group.rect.y) + 24 })) }] : []),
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
  async function tabKeys(event: KeyboardEvent, group: ResolvedGroup, tab: string) {
    const count = group.tabs.length, index = group.tabs.indexOf(tab)
    const next = event.key === 'ArrowRight' ? (index + 1) % count : event.key === 'ArrowLeft' ? (index - 1 + count) % count
      : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : -1
    if (event.key === 'Delete' && closable(tab)) { event.preventDefault(); change(closeWindow(layout, tab)); return }
    if (next < 0) return
    event.preventDefault()
    const id = group.tabs[next]!
    change(openWindow(layout, id))
    await tick()
    root?.querySelector<HTMLElement>(`[role="tab"][data-tab="${CSS.escape(id)}"]`)?.focus()
  }
  const floatingEdges: WindowEdge[] = ['left', 'right', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right']
  function edges(group: ResolvedGroup): WindowEdge[] {
    if (view.compact) return []
    if (group.place === 'float') return group.collapsed ? ['left', 'right'] : floatingEdges
    if (group.place === 'bottom') return ['top', 'right']
    return group.place === 'left' ? ['right', 'bottom'] : group.place === 'right' ? ['left', 'bottom'] : ['bottom']
  }
  const raise = (id: string) => { if (!drag) change(raiseWindow(layout, id)) }
</script>

<svelte:window onkeydowncapture={keydown} />
<div bind:this={root} class={['tint-window-layer', className]} data-tint-windows>
  {#each items as item (item.id)}
    {@const place = drawn.get(item.id)}
    {#if place && measured}
      {@const { group, index, hidden } = place}
      {@const front = group.active === item.id}
      {@const several = group.tabs.length > 1}
      {#if front && !hidden}
        <!-- The frame sits before the active window's content, so focus follows what is seen. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="frame" role="group" aria-label={`${item.title} window`} data-window={item.id} data-place={group.place}
          style={`${box(group.bounds)};z-index:${zIndex + index * 2}`} onfocusin={() => raise(group.id)}>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="title" class:movable={!fixed} onpointerdown={(event) => press(event, group)}>
            {#if several}
              <div class="tabs" role="tablist" aria-label={`${item.title} window tabs`}>
                {#each group.tabs as tab (tab)}
                  <span class="tab" class:active={tab === group.active} role="presentation">
                    <button type="button" role="tab" aria-keyshortcuts={closable(tab) ? 'Delete' : undefined} id={`${uid}-${tab}-tab`} data-tab={tab} aria-selected={tab === group.active} aria-controls={items.find((item) => item.id === tab)?.external ? undefined : `${uid}-${tab}`}
                      tabindex={tab === group.active ? 0 : -1} onclick={(event) => { if (event.detail === 0) change(openWindow(layout, tab)) }} onkeydown={(event) => void tabKeys(event, group, tab)}>{title(tab)}</button>
                    {#if closable(tab)}<button type="button" class="close-tab" tabindex="-1" aria-hidden="true" title={`Close ${title(tab)}`} onclick={() => change(closeWindow(layout, tab))}><Icon icon={X} size="xs" /></button>{/if}
                  </span>
                {/each}
              </div>
            {:else}<strong>{item.title}</strong>{/if}
            <span class="controls">
              {#if group.link !== undefined}
                <button type="button" aria-label={`Detach ${item.title}`} title="Attached. Click to detach" onclick={() => change(detachWindow(layout, group.id))}><Icon icon={Link2} size="sm" /></button>
              {/if}
              {#if !fixed}
                <Menu open={menu === group.id} onOpenChange={(open) => { menu = open ? group.id : null }} label={`Move ${item.title}`} items={destinations(group)}>
                  {#snippet trigger(props)}
                    <button type="button" {...props} aria-label={`Move ${item.title}`} title="Move. Arrow keys move, Shift and arrows resize" onkeydown={(event) => nudge(event, group)}><Icon icon={Move} size="sm" /></button>
                  {/snippet}
                </Menu>
                <button type="button" aria-label={`${group.collapsed ? 'Expand' : 'Collapse'} ${item.title}`} aria-expanded={!group.collapsed} title={group.collapsed ? 'Expand' : 'Collapse'}
                  onclick={() => change(collapseWindow(layout, group.id, !group.collapsed))}><Icon icon={group.collapsed ? Maximize2 : Minus} size="sm" /></button>
              {/if}
              {#if !several && closable(item.id)}<button type="button" aria-label={`Close ${item.title}`} title="Close" onclick={() => change(closeWindow(layout, item.id))}><Icon icon={X} size="sm" /></button>{/if}
            </span>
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
          style={`${box(contentRect(group.collapsed ? { ...group, bounds: { ...group.bounds, height: group.rect.height } } : group))};z-index:${zIndex + index * 2 + 1}`}
          onpointerdowncapture={() => raise(group.id)} onfocusin={() => raise(group.id)}>{@render content(item.id)}</div>
      {/if}
    {/if}
  {/each}
  {#if preview}<div class="preview" style={`${box(preview)};z-index:${zIndex + shown.groups.length * 2 + 1}`}></div>{/if}
  <div bind:this={shield} class="shield" class:pressed={drag !== null} class:dragging={draft !== null} style={`z-index:${zIndex + shown.groups.length * 2 + 2}`} aria-hidden="true"
    onpointermove={moved} onpointerup={released} onpointercancel={cancel} onlostpointercapture={cancel}></div>
</div>

<style>
  /* No stacking context here: the host may place other fixed content between windows. */
  .tint-window-layer { position: absolute; inset: 0; pointer-events: none; }
  .frame, .content, .edge, .preview { position: fixed; box-sizing: border-box; }
  .frame, .content, .edge > i { pointer-events: auto; }
  .hidden { visibility: hidden; }
  /* Windows over a live canvas are flat glass: square, one border, no shadow. */
  .frame, .content {
    --tint-radius-sm: var(--tint-radius-none);
    --tint-radius-md: var(--tint-radius-none);
    --tint-radius-lg: var(--tint-radius-none);
    color: var(--tint-ink);
    font-size: var(--tint-font-size-sm);
  }
  /* A window in a host's area is part of that surface and keeps its scheme. */
  :is(.frame, .content):not([data-place^='area:']) {
    color-scheme: dark;
    --tint-muted: color-mix(in srgb, var(--tint-chrome-ink) 82%, var(--tint-bg));
    color: var(--tint-chrome-ink);
  }
  .frame { border: 1px solid var(--tint-chrome-border); background: var(--tint-chrome); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
  .frame[data-place^='area:'] { background: var(--tint-surface); -webkit-backdrop-filter: none; backdrop-filter: none; }
  .content { overflow: auto; border: 1px solid transparent; border-top: 0; }
  .title { display: flex; box-sizing: border-box; height: 35px; align-items: stretch; border-bottom: 1px solid var(--tint-chrome-border); user-select: none; }
  .movable { cursor: grab; touch-action: none; }
  strong { min-width: 0; flex: 1; align-self: center; overflow: hidden; padding-inline: var(--tint-space-3); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
  .tabs { display: flex; min-width: 0; flex: 1; overflow-x: auto; scrollbar-width: none; }
  .tab { display: flex; flex: none; align-items: stretch; border-inline-end: 1px solid var(--tint-chrome-border); }
  .tab:not(.active) { color: var(--tint-muted); }
  .tab.active { box-shadow: inset 0 2px var(--tint-accent); background: var(--tint-accent-soft); color: inherit; }
  button { display: inline-flex; align-items: center; justify-content: center; min-width: 28px; border: 0; padding: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
  [role='tab'] { padding-inline: var(--tint-space-3) var(--tint-space-1); }
  .tab > :last-child[role='tab'] { padding-inline-end: var(--tint-space-3); }
  .close-tab { min-width: 24px; }
  .controls { display: flex; flex: none; align-items: stretch; margin-inline-start: auto; }
  .controls :global(.tint-menu-anchor) { display: flex; }
  .controls button:hover, .tab button:hover { background: var(--tint-accent-soft); }
  button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: -2px; }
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
  .preview { border: 2px solid var(--tint-accent); background: color-mix(in srgb, var(--tint-accent) 18%, transparent); }
  .shield { position: fixed; inset: 0 auto auto 0; width: 0; height: 0; }
  /* Up from the press: a frame below can take the pointer despite the capture. */
  .shield.pressed { inset: 0; width: auto; height: auto; pointer-events: auto; }
  .shield.dragging { cursor: grabbing; }
  @media (pointer: coarse) { .controls button { min-width: 40px; } }
</style>
