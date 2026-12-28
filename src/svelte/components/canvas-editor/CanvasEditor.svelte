<!--
  Adds editing tools to a canvas. One tool is active at a time; the canvas
  decides what pointer input means for it. A tool with settings opens a panel
  that stays beside the palette while the tool is active. The panel is not a
  dialog: focus stays on the canvas.
-->
<script lang="ts" generics="Id extends string">
  import { pressTool, toolForKey } from '../../../core/canvas-editor'
  import { FloatingToolbar, ToolbarAction } from '../toolbar'
  import type { CanvasEditorProps } from './types'

  let {
    label, tools, tool, onToolChange, anchor = 'top-left', orientation = 'vertical',
    escapeToDefault = true, disabled = false,
    children, panel, class: className,
  }: CanvasEditorProps<Id> = $props()
  const panelId = $props.id()
  let root = $state<HTMLDivElement | null>(null)
  let active = $derived(tools.find((item) => item.id === tool) ?? tools[0])
  let showPanel = $derived(Boolean(panel && active?.options))

  function editable(target: EventTarget | null) {
    return target instanceof HTMLElement
      && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  }

  // Keys reach the editor after the canvas has had them. A canvas that used
  // Escape to cancel a gesture calls preventDefault, so Escape only leaves the
  // tool when there was nothing to cancel.
  $effect(() => {
    const element = root
    if (!element) return
    function keydown(event: KeyboardEvent) {
      if (disabled || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (editable(event.target)) return
      if (event.key === 'Escape' && !escapeToDefault) return
      const next = toolForKey(tools, tool, event.key)
      if (next === undefined) return
      event.preventDefault()
      onToolChange(next)
    }
    element.addEventListener('keydown', keydown)
    return () => element.removeEventListener('keydown', keydown)
  })
</script>

<div bind:this={root} data-tint-canvas-editor="" class={['canvas-editor', className]}>
  {@render children(tool)}
  <div class="dock" data-anchor={anchor}>
    <FloatingToolbar {label} {orientation}>
      {#each tools as item (item.id)}
        <ToolbarAction label={item.label} icon={item.icon} shortcut={item.shortcut} disabled={disabled || item.disabled}
          pressed={item.id === tool} controls={item.options && item.id === tool && showPanel ? panelId : undefined}
          onPress={() => onToolChange(pressTool(tools, tool, item.id))} />
      {/each}
    </FloatingToolbar>
    {#if showPanel && active}
      <section id={panelId} class="tool-panel" aria-label={`${active.label} settings`}>
        <h2>{active.label}</h2>
        {@render panel?.(active.id)}
      </section>
    {/if}
  </div>
</div>

<style>
  .canvas-editor { position: relative; min-width: 0; }
  .dock {
    position: absolute;
    display: flex;
    align-items: flex-start;
    gap: var(--tint-space-2);
    z-index: var(--tint-layer-tools);
    pointer-events: none;
  }
  .dock[data-anchor='top-left'] { top: var(--tint-space-3); left: var(--tint-space-3); }
  .dock[data-anchor='top-right'] { top: var(--tint-space-3); right: var(--tint-space-3); flex-direction: row-reverse; }
  .dock[data-anchor='bottom-left'] { bottom: var(--tint-space-3); left: var(--tint-space-3); align-items: flex-end; }
  .dock[data-anchor='bottom-center'] {
    bottom: var(--tint-space-3); left: 50%; transform: translateX(-50%);
    flex-direction: column-reverse; align-items: center;
  }
  .dock[data-anchor='bottom-right'] { bottom: var(--tint-space-3); right: var(--tint-space-3); flex-direction: row-reverse; align-items: flex-end; }
  .tool-panel {
    display: grid;
    gap: var(--tint-space-2);
    min-width: 12rem;
    max-width: min(18rem, calc(100vw - 6rem));
    padding: var(--tint-space-3);
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: color-mix(in srgb, var(--tint-panel) var(--tint-overlay-opacity), transparent);
    backdrop-filter: blur(var(--tint-overlay-blur));
    box-shadow: var(--tint-overlay-shadow) var(--tint-shadow-color);
    color: var(--tint-ink);
    pointer-events: auto;
  }
  .tool-panel h2 { margin: 0; font-size: var(--tint-font-size-sm); font-weight: 600; }
</style>
