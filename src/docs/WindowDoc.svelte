<script lang="ts">
  import FileCode from '@lucide/svelte/icons/file-code'
  import FolderTree from '@lucide/svelte/icons/folder-tree'
  import Terminal from '@lucide/svelte/icons/terminal'
  import { PRIMARY_LEAF, ViewMenu, WindowLayer, arrangeWindows, closeWindow, emptyWindowLayout, openWindow, windowGroup, type ViewMenuLayout, type WindowLayout } from '../svelte/components/window'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'
  import PanelGroupPlayground from './window/PanelGroupPlayground.svelte'
  import WindowCompositionDemo from './window/WindowCompositionDemo.svelte'

  const items = [
    { id: 'notes', title: 'Notes', icon: FileCode },
    { id: 'state', title: 'State', icon: FolderTree },
    { id: 'log', title: 'Log', icon: Terminal },
  ]
  let layout = $state.raw<WindowLayout>(openWindow(openWindow(openWindow(emptyWindowLayout({ bottom: 110 }), 'notes', { rect: { x: 24, y: 24, width: 280, height: 180 } }), 'state', { rect: { x: 340, y: 60, width: 280, height: 180 } }), 'log', { place: 'bottom' }))
  let mode = $state<ViewMenuLayout>('float')
  let shelf = $state<HTMLElement | null>(null)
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
  const panelGroupApi: ApiRow[] = [
    { prop: 'tabs', type: 'PanelGroupTab[]', description: 'Tabs hosted in the group with id, title, optional icon, badge, and closable flag.' },
    { prop: 'active', type: 'string', description: 'Controlled active tab id.' },
    { prop: 'onSelect', type: '(id: string) => void', description: 'Called when a tab is clicked or selected from the keyboard.' },
    { prop: 'onClose', type: '(id: string) => void', description: 'Called when a closable tab is closed via its button or Delete key.' },
    { prop: 'placement', type: 'WindowTabPlacement', description: 'Tab strip edge: top (default), bottom, left, or right.' },
    { prop: 'presentation', type: 'WindowTabPresentation', description: 'Tab density when icons are present: icon, label, or both (default).' },
    { prop: 'label', type: 'string', description: 'Accessible name for the tablist.' },
    { prop: 'toolbar', type: 'Snippet', description: 'Optional contextual controls rendered at the trailing end of the tab strip.' },
    { prop: 'content', type: 'Snippet<[string]>', description: 'Renders each tab pane once in a flat keyed list so inactive views keep DOM state.' },
    { prop: 'class', type: 'string', description: 'Additional class on the container.' },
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

<DocPage
  title="Window"
  description="Unified workspace composition and window layer supporting Float, Dock, and recursive Split layouts with stable view hosting. Drag any tab to reorder inside a tab bar, transfer directly into another group at a precise insertion indicator, drop onto an edge to split, or drop onto a split panel center to join. The parent needs a position and a size."
  importPath="@nebula/tint/window"
  {usage}
  {api}
  anatomy="WindowLayer pairs a pure core/window split-tree and floating-geometry engine with a flat keyed view host. Every open view renders once; frame chrome, divider handles, insertion indicators, and docking previews sit in sibling fixed layers without creating a stacking context."
  styling="Split panels and host areas use opaque --tint-surface, --tint-panel, and --tint-border tokens. Floating and side overlays use flat glass --tint-chrome tokens. Insertion lines and previews use restrained --tint-accent indicators."
  accessibility="Every pointer docking action has a keyboard and Move-menu equivalent. On the Move button, arrow keys move a floating window and Shift with arrow keys resizes any window. Tabs use Left, Right, Home, End, Alt+Arrows to reorder, and Delete to close. Escape cancels any active drag. Hold Alt while dragging a floating window to skip snapping or pull an attached window away."
  lifecycle="Views are keyed in deterministic item order and hidden with visibility: hidden + inert rather than unmounted. CodeMirror editors, live iframes, HTML5 video elements, and canvases retain their exact DOM nodes and runtime state across Float, Dock, Split, collapse, maximize, and named-layout restores."
  qualification="Qualified across V0 pairwise prop contracts, V1 pointer/keyboard interaction sequences, V2 visual regression snapshots, V3 fast-check property tests (5,000+ generated operation sequences), V5 axe-core WCAG 2.2 AA & stress benchmarks, and V7 generated manifests."
  ontology="Component contracts and M5 operations are exported via WINDOW_CAPABILITIES and indexed in generated components.json, capabilities.json, and llms.txt without introducing a parallel ontology registry."
  migration={"Split trees use the domain-neutral primary leaf (PRIMARY_LEAF / onPrimary). Legacy serialized trees using { kind: 'stage' } and callers passing onStage remain read- and runtime-compatible."}
>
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
<section id="panel-group-playground" class="view-api" aria-labelledby="panel-group-demo">
  <h2 id="panel-group-demo">PanelGroup interactive playground</h2>
  <p>Standalone tabbed panel container driven by shared qualification fixtures. Inspect placement, presentation, overflow (up to 50 tabs), width, and theme — and copy the generated Svelte snippet. Also see <a href="#/components/patterns">Composition Patterns</a> for six complete application layouts.</p>
  <PanelGroupPlayground />
  <h3 class="sub-api">PanelGroup API</h3>
  <dl>{#each panelGroupApi as row (row.prop)}<div><dt><code>{row.prop}</code> <code>{row.type}</code></dt><dd>{row.description}</dd></div>{/each}</dl>
</section>
<section id="view-menu-api-section" class="view-api" aria-labelledby="view-menu-api">
  <h2 id="view-menu-api">ViewMenu</h2>
  <p>One button for the layout and the list of windows. Use it wherever a view has more than one layout.</p>
  <dl>{#each viewApi as row (row.prop)}<div><dt><code>{row.prop}</code> <code>{row.type}</code></dt><dd>{row.description}</dd></div>{/each}</dl>
</section>
<section class="view-api" aria-labelledby="adoption-guide">
  <h2 id="adoption-guide">Adopting WindowLayer in a Svelte application</h2>
  <p><code>WindowCompositionDemo.svelte</code> above is the canonical Tint reference implementation. Follow these rules when adopting it in Gateway, media workspaces, Booru, Diffusion, avatar tooling, or knowledge apps:</p>
  <ol>
    <li><strong>Supply views in deterministic order:</strong> Pass a stable <code>items: WindowItem[]</code> array (never ordered by z-index) so raising or rearranging a panel never reorders DOM nodes.</li>
    <li><strong>Keep stateful views inside <code>WindowLayer</code>:</strong> Render editors, iframes, canvases, and media players inside the <code>content</code> snippet. Hidden and collapsed panes stay mounted with <code>visibility: hidden</code> and <code>inert</code>.</li>
    <li><strong>Reserve the host primary surface with <code>PRIMARY_LEAF</code> &amp; <code>onPrimary</code>:</strong> Position a live canvas, 3D viewport, or embedded stage into the rectangle reported by <code>onPrimary</code> rather than nesting it inside a tab.</li>
    <li><strong>Persist layouts with pure helpers:</strong> Serialize <code>WindowLayout</code> as JSON and validate on load with <code>readWindowLayout</code>. Store personal presets with <code>saveNamedLayout</code>, <code>loadNamedLayout</code>, <code>deleteNamedLayout</code>, and <code>readNamedLayouts</code>.</li>
    <li><strong>Own playback and visibility policies in the app:</strong> Observe visibility from <code>onFrames</code> (non-null <code>rect</code> means visible) and collapse state from <code>windowGroup(layout, id)?.collapsed</code>; keep playback, queues, and sync state outside Tint.</li>
  </ol>
</section>
<section class="view-api" aria-labelledby="agent-capability">
  <h2 id="agent-capability">Agent capability &amp; operation coverage</h2>
  <p><code>WindowLayer</code> and <code>PanelGroup</code> are controlled presentation surfaces over pure <code>core/window</code> state. Agents and host applications manipulate layouts through pure functions—never by reparenting DOM nodes:</p>
  <ul>
    <li><strong>Direct pointer &amp; keyboard operations:</strong> Intra-group tab reorder (drag to tab-bar insertion line or <code>Alt+Arrow</code>), cross-group tab transfer (drag to target tab-bar insertion line or Move menu), edge split (drag near panel or primary edge), center join (drag into split panel body), collapse/expand, maximize/restore, divider resize, and floating snap/attach.</li>
    <li><strong>Programmatic layout operations:</strong> <code>openWindow</code>, <code>closeWindow</code>, <code>placeWindow</code>, <code>splitWindow</code>, <code>moveTab</code>, <code>reorderTab</code>, <code>pullTab</code>, <code>collapseWindow</code>, <code>maximizeWindow</code>, <code>resizeSplit</code>, <code>setGroupTabs</code>, <code>saveNamedLayout</code>, <code>loadNamedLayout</code>, <code>deleteNamedLayout</code>, <code>readWindowLayout</code>, <code>readNamedLayouts</code>.</li>
    <li><strong>Ontology exposure status:</strong> Component exports (<code>WindowLayer</code>, <code>PanelGroup</code>, <code>ViewMenu</code>) are indexed in <code>components.md</code>; machine-readable operation descriptors and domain <code>workspace_views</code> projection bindings remain future M5 presentation-registry integration work (no parallel ontology or window manager is introduced).</li>
  </ul>
</section>

<style>
  .toolbar { display: flex; justify-content: flex-end; }
  .demo { display: grid; grid-template-columns: 11rem minmax(0, 1fr); height: 26rem; }
  .shelf { border: 1px dashed var(--tint-border); padding: var(--tint-space-3); color: var(--tint-muted); }
  .stage { position: relative; background: linear-gradient(135deg, var(--tint-accent-soft), var(--tint-panel)); }
  textarea { box-sizing: border-box; width: 100%; height: 100%; resize: none; border: 0; padding: var(--tint-space-3); background: transparent; color: inherit; font: inherit; }
  .view-api { padding: var(--tint-space-6); }
  .sub-api { margin: var(--tint-space-5) 0 var(--tint-space-2); font-size: var(--tint-font-size-md); }
  dd { margin: 0 0 var(--tint-space-3); color: var(--tint-muted); }
</style>
