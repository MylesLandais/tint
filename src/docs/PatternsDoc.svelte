<script lang="ts">
  import DocPage from './svelte/DocPage.svelte'
  import CompositionPatternsDemo from './window/CompositionPatternsDemo.svelte'

  const usage = `import { WindowLayer, PRIMARY_LEAF, type WindowLayout } from '@nebula/tint/window'

// Every application composes its own views over the same WindowLayer + core/window engine.
const layout: WindowLayout = {
  version: 1,
  sizes: { left: 260, right: 320, bottom: 180 },
  groups: [
    { id: 'left', tabs: ['explorer', 'symbols'], active: 'explorer', place: 'split', rect: { x: 24, y: 24, width: 320, height: 280 }, tabPresentation: 'icon' },
    { id: 'right', tabs: ['chat', 'inspector'], active: 'chat', place: 'split', rect: { x: 64, y: 24, width: 340, height: 280 }, tabPresentation: 'both' },
  ],
  tree: {
    kind: 'split', id: 'root', direction: 'horizontal', weights: [0.75, 2.1, 1.0],
    children: [{ kind: 'group', id: 'left' }, { kind: 'primary' }, { kind: 'group', id: 'right' }],
  },
}`
</script>

<DocPage
  title="Composition Patterns"
  description="Six runnable, application-independent workspace compositions built on Tint's WindowLayer and core/window: Agentic IDE, Watch Together media playback, Multi-Trainer Gameplay, Knowledge Workspace, 3D / World Editor, and Diffusion Workflow."
  importPath="@nebula/tint/window"
  {usage}
  api={[]}
  anatomy="Each pattern combines up to three top-level columns with nested vertical splits, horizontal icon tabs for compact auxiliary rails, and a reserved PRIMARY_LEAF surface positioned via onPrimary for live canvases, games, 3D viewports, or video players."
  accessibility="Every pattern inherits WindowLayer's keyboard tab navigation, Alt+Arrow tab reordering, keyboard divider resizing, Move menu fallbacks, and Escape drag cancellation."
  qualification="Verified in Playwright Chromium qualification tests across light and dark themes with axe-core WCAG 2.2 AA auditing and visual regression snapshots."
  ontology="Each pattern uses only stable semantic view ids and pure core/window layout JSON; domain applications map their own ontology projections onto view ids."
>
  <CompositionPatternsDemo />
</DocPage>
