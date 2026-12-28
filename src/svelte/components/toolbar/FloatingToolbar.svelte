<script lang="ts">
  import type { Snippet } from 'svelte'
  import { nextEnabledIndex, edgeEnabledIndex } from '../../../core/interaction/navigation'
  import type { ToolbarAnchor } from './types'

  type Props = {
    label: string
    orientation?: 'horizontal' | 'vertical'
    /** Inline bars wrap inside existing chrome and add no floating surface. */
    appearance?: 'floating' | 'inline'
    anchor?: ToolbarAnchor
    class?: string
    children: Snippet
  }

  let {
    label,
    orientation = 'horizontal',
    anchor = 'none',
    appearance = 'floating',
    class: className,
    children,
  }: Props = $props()
  // Keep Tab access for existing consumers. Never intercept input editing,
  // shortcuts or a nested toolbar's navigation.
  function navigate(event: KeyboardEvent & { currentTarget: HTMLDivElement }) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const root = event.currentTarget
    const target = event.target
    if (!(target instanceof HTMLButtonElement) || target.closest('[role="toolbar"]') !== root) return
    const vertical = orientation === 'vertical'
    const forward = vertical ? 'ArrowDown' : 'ArrowRight'
    const back = vertical ? 'ArrowUp' : 'ArrowLeft'
    if (![forward, back, 'Home', 'End'].includes(event.key)) return
    const buttons = Array.from(root.querySelectorAll('button')).filter(button =>
      button.closest('[role="toolbar"]') === root && !button.matches(':disabled') &&
      !button.closest('[hidden], [inert]') && button.getAttribute('aria-disabled') !== 'true' &&
      button.getClientRects().length > 0 && getComputedStyle(button).visibility === 'visible')
    const rtl = !vertical && getComputedStyle(root).direction === 'rtl'
    const next = event.key === 'Home' || event.key === 'End'
      ? edgeEnabledIndex(buttons, event.key === 'Home' ? 'first' : 'last')
      : nextEnabledIndex(buttons, buttons.indexOf(target), (event.key === forward) !== rtl ? 1 : -1)
    if (next < 0) return
    event.preventDefault()
    buttons[next]?.focus()
  }
</script>

<div
  role="toolbar"
  onkeydown={navigate}
  tabindex="-1"
  aria-label={label}
  aria-orientation={orientation}
  data-tint-floating-toolbar=""
  data-appearance={appearance}
  data-anchor={appearance === 'inline' ? 'none' : anchor}
  data-orientation={orientation}
  class={['floating-toolbar', className]}
>
  {@render children()}
</div>

<style>
  .floating-toolbar {
    display: inline-flex;
    align-items: center;
    gap: var(--tint-toolbar-gap);
    pointer-events: auto;
  }

  .floating-toolbar[data-appearance='inline'] {
    min-width: 0;
    max-width: 100%;
    flex-wrap: wrap;
  }

  .floating-toolbar[data-appearance='floating'] {
    padding: var(--tint-space-1);
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    -webkit-backdrop-filter: blur(var(--tint-overlay-blur));
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
    z-index: var(--tint-layer-tools);
  }

  .floating-toolbar[data-orientation='vertical'] {
    flex-direction: column;
  }

  .floating-toolbar[data-anchor='top-left'] {
    position: absolute;
    top: var(--tint-viewport-inset);
    left: var(--tint-viewport-inset);
  }

  .floating-toolbar[data-anchor='top-center'] {
    position: absolute;
    top: var(--tint-viewport-inset);
    left: 50%;
    transform: translateX(-50%);
  }

  .floating-toolbar[data-anchor='top-right'] {
    position: absolute;
    top: var(--tint-viewport-inset);
    right: var(--tint-viewport-inset);
  }

  .floating-toolbar[data-anchor='bottom-left'] {
    position: absolute;
    bottom: var(--tint-viewport-inset);
    left: var(--tint-viewport-inset);
  }

  .floating-toolbar[data-anchor='bottom-center'] {
    position: absolute;
    bottom: var(--tint-viewport-inset);
    left: 50%;
    transform: translateX(-50%);
  }

  .floating-toolbar[data-anchor='bottom-right'] {
    position: absolute;
    bottom: var(--tint-toolbar-bottom-offset);
    right: var(--tint-viewport-inset);
  }
</style>
