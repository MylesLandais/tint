<script lang="ts">
  import Activity from '@lucide/svelte/icons/activity'
  import BookOpen from '@lucide/svelte/icons/book-open'
  import Box from '@lucide/svelte/icons/box'
  import FileCode from '@lucide/svelte/icons/file-code'
  import Film from '@lucide/svelte/icons/film'
  import FolderTree from '@lucide/svelte/icons/folder-tree'
  import GitCompare from '@lucide/svelte/icons/git-compare'
  import Layers from '@lucide/svelte/icons/layers'
  import ListMusic from '@lucide/svelte/icons/list-music'
  import MessageSquare from '@lucide/svelte/icons/message-square'
  import Network from '@lucide/svelte/icons/network'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import Sparkles from '@lucide/svelte/icons/sparkles'
  import Terminal from '@lucide/svelte/icons/terminal'
  import Users from '@lucide/svelte/icons/users'
  import { WindowLayer, type WindowItem, type WindowLayout, type WindowRect } from '../../svelte/components/window'

  type PatternId = 'ide' | 'media' | 'gameplay' | 'knowledge' | 'world3d' | 'diffusion'

  type PatternSpec = {
    id: PatternId
    label: string
    summary: string
    primaryTitle: string
    primaryDetail: string
    items: readonly WindowItem[]
    layout: () => WindowLayout
  }

  const rect = { x: 24, y: 24, width: 380, height: 280 }

  const PATTERNS: readonly PatternSpec[] = [
    {
      id: 'ide',
      label: 'Agentic IDE',
      summary: 'Horizontal icon tabs on the left (Explorer, Symbols, Activity), wide CodeMirror editor + Console in the center, and Conversation/Changes/Inspector on the right.',
      primaryTitle: 'Editor primary focus',
      primaryDetail: 'Source buffer & review diff',
      items: [
        { id: 'explorer', title: 'Explorer', icon: FolderTree },
        { id: 'symbols', title: 'Symbols', icon: Layers },
        { id: 'activity', title: 'Activity', icon: Activity },
        { id: 'editor', title: 'main.lua', icon: FileCode },
        { id: 'console', title: 'Console', icon: Terminal },
        { id: 'chat', title: 'Conversation', icon: MessageSquare },
        { id: 'changes', title: 'Changes', icon: GitCompare },
        { id: 'inspector', title: 'Inspector', icon: SlidersHorizontal },
      ],
      layout: () => ({
        version: 1,
        sizes: { left: 260, right: 340, bottom: 180 },
        groups: [
          { id: 'left', tabs: ['explorer', 'symbols', 'activity'], active: 'explorer', place: 'split', rect, tabPresentation: 'icon' },
          { id: 'editor', tabs: ['editor'], active: 'editor', place: 'split', rect, tabPresentation: 'both' },
          { id: 'console', tabs: ['console'], active: 'console', place: 'split', rect, tabPresentation: 'both' },
          { id: 'right', tabs: ['chat', 'changes', 'inspector'], active: 'chat', place: 'split', rect, tabPresentation: 'both' },
        ],
        tree: {
          kind: 'split', id: 'ide-root', direction: 'horizontal', weights: [0.75, 2.0, 1.1],
          children: [
            { kind: 'group', id: 'left' },
            { kind: 'split', id: 'ide-center', direction: 'vertical', weights: [2.0, 0.9], children: [{ kind: 'group', id: 'editor' }, { kind: 'group', id: 'console' }] },
            { kind: 'group', id: 'right' },
          ],
        },
      }),
    },
    {
      id: 'media',
      label: 'Watch Together',
      summary: 'Shared playback primary stage with queue below and synchronized conversation + participants beside it.',
      primaryTitle: 'Synchronized Video Stage',
      primaryDetail: '16:9 host-owned player positioned via onPrimary',
      items: [
        { id: 'queue', title: 'Queue', icon: ListMusic },
        { id: 'clips', title: 'Chapters', icon: Film },
        { id: 'chat', title: 'Conversation', icon: MessageSquare },
        { id: 'people', title: 'Participants', icon: Users },
      ],
      layout: () => ({
        version: 1,
        sizes: { left: 260, right: 320, bottom: 180 },
        groups: [
          { id: 'queue', tabs: ['queue', 'clips'], active: 'queue', place: 'split', rect, tabPresentation: 'both' },
          { id: 'social', tabs: ['chat', 'people'], active: 'chat', place: 'split', rect, tabPresentation: 'both' },
        ],
        tree: {
          kind: 'split', id: 'media-root', direction: 'horizontal', weights: [2.2, 1.0],
          children: [
            { kind: 'split', id: 'media-left', direction: 'vertical', weights: [2.2, 0.9], children: [{ kind: 'primary' }, { kind: 'group', id: 'queue' }] },
            { kind: 'group', id: 'social' },
          ],
        },
      }),
    },
    {
      id: 'gameplay',
      label: 'Multi-Trainer Gameplay',
      summary: '3-column layout preventing excessive letterboxing: compact Scripts/State icon strip, wide 16:9 game stage over Editor+Console, and Conversation/Progress on the right.',
      primaryTitle: 'Live Game Canvas (16:9)',
      primaryDetail: 'Host iframe positioned via onPrimary without reload',
      items: [
        { id: 'scripts', title: 'Scripts', icon: FolderTree },
        { id: 'state', title: 'State', icon: Activity },
        { id: 'editor', title: 'auto_quest.lua', icon: FileCode },
        { id: 'console', title: 'Console', icon: Terminal },
        { id: 'chat', title: 'Conversation', icon: MessageSquare },
        { id: 'live', title: 'Live trainers', icon: Users },
      ],
      layout: () => ({
        version: 1,
        sizes: { left: 240, right: 320, bottom: 200 },
        groups: [
          { id: 'left', tabs: ['scripts', 'state'], active: 'scripts', place: 'split', rect, tabPresentation: 'icon' },
          { id: 'work', tabs: ['editor', 'console'], active: 'editor', place: 'split', rect, tabPresentation: 'both' },
          { id: 'right', tabs: ['chat', 'live'], active: 'chat', place: 'split', rect, tabPresentation: 'both' },
        ],
        tree: {
          kind: 'split', id: 'game-root', direction: 'horizontal', weights: [0.7, 2.2, 1.0],
          children: [
            { kind: 'group', id: 'left' },
            { kind: 'split', id: 'game-center', direction: 'vertical', weights: [1.65, 1.0], children: [{ kind: 'primary' }, { kind: 'group', id: 'work' }] },
            { kind: 'group', id: 'right' },
          ],
        },
      }),
    },
    {
      id: 'knowledge',
      label: 'Knowledge Workspace',
      summary: 'Document outline beside rich note editor, with interactive knowledge graph and agent research stacked on the right.',
      primaryTitle: 'Primary Canvas',
      primaryDetail: 'Optional embedded graph or reader surface',
      items: [
        { id: 'outline', title: 'Documents', icon: BookOpen },
        { id: 'refs', title: 'References', icon: Layers },
        { id: 'doc', title: 'Architecture.md', icon: FileCode },
        { id: 'graph', title: 'Knowledge Graph', icon: Network },
        { id: 'research', title: 'Agent Research', icon: MessageSquare },
      ],
      layout: () => ({
        version: 1,
        sizes: { left: 260, right: 340, bottom: 180 },
        groups: [
          { id: 'nav', tabs: ['outline', 'refs'], active: 'outline', place: 'split', rect, tabPresentation: 'icon' },
          { id: 'doc', tabs: ['doc'], active: 'doc', place: 'split', rect, tabPresentation: 'both' },
          { id: 'graph', tabs: ['graph'], active: 'graph', place: 'split', rect, tabPresentation: 'both' },
          { id: 'research', tabs: ['research'], active: 'research', place: 'split', rect, tabPresentation: 'both' },
        ],
        tree: {
          kind: 'split', id: 'kb-root', direction: 'horizontal', weights: [0.75, 1.7, 1.2],
          children: [
            { kind: 'group', id: 'nav' },
            { kind: 'group', id: 'doc' },
            { kind: 'split', id: 'kb-right', direction: 'vertical', weights: [1.1, 1.2], children: [{ kind: 'group', id: 'graph' }, { kind: 'group', id: 'research' }] },
          ],
        },
      }),
    },
    {
      id: 'world3d',
      label: '3D / World Editor',
      summary: 'Blender-inspired layout: primary WebGPU/Three viewport surrounded by Scene Tree, Properties inspector, and Animation Timeline.',
      primaryTitle: '3D Viewport (Primary)',
      primaryDetail: 'VRM / scene renderer bound to onPrimary rect',
      items: [
        { id: 'scene', title: 'Scene Tree', icon: FolderTree },
        { id: 'assets', title: 'Assets', icon: Box },
        { id: 'timeline', title: 'Timeline', icon: Film },
        { id: 'props', title: 'Properties', icon: SlidersHorizontal },
        { id: 'materials', title: 'Materials', icon: Sparkles },
      ],
      layout: () => ({
        version: 1,
        sizes: { left: 260, right: 300, bottom: 160 },
        groups: [
          { id: 'left', tabs: ['scene', 'assets'], active: 'scene', place: 'split', rect, tabPresentation: 'icon' },
          { id: 'bottom', tabs: ['timeline'], active: 'timeline', place: 'split', rect, tabPresentation: 'both' },
          { id: 'right', tabs: ['props', 'materials'], active: 'props', place: 'split', rect, tabPresentation: 'icon' },
        ],
        tree: {
          kind: 'split', id: 'w3d-root', direction: 'horizontal', weights: [0.75, 2.2, 0.9],
          children: [
            { kind: 'group', id: 'left' },
            { kind: 'split', id: 'w3d-center', direction: 'vertical', weights: [2.3, 0.85], children: [{ kind: 'primary' }, { kind: 'group', id: 'bottom' }] },
            { kind: 'group', id: 'right' },
          ],
        },
      }),
    },
    {
      id: 'diffusion',
      label: 'Diffusion Workflow',
      summary: 'Workflow node graph canvas over execution logs, paired with parameter controls and live generation preview.',
      primaryTitle: 'Workflow Node Graph (Primary)',
      primaryDetail: 'Interactive DAG canvas positioned via onPrimary',
      items: [
        { id: 'params', title: 'Parameters', icon: SlidersHorizontal },
        { id: 'preview', title: 'Preview', icon: Sparkles },
        { id: 'logs', title: 'Run Logs', icon: Terminal },
        { id: 'compare', title: 'Comparison', icon: GitCompare },
      ],
      layout: () => ({
        version: 1,
        sizes: { left: 280, right: 340, bottom: 160 },
        groups: [
          { id: 'params', tabs: ['params'], active: 'params', place: 'split', rect, tabPresentation: 'both' },
          { id: 'logs', tabs: ['logs'], active: 'logs', place: 'split', rect, tabPresentation: 'both' },
          { id: 'out', tabs: ['preview', 'compare'], active: 'preview', place: 'split', rect, tabPresentation: 'both' },
        ],
        tree: {
          kind: 'split', id: 'diff-root', direction: 'horizontal', weights: [0.85, 1.8, 1.15],
          children: [
            { kind: 'group', id: 'params' },
            { kind: 'split', id: 'diff-center', direction: 'vertical', weights: [2.2, 0.85], children: [{ kind: 'primary' }, { kind: 'group', id: 'logs' }] },
            { kind: 'group', id: 'out' },
          ],
        },
      }),
    },
  ]

  let activeId = $state<PatternId>('ide')
  const activePattern = $derived(PATTERNS.find((p) => p.id === activeId) ?? PATTERNS[0]!)
  let layout = $state.raw<WindowLayout>(PATTERNS[0]!.layout())
  let primaryRect = $state.raw<WindowRect | null>(null)
  let stageEl = $state<HTMLElement | null>(null)

  function selectPattern(id: PatternId) {
    activeId = id
    const found = PATTERNS.find((p) => p.id === id)
    if (found) layout = found.layout()
  }

  const primaryStyle = $derived.by(() => {
    if (!layout.tree || !primaryRect || !stageEl) return 'inset: 0'
    const box = stageEl.getBoundingClientRect()
    return `left:${Math.max(0, primaryRect.x - box.x)}px;top:${Math.max(0, primaryRect.y - box.y)}px;width:${primaryRect.width}px;height:${primaryRect.height}px`
  })
</script>

<div class="patterns" data-composition-patterns>
  <div class="pattern-bar" role="tablist" aria-label="Canonical application patterns">
    {#each PATTERNS as pattern (pattern.id)}
      <button type="button" role="tab" aria-selected={activeId === pattern.id}
        class="tint-button" data-size="sm" data-variant={activeId === pattern.id ? 'primary' : 'ghost'}
        onclick={() => selectPattern(pattern.id)}>{pattern.label}</button>
    {/each}
  </div>

  <p class="summary">{activePattern.summary}</p>

  <div class="stage" bind:this={stageEl} data-pattern-stage={activeId}>
    <div class="primary" style={primaryStyle}>
      <div class="primary-badge">
        <strong>{activePattern.primaryTitle}</strong>
        <span>{activePattern.primaryDetail}</span>
      </div>
    </div>

    {#key activeId}
      <WindowLayer items={activePattern.items} {layout} onLayoutChange={(next) => { layout = next }}
        compactBelow={560} onPrimary={(next) => { primaryRect = next }}>
        {#snippet content(id)}
          {@const item = activePattern.items.find((entry) => entry.id === id)}
          <div class="pane">
            <strong>{item?.title ?? id}</strong>
            <p>View id <code>{id}</code> hosted inside Tint's unified <code>WindowLayer</code>. Drag tabs to reorder, transfer, split edges, or join groups.</p>
          </div>
        {/snippet}
      </WindowLayer>
    {/key}
  </div>

  <details class="json-box">
    <summary>Serialized {activePattern.label} layout JSON</summary>
    <pre>{JSON.stringify(layout, null, 2)}</pre>
  </details>
</div>

<style>
  .patterns { display: flex; flex-direction: column; gap: var(--tint-space-3); }
  .pattern-bar { display: flex; flex-wrap: wrap; gap: var(--tint-space-1); }
  .summary { margin: 0; color: var(--tint-muted); font-size: var(--tint-font-size-sm); }
  .stage { position: relative; height: 28rem; border: 1px solid var(--tint-border); background: var(--tint-bg); overflow: hidden; }
  .primary { position: absolute; display: grid; place-items: center; padding: var(--tint-space-3); box-sizing: border-box; background: linear-gradient(145deg, var(--tint-panel), var(--tint-bg)); }
  .primary-badge { display: flex; flex-direction: column; gap: var(--tint-space-1); text-align: center; font-size: var(--tint-font-size-xs); color: var(--tint-muted); }
  .primary-badge strong { color: var(--tint-ink); font-size: var(--tint-font-size-sm); }
  .pane { padding: var(--tint-space-3); display: flex; flex-direction: column; gap: var(--tint-space-2); font-size: var(--tint-font-size-xs); color: var(--tint-muted); }
  .pane strong { color: var(--tint-ink); font-size: var(--tint-font-size-sm); }
  .pane p { margin: 0; line-height: 1.5; }
  .json-box { border: 1px solid var(--tint-border); background: var(--tint-panel); padding: var(--tint-space-2) var(--tint-space-3); }
  .json-box summary { cursor: pointer; font-size: var(--tint-font-size-xs); font-weight: 600; color: var(--tint-muted); }
  .json-box pre { margin: var(--tint-space-2) 0 0; max-height: 14rem; overflow: auto; font-size: var(--tint-font-size-xs); font-family: ui-monospace, monospace; }
</style>
