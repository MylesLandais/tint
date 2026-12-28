<script lang="ts">
  import { Portal } from 'carbon-components-svelte'
  import { tick, type Snippet } from 'svelte'
  import { edgeEnabledIndex, nextEnabledIndex, typeaheadIndex } from '../../../core/interaction/navigation'
  import { positionOverlay } from '../../../core/interaction/position'
  import { observeOverlaySize } from '../overlay/observeSize'
  import type { MenuItem, MenuSeparator, MenuTriggerProps } from './types'

  type Props = {
    open: boolean
    onOpenChange: (open: boolean) => void
    items: readonly (MenuItem | MenuSeparator)[]
    trigger?: Snippet<[MenuTriggerProps]>
    label?: string
    side?: 'top' | 'bottom'
    /** Match a themed trigger when the menu is portaled outside its subtree. */
    theme?: string
    class?: string
  }

  let { open, onOpenChange, items, trigger, side = 'bottom', label = 'Menu', theme, class: className }: Props = $props()
  const id = $props.id()
  let anchor = $state<HTMLDivElement>()
  let menuNode = $state<HTMLDivElement>()
  let activeIndex = $state(-1)
  let position = $state({ top: 0, left: 0 })
  let search = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const symbols = $derived(items.length > 0 && items.length <= 10 && items.every(item => !('type' in item) && item.symbol))
  let tip = $state(0)
  let above = $state(false)
  const options = $derived(items.map((item) => ({ disabled: 'type' in item || item.disabled })))

  function triggerNode() {
    return anchor?.querySelector<HTMLElement>('[data-tint-trigger]') ?? anchor
  }

  function updatePosition() {
    const node = triggerNode()
    if (!node || !menuNode) return
    const rect = node.getBoundingClientRect()
    const size = menuNode.getBoundingClientRect()
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    const center = rect.left + rect.width / 2
    const controls = symbols ? node.closest('.tint-video-controls') : null
    const gap = controls ? 25 : symbols ? 9 : 6
    const result = positionOverlay(rect, size, viewport, side, gap)
    if (symbols) {
      const bounds = controls?.getBoundingClientRect()
      const start = Math.max(8, bounds?.left ?? 0)
      const end = Math.min(viewport.width - 8, bounds?.right ?? viewport.width)
      result.left = Math.max(8, Math.min(Math.max(start, center - size.width / 2), end - size.width))
      tip = Math.max(16, Math.min(size.width - 16, center - result.left))
      above = result.side === 'top'
    }
    position = result
  }

  function focusItem(index: number) {
    if (index < 0) return
    activeIndex = index
    menuNode?.querySelector<HTMLElement>(`[data-menu-index="${index}"]`)?.focus()
  }

  function selectItem(item: MenuItem) {
    if (item.disabled) return
    item.onSelect?.()
    onOpenChange(false)
    triggerNode()?.focus()
  }

  function onMenuKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      // A menu inside a modal owns the first Escape.
      event.preventDefault()
      event.stopPropagation()
      onOpenChange(false)
      triggerNode()?.focus()
      return
    }
    let next = -1
    if (symbols && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      next = nextEnabledIndex(options, activeIndex, event.key === 'ArrowRight' ? 1 : -1)
    } else if (event.key === 'ArrowDown') next = nextEnabledIndex(options, activeIndex, 1)
    else if (event.key === 'ArrowUp') next = nextEnabledIndex(options, activeIndex, -1)
    else if (event.key === 'Home') next = edgeEnabledIndex(options, 'first')
    else if (event.key === 'End') next = edgeEnabledIndex(options, 'last')
    else if (event.key === 'Tab') { onOpenChange(false); return }
    else if (event.key.length === 1 && event.key !== ' ' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      search += event.key.toLocaleLowerCase()
      clearTimeout(searchTimer)
      searchTimer = setTimeout(() => { search = '' }, 500)
      const labels = items.map((item, index) => ({
        disabled: options[index].disabled,
        label: 'type' in item ? '' : typeof item.label === 'string' ? item.label : menuNode?.querySelector<HTMLElement>(`[data-menu-index="${index}"]`)?.textContent ?? '',
      }))
      let match = typeaheadIndex(labels, search, activeIndex)
      if (match < 0 && search.length > 1) {
        search = event.key.toLocaleLowerCase()
        match = typeaheadIndex(labels, search, activeIndex)
      }
      if (match >= 0) { event.preventDefault(); focusItem(match) }
      return
    }
    else return
    event.preventDefault()
    focusItem(next)
  }

  $effect(() => {
    if (!open) return
    const first = edgeEnabledIndex(options, 'first')
    activeIndex = first
    let live = true
    let stopObserving = () => {}
    void tick().then(() => {
      if (!live) return
      updatePosition()
      focusItem(first)
      stopObserving = observeOverlaySize(triggerNode(), menuNode, updatePosition)
    })
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onOpenChange(false)
      triggerNode()?.focus()
    }
    const onPointerdown = (event: Event) => {
      const target = event.target
      if (target instanceof Node && (anchor?.contains(target) || menuNode?.contains(target))) return
      onOpenChange(false)
    }
    document.addEventListener('keydown', onKeydown)
    document.addEventListener('pointerdown', onPointerdown)
    if (symbols) document.addEventListener('focusin', onPointerdown)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      live = false
      stopObserving()
      clearTimeout(searchTimer)
      search = ''
      document.removeEventListener('keydown', onKeydown)
      document.removeEventListener('pointerdown', onPointerdown)
      document.removeEventListener('focusin', onPointerdown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  })
</script>

<div bind:this={anchor} class="tint-menu-anchor">
  {#if trigger}
    {@render trigger({ id: `${id}-trigger`, 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': `${id}-menu`, 'data-tint-trigger': '', onclick: () => onOpenChange(!open) })}
  {:else}
    <button id={`${id}-trigger`} type="button" class="tint-button" data-variant="secondary" data-size="md" data-tint-trigger="" aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`} onclick={() => onOpenChange(!open)}>{label}</button>
  {/if}
</div>

{#if open}
  <Portal target={symbols ? anchor?.closest<HTMLElement>(':fullscreen,dialog,[role="dialog"]') ?? null : null}>
    <div
      bind:this={menuNode}
      id={`${id}-menu`}
      role="menu"
      data-theme={theme}
      tabindex="-1"
      aria-label={label}
      class={['tint-menu', className].filter(Boolean).join(' ')}
      class:symbols
      class:above
      style:--columns={Math.min(items.length, 5)}
      style:--tip={tip + 'px'}
      style:top={`${position.top}px`}
      style:left={`${position.left}px`}
      onkeydown={onMenuKeydown}
    >
      {#each items as item, index (item.id)}
        {#if 'type' in item}
          <div role="separator" class="separator"></div>
        {:else}
          <button
            type="button"
            role={symbols && item.selected !== undefined ? 'menuitemcheckbox' : 'menuitem'}
            aria-checked={symbols ? item.selected : undefined}
            data-menu-index={index}
            class:selected={symbols && item.selected}
            data-danger={item.danger || undefined}
            disabled={item.disabled}
            tabindex={activeIndex === index ? 0 : -1}
            onclick={() => selectItem(item)}
          >
            {#if symbols}
              <span aria-hidden="true">{item.symbol}</span>
              <span class="visually-hidden">{#if typeof item.label === 'string'}{item.label}{:else}{@render item.label()}{/if}</span>
            {:else if typeof item.label === 'string'}{item.label}{:else}{@render item.label()}{/if}
          </button>
        {/if}
      {/each}
    </div>
  </Portal>
{/if}

<style>
  .tint-menu-anchor { display: inline-flex; }
  .tint-menu { position: fixed; z-index: var(--tint-layer-portal); min-width: 11rem; max-width: min(22rem, calc(100vw - 1rem)); max-height: min(26rem, calc(100vh - 1rem)); overflow: auto; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); padding: var(--tint-space-1) 0; background: var(--tint-panel); color: var(--tint-ink); box-shadow: 0 12px 24px -6px var(--tint-shadow-color); }
  .tint-menu button[data-menu-index] { display: block; width: 100%; border: 0; padding: var(--tint-space-2) var(--tint-space-3); background: transparent; color: inherit; font: inherit; font-size: var(--tint-font-size-sm); text-align: left; cursor: default; }
  .tint-menu button[data-menu-index]:is(:hover, :focus-visible) { background: var(--tint-accent-soft); outline: none; }
  .tint-menu button[data-menu-index]:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: calc(var(--tint-focus-width) * -1); }
  .tint-menu button[data-menu-index][data-danger] { color: var(--tint-danger-ink); }
  .tint-menu button[data-menu-index]:disabled { opacity: 0.5; cursor: not-allowed; }
  .separator { height: 1px; margin: var(--tint-space-1) 0; background: var(--tint-border); }
  .tint-menu.symbols {
    --choice: 2rem;
    display: grid;
    grid-template-columns: repeat(var(--columns), var(--choice));
    min-width: 0;
    box-sizing: border-box;
    padding: .125rem .25rem;
    border: none;
    border-radius: var(--tint-radius-lg);
    background: var(--tint-chrome);
    color: var(--tint-chrome-ink);
    box-shadow: inset 0 0 0 1px var(--tint-chrome-border), 0 .125rem .625rem var(--tint-shadow-color);
    overflow: visible;
  }
  .symbols:not(:has(button:nth-child(6))) { border-radius: var(--tint-radius-full); }
  .symbols::after {
    content: ''; position: absolute; left: var(--tip); top: 0; translate: -50% -100%;
    border: .3125rem solid transparent; border-top: none; border-bottom-color: var(--tint-chrome);
  }
  .symbols.above::after { top: 100%; translate: -50% 0; rotate: 180deg; }
  .symbols button[data-menu-index] {
    display: grid; place-items: center; height: var(--choice); padding: 0;
    font-size: 1.0625rem; border-radius: var(--tint-radius-full); cursor: pointer;
  }
  .symbols button[data-menu-index]:is(:hover, :focus-visible, .selected) {
    background: color-mix(in srgb, currentColor 16%, transparent);
  }
  .symbols button[data-menu-index]:focus-visible { outline-color: currentColor; }
  .visually-hidden { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
  @media (pointer: coarse) {
    .tint-menu.symbols { --choice: 2.75rem; padding-block: 0; }
  }
</style>
