<script lang="ts">
  import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left'
  import Icon from '../icon/Icon.svelte'
  import Popover from '../popover/Popover.svelte'
  import type { ViewMenuLayout, ViewMenuWindow } from './types'

  type Props = {
    layouts?: readonly ViewMenuLayout[]
    value: ViewMenuLayout
    onChange: (layout: ViewMenuLayout) => void
    windows?: readonly ViewMenuWindow[]
    onWindowChange?: (id: string, open: boolean) => void
    label?: string
    class?: string
  }
  let { layouts = ['float', 'dock', 'focus', 'tile'], value, onChange, windows = [], onWindowChange, label = 'View', class: className }: Props = $props()
  let open = $state(false)
  const names: Record<ViewMenuLayout, string> = { float: 'Float', dock: 'Dock', split: 'Split', focus: 'Focus', tile: 'Tile' }
  const shapes: Record<ViewMenuLayout, string> = {
    float: 'M5 5h12v6H5zM23 5h12v11H23z',
    dock: 'M27 1h12v24H27z',
    split: 'M1 1h9v24H1zM11 1h17v16H11zM11 18h17v7H11zM29 1h10v24H29z',
    focus: '',
    tile: 'M19.5 1h1v24h-1zM1 12.5h38v1H1z',
  }
</script>

<Popover {open} onOpenChange={(next) => { open = next }} {label} class={['tint-view-menu', className].filter(Boolean).join(' ')}>
  {#snippet trigger(props)}
    <button type="button" class="tint-button" data-variant="ghost" data-size="sm" {...props} aria-label={label} title={label}><Icon icon={PanelsTopLeft} size="sm" /></button>
  {/snippet}
  <div class="layouts" role="group" aria-label="Layout">
    {#each layouts as layout (layout)}
      <button type="button" aria-pressed={layout === value} onclick={() => { onChange(layout); open = false }}>
        <svg width="40" height="26" viewBox="0 0 40 26" aria-hidden="true"><rect x=".5" y=".5" width="39" height="25" fill="none" stroke="currentColor" /><path d={shapes[layout]} fill="currentColor" /></svg>
        {names[layout]}
      </button>
    {/each}
  </div>
  {#if windows.length}
    <div class="windows" role="group" aria-label="Windows">
      {#each windows as item (item.id)}
        <label><input type="checkbox" checked={item.open} onchange={(event) => onWindowChange?.(item.id, event.currentTarget.checked)} /><span>{item.label}</span></label>
      {/each}
    </div>
  {/if}
</Popover>

<style>
  :global(.tint-popover-panel.tint-view-menu) { border-radius: var(--tint-radius-none); box-shadow: none; }
  .layouts { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: var(--tint-space-1); }
  .layouts button { display: grid; justify-items: center; gap: var(--tint-space-1); min-width: 4rem; border: 1px solid transparent; padding: var(--tint-space-2) var(--tint-space-1); background: none; color: var(--tint-ink); font: inherit; font-size: var(--tint-font-size-xs); cursor: pointer; }
  .layouts button:hover { background: var(--tint-accent-soft); }
  .layouts button[aria-pressed='true'] { border-color: var(--tint-accent); background: var(--tint-accent-soft); }
  .layouts button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: -2px; }
  .windows { display: grid; margin-top: var(--tint-space-2); border-top: 1px solid var(--tint-border); padding-top: var(--tint-space-2); }
  label { display: flex; min-height: 1.75rem; align-items: center; gap: var(--tint-space-2); font-size: var(--tint-font-size-sm); }
  input { width: 1rem; height: 1rem; accent-color: var(--tint-accent); }
</style>
