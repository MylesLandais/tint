<script lang="ts">
  import { emptyWindowLayout, openWindow, type WindowLayout } from '../../../core/window'
  import type { WindowFrame } from './types'
  import WindowLayer from './WindowLayer.svelte'

  let { initial, onChange, visible, onFrames }: {
    initial?: WindowLayout; onChange?: (layout: WindowLayout) => void; visible?: readonly string[]; onFrames?: (frames: WindowFrame[]) => void
  } = $props()
  const start = () => openWindow(openWindow(emptyWindowLayout(), 'chat', { rect: { x: 40, y: 40, width: 300, height: 240 } }), 'state', { rect: { x: 500, y: 40, width: 300, height: 240 } })
  // svelte-ignore state_referenced_locally
  let layout = $state.raw(initial ?? start())
  let area = $state<HTMLElement | null>(null)
</script>

<div data-stage style="position: relative; height: 600px">
  <WindowLayer items={[{ id: 'chat', title: 'Conversation' }, { id: 'state', title: 'State', closable: false }, { id: 'game', title: 'Game', external: true }]}
    {layout} {visible} {onFrames} areas={[{ id: 'nav', label: 'Navigation', element: area }]} onLayoutChange={(next) => { layout = next; onChange?.(next) }}>
    {#snippet content(id)}<label>{id} draft<input /></label>{/snippet}
  </WindowLayer>
</div>
<aside bind:this={area} data-area>Navigation</aside>
