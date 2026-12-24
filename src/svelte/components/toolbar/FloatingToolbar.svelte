<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { ToolbarAnchor } from './types'

  type Props = {
    label: string
    orientation?: 'horizontal' | 'vertical'
    anchor?: ToolbarAnchor
    class?: string
    children: Snippet
  }

  let {
    label,
    orientation = 'horizontal',
    anchor = 'none',
    class: className,
    children,
  }: Props = $props()
</script>

<div
  role="toolbar"
  tabindex="-1"
  aria-label={label}
  aria-orientation={orientation}
  data-tint-floating-toolbar=""
  data-anchor={anchor}
  data-orientation={orientation}
  class={['floating-toolbar', className]}
>
  {@render children()}
</div>

<style>
  .floating-toolbar {
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.25rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) 90%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 8px 24px var(--tint-shadow-color);
    pointer-events: auto;
    z-index: 16;
  }

  .floating-toolbar[data-orientation='vertical'] {
    flex-direction: column;
  }

  .floating-toolbar[data-anchor='top-left'] {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
  }

  .floating-toolbar[data-anchor='top-center'] {
    position: absolute;
    top: 0.75rem;
    left: 50%;
    transform: translateX(-50%);
  }

  .floating-toolbar[data-anchor='top-right'] {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
  }

  .floating-toolbar[data-anchor='bottom-left'] {
    position: absolute;
    bottom: 0.75rem;
    left: 0.75rem;
  }

  .floating-toolbar[data-anchor='bottom-center'] {
    position: absolute;
    bottom: 0.75rem;
    left: 50%;
    transform: translateX(-50%);
  }

  .floating-toolbar[data-anchor='bottom-right'] {
    position: absolute;
    bottom: var(--tint-toolbar-bottom-offset, 0.75rem);
    right: 0.75rem;
  }
</style>
