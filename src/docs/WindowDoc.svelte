<script lang="ts">
  import FileCode from '@lucide/svelte/icons/file-code'
  import FolderTree from '@lucide/svelte/icons/folder-tree'
  import Terminal from '@lucide/svelte/icons/terminal'
  import { PRIMARY_LEAF, PanelGroup, ViewMenu, WindowLayer, arrangeWindows, closeWindow, emptyWindowLayout, openWindow, windowGroup, type ViewMenuLayout, type WindowLayout, type WindowTabPlacement, type WindowTabPresentation } from '../svelte/components/window'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'
  import WindowCompositionDemo from './window/WindowCompositionDemo.svelte'

  const items = [
    { id: 'notes', title: 'Notes', icon: FileCode },
    { id: 'state', title: 'State', icon: FolderTree },
    { id: 'log', title: 'Log', icon: Terminal },
  ]
  let layout = $state.raw<WindowLayout>(openWindow(openWindow(openWindow(emptyWindowLayout({ bottom: 110 }), 'notes', { rect: { x: 24, y: 24, width: 280, height: 180 } }), 'state', { rect: { x: 340, y: 60, width: 280, height: 180 } }), 'log', { place: 'bottom' }))
  let mode = $state<ViewMenuLayout>('float')
  let shelf = $state<HTMLElement | null>(null)
  let panelTab = $state('notes')
  let panelPlacement = $state<WindowTabPlacement>('top')
  let panelPresentation = $state<WindowTabPresentation>('both')
  function arrange(next: ViewMenuLayout) {
    mode = next
    if (next === 'float' || next === 'dock') layout = arrangeWindows(layout, next)
    else if (next === 'split') {
      let split = openWindow(emptyWindowLayout(), 'state', { split: { target: PRIMARY_LEAF, edge: 'left' }, tabPresentation: 'icon' })
      split = openWindow(split, 'notes', { split: { target: PRIMARY_LEAF, edge: 'right' } })
      split = openWindow(split, 'log', { split: { target: PRIMARY_LEAF, edge: 'bottom' } })
      layout = split
    }
  }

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
    { prop: 'onInset', type: '(inset) => void', description: 'Space that legacy side docks take from the stage.' },
    { prop: 'onPrimary', type: '(rect: WindowRect) => void', description: 'Resolved rectangle of the host primary surface (`primary` leaf in a split tree, or inset stage).' },
    { prop: 'onStage', type: '(rect: WindowRect) => void', description: 'Compatibility alias for `onPrimary`.' },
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
  <div class="toolbar"><ViewMenu layouts={['float', 'dock', 'split']} value={mode} onChange={arrange} windows={items.map(({ id, title }) => ({ id, label: title, open: windowGroup(layout, id) !== undefined }))}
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
<WindowCompositionDemo />
<section class="view-api" aria-labelledby="panel-group-demo">
  <h2 id="panel-group-demo">PanelGroup</h2>
  <p>Standalone tabbed panel container with horizontal icon/label tabs by default and configurable placement.</p>
  <div class="panel-controls">
    {#each ['top', 'bottom', 'left', 'right'] as place (place)}
      <button type="button" class="tint-button" data-size="sm" data-variant={panelPlacement === place ? 'primary' : 'ghost'} onclick={() => { panelPlacement = place as WindowTabPlacement }}>{place}</button>
    {/each}
    {#each ['icon', 'label', 'both'] as style (style)}
      <button type="button" class="tint-button" data-size="sm" data-variant={panelPresentation === style ? 'primary' : 'ghost'} onclick={() => { panelPresentation = style as WindowTabPresentation }}>{style}</button>
    {/each}
  </div>
  <div class="panel-box">
    <PanelGroup tabs={items} active={panelTab} placement={panelPlacement} presentation={panelPresentation} label="Panel group demo" onSelect={(id) => { panelTab = id }}>
      {#snippet content(id)}<textarea aria-label={`Panel ${id}`} placeholder="Content survives tab switches"></textarea>{/snippet}
    </PanelGroup>
  </div>
</section>
<section class="view-api" aria-labelledby="view-menu-api">
  <h2 id="view-menu-api">ViewMenu</h2>
  <p>One button for the layout and the list of windows. Use it wherever a view has more than one layout.</p>
  <dl>{#each viewApi as row (row.prop)}<div><dt><code>{row.prop}</code> <code>{row.type}</code></dt><dd>{row.description}</dd></div>{/each}</dl>
</section>
<section class="view-api" aria-labelledby="agent-capability">
  <h2 id="agent-capability">Agent capability &amp; operation coverage</h2>
  <p><code>WindowLayer</code> and <code>PanelGroup</code> are controlled presentation surfaces over pure <code>core/window</code> state. Agents and host applications manipulate layouts through pure functions—never by reparenting DOM nodes:</p>
  <ul>
    <li><strong>Supported operations:</strong> <code>openWindow</code>, <code>closeWindow</code>, <code>placeWindow</code> (float, side dock, area, stack, split), <code>splitWindow</code>, <code>moveTab</code> (cross-group tab move + index insertion), <code>reorderTab</code> (intra-group reorder + Alt+Arrow), <code>pullTab</code>, <code>collapseWindow</code> (float, dock, and split panels), <code>maximizeWindow</code>, <code>resizeSplit</code>, <code>setGroupTabs</code> (placement &amp; icon/label/both presentation), <code>saveNamedLayout</code>, <code>loadNamedLayout</code>, <code>deleteNamedLayout</code>, <code>readWindowLayout</code>, <code>readNamedLayouts</code>.</li>
    <li><strong>Remaining / host-owned concerns:</strong> Dragging an individual tab directly onto a specific index in another tab bar (cross-group tab move currently works via drag-to-titlebar, Move menu, and <code>moveTab</code>), multi-window OS popouts, and application-specific playback/sync policies (owned by the consumer via <code>onFrames</code>).</li>
  </ul>
</section>

<style>
  .toolbar { display: flex; justify-content: flex-end; }
  .demo { display: grid; grid-template-columns: 11rem minmax(0, 1fr); height: 26rem; }
  .shelf { border: 1px dashed var(--tint-border); padding: var(--tint-space-3); color: var(--tint-muted); }
  .stage { position: relative; background: linear-gradient(135deg, var(--tint-accent-soft), var(--tint-panel)); }
  textarea { box-sizing: border-box; width: 100%; height: 100%; resize: none; border: 0; padding: var(--tint-space-3); background: transparent; color: inherit; font: inherit; }
  .view-api { padding: var(--tint-space-6); }
  .panel-controls { display: flex; flex-wrap: wrap; gap: var(--tint-space-1); margin-bottom: var(--tint-space-2); }
  .panel-box { height: 14rem; }
  dd { margin: 0 0 var(--tint-space-3); color: var(--tint-muted); }
</style>
