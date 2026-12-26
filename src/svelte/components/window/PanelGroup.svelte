<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import { tick, type Snippet } from 'svelte'
  import type { WindowTabPlacement, WindowTabPresentation } from '../../../core/window'
  import Icon from '../icon/Icon.svelte'
  import type { PanelGroupTab } from './types'

  type Props = {
    tabs: readonly PanelGroupTab[]
    active: string
    onSelect: (id: string) => void
    onClose?: (id: string) => void
    /** Where the tab strip sits. Defaults to horizontal `top`. */
    placement?: WindowTabPlacement
    /** Tab density when tabs have icons. Defaults to `both`. */
    presentation?: WindowTabPresentation
    label: string
    /** Contextual actions placed at the end of the tab strip. */
    toolbar?: Snippet
    /** Renders each tab's content once in a flat keyed list so inactive tabs keep their state. */
    content: Snippet<[string]>
    class?: string
  }
  let {
    tabs, active, onSelect, onClose, placement = 'top', presentation = 'both',
    label, toolbar, content, class: className,
  }: Props = $props()

  const uid = $props.id()
  let root = $state<HTMLDivElement>()
  const vertical = $derived(placement === 'left' || placement === 'right')
  const showIcon = (tab: PanelGroupTab) => Boolean(tab.icon) && presentation !== 'label'
  const showLabel = (tab: PanelGroupTab) => presentation !== 'icon' || !tab.icon

  async function keydown(event: KeyboardEvent, tab: PanelGroupTab) {
    const count = tabs.length
    const index = tabs.findIndex((entry) => entry.id === tab.id)
    if (index < 0) return
    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft'
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight'
    if (event.key === 'Delete' && tab.closable && onClose) {
      event.preventDefault()
      onClose(tab.id)
      return
    }
    const next = event.key === nextKey ? (index + 1) % count
      : event.key === prevKey ? (index - 1 + count) % count
      : event.key === 'Home' ? 0
      : event.key === 'End' ? count - 1
      : -1
    if (next < 0) return
    event.preventDefault()
    const id = tabs[next]!.id
    onSelect(id)
    await tick()
    root?.querySelector<HTMLElement>(`[role="tab"][data-tab="${CSS.escape(id)}"]`)?.focus()
  }
</script>

<div bind:this={root} class={['tint-panel-group', className]} data-tint-panel-group data-placement={placement} data-presentation={presentation}>
  <header class="header">
    <div class="tabs" role="tablist" aria-label={label} aria-orientation={vertical ? 'vertical' : 'horizontal'}>
      {#each tabs as tab (tab.id)}
        {@const selected = tab.id === active}
        <span class="tab" class:active={selected} role="presentation">
          <button type="button" role="tab" id={`${uid}-${tab.id}-tab`} data-tab={tab.id}
            aria-selected={selected} aria-controls={`${uid}-${tab.id}-panel`}
            aria-label={showLabel(tab) ? undefined : tab.title}
            title={showLabel(tab) ? undefined : tab.title}
            aria-keyshortcuts={tab.closable && onClose ? 'Delete' : undefined}
            tabindex={selected ? 0 : -1}
            onclick={() => onSelect(tab.id)} onkeydown={(event) => void keydown(event, tab)}>
            {#if showIcon(tab) && tab.icon}<Icon icon={tab.icon} size="sm" />{/if}
            {#if showLabel(tab)}<span class="label">{tab.title}</span>{/if}
            {#if tab.badge && showLabel(tab)}<span class="badge">{tab.badge}</span>{/if}
          </button>
          {#if tab.closable && onClose && showLabel(tab)}
            <button type="button" class="close" tabindex="-1" aria-hidden="true" title={`Close ${tab.title}`} onclick={() => onClose(tab.id)}><Icon icon={X} size="xs" /></button>
          {/if}
        </span>
      {/each}
    </div>
    {#if toolbar}<div class="toolbar">{@render toolbar()}</div>{/if}
  </header>
  <div class="body">
    {#each tabs as tab (tab.id)}
      {@const selected = tab.id === active}
      <div class="pane" role="tabpanel" id={`${uid}-${tab.id}-panel`} aria-labelledby={`${uid}-${tab.id}-tab`}
        class:hidden={!selected} inert={!selected}>{@render content(tab.id)}</div>
    {/each}
  </div>
</div>

<style>
  .tint-panel-group {
    display: flex;
    min-width: 0;
    min-height: 0;
    height: 100%;
    flex-direction: column;
    border: 1px solid var(--tint-border);
    background: var(--tint-surface);
    color: var(--tint-ink);
    font-size: var(--tint-font-size-sm);
  }
  .tint-panel-group[data-placement='bottom'] { flex-direction: column-reverse; }
  .tint-panel-group[data-placement='left'] { flex-direction: row; }
  .tint-panel-group[data-placement='right'] { flex-direction: row-reverse; }

  .header {
    display: flex;
    flex: none;
    align-items: stretch;
    min-height: 2.25rem;
    background: var(--tint-panel);
    border-bottom: 1px solid var(--tint-border);
  }
  [data-placement='bottom'] > .header { border-bottom: 0; border-top: 1px solid var(--tint-border); }
  [data-placement='left'] > .header, [data-placement='right'] > .header {
    flex-direction: column;
    min-height: 0;
    width: 2.25rem;
    border-bottom: 0;
  }
  [data-placement='left'] > .header { border-inline-end: 1px solid var(--tint-border); }
  [data-placement='right'] > .header { border-inline-start: 1px solid var(--tint-border); }
  [data-placement='left'][data-presentation='label'] > .header,
  [data-placement='right'][data-presentation='label'] > .header,
  [data-placement='left'][data-presentation='both'] > .header,
  [data-placement='right'][data-presentation='both'] > .header { width: 8.5rem; }

  .tabs { display: flex; min-width: 0; flex: 1; overflow-x: auto; scrollbar-width: none; }
  [data-placement='left'] .tabs, [data-placement='right'] .tabs { flex-direction: column; overflow-x: hidden; overflow-y: auto; }

  .tab { display: flex; flex: none; align-items: stretch; border-inline-end: 1px solid var(--tint-border); color: var(--tint-muted); }
  [data-placement='left'] .tab, [data-placement='right'] .tab { border-inline-end: 0; border-bottom: 1px solid var(--tint-border); }
  .tab.active { box-shadow: inset 0 2px var(--tint-accent); background: var(--tint-surface); color: var(--tint-ink); }
  [data-placement='bottom'] .tab.active { box-shadow: inset 0 -2px var(--tint-accent); }
  [data-placement='left'] .tab.active { box-shadow: inset 2px 0 var(--tint-accent); }
  [data-placement='right'] .tab.active { box-shadow: inset -2px 0 var(--tint-accent); }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--tint-space-1);
    min-width: 2rem;
    min-height: 2rem;
    border: 0;
    padding: 0 var(--tint-space-2);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:hover { background: var(--tint-accent-soft); }
  button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: -2px; }
  .label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badge { font-size: var(--tint-font-size-xs); color: var(--tint-muted); }
  .close { min-width: 1.5rem; padding: 0 var(--tint-space-1); }

  .toolbar { display: flex; flex: none; align-items: center; gap: var(--tint-space-1); padding-inline: var(--tint-space-1); margin-inline-start: auto; }
  [data-placement='left'] .toolbar, [data-placement='right'] .toolbar { flex-direction: column; margin-inline-start: 0; margin-top: auto; padding: var(--tint-space-1) 0; }

  .body { position: relative; min-width: 0; min-height: 0; flex: 1; }
  .pane { position: absolute; inset: 0; overflow: auto; }
  .pane.hidden { visibility: hidden; pointer-events: none; }
</style>
