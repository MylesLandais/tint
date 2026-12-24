<script lang="ts">
  import { AnnotationCanvas, CanvasEditor, annotationTools,
    type AnnotationRegion, type AnnotationTool, type VectorGeometry } from '../svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  const source = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="400"><rect width="720" height="400" fill="#d3dbd5"/><path d="M0 300L180 150L360 310L570 80L720 230V400H0Z" fill="#6f8c7a"/><circle cx="155" cy="90" r="34" fill="#f1df9a"/></svg>')}`
  const image = { id: 'landscape', url: source, width: 720, height: 400 }
  let regions = $state<AnnotationRegion[]>([
    { id: 'ridge', label: 'Ridge', geometry: { kind: 'box', x: .55, y: .12, width: .35, height: .7 }, tone: 'proposal' },
  ])
  let selectedId = $state<string | null>(null)
  let tool = $state<AnnotationTool>('select')
  let brushSize = $state(20)
  let nextId = 1

  function create(geometry: VectorGeometry) {
    const id = `region-${nextId++}`
    regions = [...regions, { id, label: `Region ${nextId - 1}`, geometry }]
    selectedId = id
  }
  function change(id: string, geometry: VectorGeometry) {
    regions = regions.map((region) => region.id === id ? { ...region, geometry } : region)
  }

  const api: ApiRow[] = [
    { prop: 'label', type: 'string', description: 'Names the tool palette.' },
    { prop: 'tools', type: 'readonly CanvasEditorTool[]', description: 'Tool id, label, icon, optional one-key shortcut, and whether it has settings. The first tool is the default.' },
    { prop: 'tool / onToolChange', type: 'Id / (tool: Id) => void', description: 'Host-controlled active tool.' },
    { prop: 'children', type: 'Snippet<[Id]>', description: 'The canvas. It receives the active tool and decides what pointer input does.' },
    { prop: 'panel', type: 'Snippet<[Id]>', description: 'Settings for the active tool, shown beside the palette while a tool with options is active.' },
    { prop: 'anchor / disabled', type: 'corner / boolean', description: 'Where the palette sits over the canvas, and whether tools can change.' },
  ]
  const usage = `import { CanvasEditor } from '@nebula/tint/canvas-editor'
import { AnnotationCanvas, annotationTools } from '@nebula/tint/annotation'

<CanvasEditor label="Annotation tools" tools={annotationTools} {tool} onToolChange={(next) => tool = next}>
  {#snippet children(active)}
    <AnnotationCanvas {image} {regions} tool={active} {brushSize} ... />
  {/snippet}
  {#snippet panel()}
    <label>Brush size <input type="range" min="4" max="64" bind:value={brushSize} /></label>
  {/snippet}
</CanvasEditor>`
</script>

<DocPage title="Canvas Editor" description="Editing tools over a canvas. One tool is active at a time; pressing it again, or Escape, returns to the default tool. A tool with settings opens a panel that stays beside the palette while the tool is active. The canvas keeps ownership of pointer input and the host owns the records." importPath="@nebula/tint/canvas-editor" {usage} {api} accessibility="Tools are named toggle buttons in a labelled vertical toolbar, with aria-pressed and aria-keyshortcuts. Shortcuts ignore modified keys and text fields. Escape first cancels the canvas's own gesture, then returns to the default tool. The settings panel is a labelled region, not a dialog, so focus stays on the canvas.">
  <div class="editor-demo">
    <CanvasEditor label="Annotation tools" tools={annotationTools} {tool} onToolChange={(next) => tool = next}>
      {#snippet children(active)}
        <AnnotationCanvas {image} {regions} {selectedId} tool={active} {brushSize}
          onSelect={(id) => selectedId = id} onCreate={create} onGeometryChange={change}
          onDelete={(id) => { regions = regions.filter((region) => region.id !== id); selectedId = null }} />
      {/snippet}
      {#snippet panel()}
        <label class="field">Brush size <span>{brushSize} px</span>
          <input type="range" min="4" max="64" bind:value={brushSize} /></label>
      {/snippet}
    </CanvasEditor>
    <p aria-live="polite">Tool: {tool} · Regions: {regions.length} · Selected: {selectedId ?? 'none'}</p>
  </div>
</DocPage>

<style>
  .editor-demo { display: grid; gap: .75rem; }
  .field { display: grid; grid-template-columns: 1fr auto; gap: .35rem; font-size: var(--tint-font-size-sm); }
  .field input { grid-column: 1 / -1; }
  .field span { color: var(--tint-muted); font-variant-numeric: tabular-nums; }
  p { margin: 0; color: var(--tint-muted); font-size: .84rem; }
</style>
