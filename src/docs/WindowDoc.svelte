<script lang="ts">
  import { ViewMenu, WindowLayer, arrangeWindows, closeWindow, emptyWindowLayout, openWindow, windowGroup, type ViewMenuLayout, type WindowLayout } from '../svelte/components/window'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  const items = [{ id: 'notes', title: 'Notes' }, { id: 'state', title: 'State' }, { id: 'log', title: 'Log' }]
  let layout = $state.raw<WindowLayout>(openWindow(openWindow(openWindow(emptyWindowLayout({ bottom: 110 }), 'notes', { rect: { x: 24, y: 24, width: 280, height: 180 } }), 'state', { rect: { x: 340, y: 60, width: 280, height: 180 } }), 'log', { place: 'bottom' }))
  let mode = $state<ViewMenuLayout>('float')
  let shelf = $state<HTMLElement | null>(null)
  function arrange(next: ViewMenuLayout) { mode = next; if (next === 'float' || next === 'dock') layout = arrangeWindows(layout, next) }

  const api: ApiRow[] = [
    { prop: 'items', type: 'WindowItem[]', description: 'Every window that can be open. Set closable to false to keep one open, or external when the host draws the content.' },
    { prop: 'layout', type: 'WindowLayout', description: 'Host-owned layout. Save it as JSON and restore it with readWindowLayout.' },
    { prop: 'onLayoutChange', type: '(layout: WindowLayout) => void', description: 'Called once a move, resize or command is finished.' },
    { prop: 'content', type: 'Snippet<[string]>', description: 'Content of one window by id. It never moves in the document.' },
    { prop: 'areas', type: 'WindowArea[]', description: 'Places outside the stage that accept windows, such as a sidebar.' },
    { prop: 'visible', type: 'string[]', description: 'Show only these windows. The others stay open and keep their content.' },
    { prop: 'compactBelow', type: 'number', description: 'Stage width below which every window becomes a tab in one group.' },
    { prop: 'zIndex', type: 'number', description: 'Lowest z-index used. Each group of windows takes two.' },
    { prop: 'onFrames', type: '(frames: WindowFrame[]) => void', description: 'Where each window draws its content.' },
    { prop: 'onInset', type: '(inset) => void', description: 'Space that docked windows take from the stage.' },
    { prop: 'class', type: 'string', description: 'Additional class on the layer.' },
  ]
  const viewApi: ApiRow[] = [
    { prop: 'value', type: 'ViewMenuLayout', description: 'Current layout.' },
    { prop: 'onChange', type: '(layout: ViewMenuLayout) => void', description: 'Layout intent.' },
    { prop: 'layouts', type: 'ViewMenuLayout[]', description: 'Layouts to offer. Defaults to Float, Dock, Focus and Tile.' },
    { prop: 'windows', type: 'ViewMenuWindow[]', description: 'Windows to show or hide.' },
    { prop: 'onWindowChange', type: '(id: string, open: boolean) => void', description: 'Show or hide intent.' },
    { prop: 'label', type: 'string', description: 'Accessible name of the button and menu.' },
    { prop: 'class', type: 'string', description: 'Additional class on the menu panel.' },
  ]
  const usage = `import { WindowLayer, ViewMenu, emptyWindowLayout, openWindow } from '@nebula/tint/window'
let layout = $state.raw(openWindow(emptyWindowLayout(), 'notes'))

<div style="position: relative; height: 24rem">
  <WindowLayer items={[{ id: 'notes', title: 'Notes' }]} {layout}
    onLayoutChange={(next) => layout = next}>
    {#snippet content(id)}<textarea aria-label={id}></textarea>{/snippet}
  </WindowLayer>
</div>`
</script>

<DocPage title="Window" description="Square, flat glass windows over a live canvas. Drag a title bar to an edge to dock it, onto another title bar to stack them as tabs, or next to a window to attach the two. The parent needs a position and a size." importPath="@nebula/tint/window" {usage} {api} accessibility="Every drop destination is also in the window's Move menu. On that button, arrow keys move a floating window and Shift with arrow keys resizes any window. Tabs use Left, Right, Home, End and Delete. Escape cancels a drag. Hold Alt while dragging to skip snapping and pull an attached window away.">
  <div class="toolbar"><ViewMenu layouts={['float', 'dock']} value={mode} onChange={arrange} windows={items.map(({ id, title }) => ({ id, label: title, open: windowGroup(layout, id) !== undefined }))}
    onWindowChange={(id, open) => { layout = open ? openWindow(layout, id) : closeWindow(layout, id) }} /></div>
  <div class="demo">
    <div class="shelf" bind:this={shelf}>Drop here</div>
    <div class="stage">
      <WindowLayer {items} {layout} onLayoutChange={(next) => { layout = next }} areas={[{ id: 'shelf', label: 'Shelf', element: shelf }]}>
        {#snippet content(id)}<textarea aria-label={id} placeholder="Text here survives every move"></textarea>{/snippet}
      </WindowLayer>
    </div>
  </div>
</DocPage>
<section class="view-api" aria-labelledby="view-menu-api">
  <h2 id="view-menu-api">ViewMenu</h2>
  <p>One button for the layout and the list of windows. Use it wherever a view has more than one layout.</p>
  <dl>{#each viewApi as row (row.prop)}<div><dt><code>{row.prop}</code> <code>{row.type}</code></dt><dd>{row.description}</dd></div>{/each}</dl>
</section>

<style>
  .toolbar { display: flex; justify-content: flex-end; }
  .demo { display: grid; grid-template-columns: 11rem minmax(0, 1fr); height: 26rem; }
  .shelf { border: 1px dashed var(--tint-border); padding: var(--tint-space-3); color: var(--tint-muted); }
  .stage { position: relative; background: linear-gradient(135deg, var(--tint-accent-soft), var(--tint-panel)); }
  textarea { box-sizing: border-box; width: 100%; height: 100%; resize: none; border: 0; padding: var(--tint-space-3); background: transparent; color: inherit; font: inherit; }
  .view-api { padding: var(--tint-space-6); }
  dd { margin: 0 0 var(--tint-space-3); color: var(--tint-muted); }
</style>
