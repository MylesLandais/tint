<script lang="ts">
  import { attachmentPresets, crewOwners } from '../demos/gta6-map/composer'
  import { onMount } from 'svelte'
  import { ExternalLink } from '@lucide/svelte'
  import {
    Canvas,
    Icon,
    createMockPresentationClient,
    type CanvasSelection,
    type EntityDetail,
    type PresentationCommand,
    type ViewSnapshot,
  } from '../svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  type DemoMode = 'dotgrid.canvas' | 'gta6.graph' | 'campaign.tavern.upper'

  const client = createMockPresentationClient({ principal: 'crew.editor' })

  let mode = $state<DemoMode>('dotgrid.canvas')
  let snapshot = $state<ViewSnapshot | null>(null)
  let selection = $state<CanvasSelection>({ items: [] })
  let selectedEntity = $state<EntityDetail | null>(null)

  async function refresh() {
    snapshot = await client.queryView({ viewId: mode })
    if (selection.primary) {
      selectedEntity = await client.getEntity(selection.primary.entityId)
    }
  }

  onMount(() => {
    void refresh()
    return client.subscribe(() => {
      void refresh()
    })
  })

  async function selectMode(next: DemoMode) {
    mode = next
    client.setPrincipal?.(next === 'campaign.tavern.upper' ? 'campaign.gm' : 'crew.editor')
    selection = { items: [] }
    selectedEntity = null
    await refresh()
  }

  async function handleSelectionChange(next: CanvasSelection) {
    selection = next
    selectedEntity = next.primary ? await client.getEntity(next.primary.entityId) : null
  }

  async function handleCommand(command: PresentationCommand) {
    const receipt = await client.dispatchCommand(command)
    await refresh()
    return receipt
  }

  const usage = `<script lang="ts">
  import { onMount } from 'svelte'
  import { Canvas, createMockPresentationClient, type CanvasSelection,
    type EntityDetail, type ViewSnapshot } from '@nebula/tint/canvas'

  const client = createMockPresentationClient({ principal: 'crew.editor' })
  let snapshot = $state<ViewSnapshot | null>(null)
  let selection = $state<CanvasSelection>({ items: [] })
  let selectedEntity = $state<EntityDetail | null>(null)
  onMount(() => { void refresh() })
  async function refresh() {
    snapshot = await client.queryView({ viewId: 'dotgrid.canvas' })
  }
${'<'}/script>

{#if snapshot}
<Canvas
  {snapshot}
  {selection}
  {selectedEntity}
  height={480}
  onSelectionChange={async (next) => {
    selection = next
    selectedEntity = next.primary ? await client.getEntity(next.primary.entityId) : null
  }}
  onCommand={async (cmd) => {
    const receipt = await client.dispatchCommand(cmd)
    snapshot = await client.queryView({ viewId: 'dotgrid.canvas' })
    return receipt
  }}
/>
{/if}`

  const toolbarUsage = `<script lang="ts">
  import { CanvasEditor } from '@nebula/tint/canvas-editor'
  import { canvasTools } from '@nebula/tint/canvas'
  let tool = $state('select')
${'<'}/script>

<!-- Canvas does this itself. Use it directly when composing your own surface. -->
<CanvasEditor label="Canvas tools" tools={canvasTools(snapshot.view.kind, snapshot.capabilities)}
  {tool} onToolChange={(next) => (tool = next)} anchor="bottom-center" orientation="horizontal">
  {#snippet children(active)}<MapRenderer tool={active} ... />{/snippet}
</CanvasEditor>`

  const api: ApiRow[] = [
    { prop: 'FloatingToolbar', type: 'label / orientation / anchor / children', description: 'Arrow keys move between enabled buttons along the toolbar. Home and End jump to the first or last button.' },
    { prop: 'ToolbarAction', type: 'label / icon / pressed / expanded / preserveFocus / element / onPress', description: 'Pointer clicks preserve editor focus by default. For an inspector, use preserveFocus={false} and bind:element={trigger}. After closing, await tick() and call trigger?.focus().' },
    { prop: 'placeCanvasOverlay', type: 'anchor, size, viewport, reserved?, preferred?, gap?', description: 'Try four positions in local CSS pixels. Return a rectangle or null when no candidate is clear. See Immersive Workspace.' },
    { prop: 'snapshot', type: 'ViewSnapshot', description: 'Authorized read projection from PresentationClient.queryView() containing view metadata, frames, sources, layers, items, links, and capabilities.' },
    { prop: 'selection', type: 'CanvasSelection', description: 'Controlled selection containing canonical entityId + renderItemId so Map and Graph views stay synchronized.' },
    { prop: 'selectedEntity', type: 'EntityDetail | null', description: 'Canonical entity detail displayed in the floating Inspector when an item is selected.' },
    { prop: 'tool', type: 'CanvasTool', description: "Active interaction mode ('select' | 'pan' | 'post' | 'objective' | 'draw-stroke' | 'draw-arrow')." },
    { prop: 'presence', type: 'readonly PresenceParticipant[]', description: 'Optional ephemeral cursor/selection presence overlays. No network transport is implied.' },
    { prop: 'showToolbar', type: 'boolean', description: 'Attach the tool palette and the layer and camera controls to the canvas edges (default true).' },
    { prop: 'showInspector', type: 'boolean', description: 'Open the floating Inspector card when an item is selected (default true).' },
    { prop: 'attachmentPresets', type: 'readonly AttachmentPreset[]', description: 'Optional host-supplied media choices for the post composer.' },
    { prop: 'progressOwners', type: "readonly ObjectiveProgress['ownerRef'][]", description: 'Optional owner choices for new objectives. The host supplies the default when omitted.' },
    { prop: 'height', type: 'number | string', description: 'Canvas container height in pixels or any CSS length such as "100%" (default 540).' },
    { prop: 'onSelectionChange', type: '(selection: CanvasSelection) => void', description: 'Called when a spatial pin, drawing, graph node, or list item is selected.' },
    { prop: 'onCommand', type: '(command: PresentationCommand) => void | CommandReceipt | Promise<void | CommandReceipt>', description: 'Receives mutation intents. Return the command receipt to keep failed posts editable and show the reason in the composer.' },
  ]

  const accessibility =
    'Every floating dock uses role="toolbar" with keyboard-focusable icon actions and aria-pressed / aria-expanded state. The top-left Items action opens a keyboard-navigable list of every visible item on the canvas, and Escape cancels active tools or dismisses the floating Inspector.'
</script>

<DocPage
  title="Canvas & Maps"
  description="Reusable collaborative spatial host for dot-grid boards, social/knowledge graphs, and tiled maps — with floating toolbars and a selection-driven Inspector attached directly to the canvas."
  importPath="@nebula/tint/canvas"
  {usage}
  {api}
  {accessibility}
>
  <div class="doc-canvas-demo">
    <div class="demo-bar">
      <div class="mode-pills" role="tablist" aria-label="Canvas examples">
        <button type="button" role="tab" aria-selected={mode === 'dotgrid.canvas'} onclick={() => selectMode('dotgrid.canvas')}>
          Dot-Grid Canvas
        </button>
        <button type="button" role="tab" aria-selected={mode === 'gta6.graph'} onclick={() => selectMode('gta6.graph')}>
          Social Graph
        </button>
        <button type="button" role="tab" aria-selected={mode === 'campaign.tavern.upper'} onclick={() => selectMode('campaign.tavern.upper')}>
          Campaign Floor
        </button>
      </div>

      <div class="proto-links">
        <a class="proto-link" href="{import.meta.env.BASE_URL}gta6-map.html" target="_blank" rel="noopener noreferrer">
          <span>GTA VI Map</span>
          <Icon icon={ExternalLink} size="sm" />
        </a>
        <a class="proto-link" href="{import.meta.env.BASE_URL}satisfactory-map.html" target="_blank" rel="noopener noreferrer">
          <span>Satisfactory Map</span>
          <Icon icon={ExternalLink} size="sm" />
        </a>
      </div>
    </div>

    {#if snapshot}
      <Canvas
        {attachmentPresets}
        progressOwners={mode === 'campaign.tavern.upper' ? [{ kind: 'individual', id: 'campaign.gm', label: 'Game master' }] : crewOwners}
        {snapshot}
        {selection}
        {selectedEntity}
        height={480}
        onSelectionChange={handleSelectionChange}
        onCommand={handleCommand}
      />
    {/if}
  </div>

  {#snippet extra()}
    <section class="doc-section" id="floating-toolbar">
      <h2>Tools and view controls</h2>
      <p>
        Editing tools sit in a <code>CanvasEditor</code> palette at the bottom: select, pan, post, objective, draw
        and arrow, with the shortcuts V, H, P, O, D and A. Tools the viewer may not use stay visible but disabled.
        View controls are separate: layers, filters and the item list at the top left, and zoom and fit at the
        bottom right, built from <code>FloatingToolbar</code> and <code>ToolbarAction</code>. They change what is
        shown, never what a click on the canvas does. The Inspector opens as a floating panel only when an item is
        selected.
      </p>
      <p>
        Map and graph views share one camera from <code>@nebula/tint/camera</code>: screen position = world
        position × zoom + offset, with the same wheel zoom, drag-to-pan threshold and fit-to-bounds maths. A map
        whose y-axis points up flips it before projecting, and a resized map keeps the same place centered.
      </p>
      <!-- The example scrolls horizontally on narrow screens. Keyboard users must be able to focus the scroll area. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre class="code-block" role="region" aria-label="Floating toolbar example" tabindex="0"><code>{toolbarUsage}</code></pre>
    </section>

    <section class="doc-section" id="attachments">
      <h2>Attachments</h2>
      <p>Import <code>AttachmentPicker</code> and <code>AttachmentList</code> from
        <code>@nebula/tint/attachments</code>. Pass the picker an attachments array and
        an <code>onChange</code> callback. It reads selected images and videos into data URLs.
        The host owns saving the resulting array and reporting storage errors.</p>
    </section>

    <section class="doc-section" id="architecture">
      <h2>Contract split</h2>
      <p>
        Import the framework-neutral contracts from <code>@nebula/tint/presentation</code>. In a <code>Canvas</code> host, domain identity is owned by the host
        service, read projections are filtered and bounded per principal, mutations flow through idempotent
        <code>PresentationCommand</code> envelopes with optimistic revision tokens, and camera/pan/zoom state stays
        strictly local to the viewport.
      </p>
      <p>
        For the full-screen GTA VI interactive map prototype (333 GTADB <code>day</code> tiles,
        Cartesian Y-up registration, local cache persistence, and image/video attachments), open the standalone
        <a href="{import.meta.env.BASE_URL}gta6-map.html">GTA VI Map Prototype</a>.
      </p>
    </section>
  {/snippet}
</DocPage>

<style>
  .doc-canvas-demo {
    display: grid;
    gap: 0.75rem;
  }

  .demo-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }

  .mode-pills {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    padding: 0.2rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
  }

  .mode-pills button {
    height: 1.85rem;
    padding: 0 0.7rem;
    border: 0;
    border-radius: var(--tint-radius-sm);
    background: transparent;
    color: var(--tint-muted);
    font: inherit;
    font-size: var(--tint-font-size-xs);
    font-weight: 500;
    cursor: pointer;
    transition: background-color var(--tint-motion-fast) var(--tint-ease), color var(--tint-motion-fast) var(--tint-ease);
  }

  .mode-pills button:hover {
    color: var(--tint-ink);
  }

  .mode-pills button[aria-selected='true'] {
    background: var(--tint-panel);
    color: var(--tint-ink);
    box-shadow: 0 1px 3px var(--tint-shadow-color);
  }

  .proto-links {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .proto-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    height: 2.1rem;
    padding: 0 0.75rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
    color: var(--tint-accent);
    text-decoration: none;
    font-size: var(--tint-font-size-xs);
    font-weight: 600;
    transition: border-color var(--tint-motion-fast) var(--tint-ease), background-color var(--tint-motion-fast) var(--tint-ease);
  }

  .proto-link:hover {
    border-color: var(--tint-accent);
    background: var(--tint-accent-soft);
  }

  .doc-section {
    display: grid;
    gap: 0.55rem;
  }

  .doc-section h2 {
    margin: 0;
    font-size: 1.05rem;
  }

  .doc-section p {
    margin: 0;
    color: var(--tint-muted);
    line-height: 1.6;
  }

  .doc-section a {
    color: var(--tint-accent);
    text-underline-offset: 2px;
  }

  .code-block {
    margin: 0.25rem 0 0;
    padding: 0.85rem 1rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
    overflow-x: auto;
    font-size: 0.78rem;
    line-height: 1.5;
  }
</style>
