/** Machine-readable M5 presentation capability descriptors for `@nebula/tint/window`.
 * Styling properties are intentionally excluded per Tint's Agent Capability contract. */

export type CapabilityOperationParam = {
  name: string
  type: string
  required: boolean
  description: string
}

export type CapabilityOperation = {
  id: string
  functionName: string
  summary: string
  params: readonly CapabilityOperationParam[]
  preservesViewIdentity: boolean
}

export type ComponentCapabilitySpec = {
  id: string
  component: string
  importPath: string
  summary: string
  operations: readonly string[]
  examples: readonly string[]
  accessibilityPattern: string
}

export const WINDOW_OPERATIONS: readonly CapabilityOperation[] = [
  {
    id: 'tint.window.open',
    functionName: 'openWindow',
    summary: 'Open or focus a view tab inside a float, dock, stack, or split target.',
    params: [
      { name: 'tab', type: 'string', required: true, description: 'Stable view id.' },
      { name: 'place', type: "'float' | 'split' | 'left' | 'right' | 'bottom' | `area:${string}`", required: false, description: 'Destination region.' },
      { name: 'stack', type: 'string', required: false, description: 'Existing tab id to stack beside.' },
      { name: 'split', type: '{ target: string; edge: WindowSplitEdge }', required: false, description: 'Split target group id or primary leaf and edge.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.close',
    functionName: 'closeWindow',
    summary: 'Close a view tab and prune any emptied split branch.',
    params: [{ name: 'tab', type: 'string', required: true, description: 'Stable view id.' }],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.place',
    functionName: 'placeWindow',
    summary: 'Move an existing group to float, side dock, host area, stack, or split.',
    params: [
      { name: 'id', type: 'string', required: true, description: 'Group id.' },
      { name: 'target', type: 'WindowTarget', required: true, description: 'Destination place, stack group id, or split target.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.split',
    functionName: 'splitWindow',
    summary: 'Insert or relocate a group into the recursive split tree beside a target group or primary leaf.',
    params: [
      { name: 'id', type: 'string', required: true, description: 'Group id.' },
      { name: 'target', type: 'string', required: true, description: 'Target group id or "primary".' },
      { name: 'edge', type: "'left' | 'right' | 'top' | 'bottom'", required: true, description: 'Adjacent edge.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.move-tab',
    functionName: 'moveTab',
    summary: 'Move a single tab to another group (at an optional index), split edge, or place without remounting.',
    params: [
      { name: 'tab', type: 'string', required: true, description: 'Stable view id.' },
      { name: 'target', type: 'WindowTabTarget', required: true, description: 'Target stack+index, split+edge, or place.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.reorder-tab',
    functionName: 'reorderTab',
    summary: 'Reorder tabs within a group.',
    params: [
      { name: 'groupId', type: 'string', required: true, description: 'Group id.' },
      { name: 'fromIndex', type: 'number', required: true, description: 'Source zero-based index.' },
      { name: 'toIndex', type: 'number', required: true, description: 'Destination zero-based index.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.collapse',
    functionName: 'collapseWindow',
    summary: 'Collapse or expand a floating, docked, or split group while keeping content mounted.',
    params: [
      { name: 'id', type: 'string', required: true, description: 'Group id.' },
      { name: 'collapsed', type: 'boolean', required: true, description: 'Collapsed state.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.maximize',
    functionName: 'maximizeWindow',
    summary: 'Temporarily expand one group to fill the stage, or pass null to restore.',
    params: [{ name: 'id', type: 'string | null', required: true, description: 'Group id or null to restore.' }],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.resize-split',
    functionName: 'resizeSplit',
    summary: 'Resize a split divider by pixel delta while respecting proportional minimums.',
    params: [
      { name: 'splitId', type: 'string', required: true, description: 'Split node id.' },
      { name: 'index', type: 'number', required: true, description: 'Divider index between adjacent children.' },
      { name: 'delta', type: 'number', required: true, description: 'Delta pixels along the split axis.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.set-group-tabs',
    functionName: 'setGroupTabs',
    summary: 'Configure tab bar placement (top/bottom/left/right) and density (icon/label/both).',
    params: [
      { name: 'id', type: 'string', required: true, description: 'Group id.' },
      { name: 'tabPlacement', type: "'top' | 'bottom' | 'left' | 'right'", required: false, description: 'Tab strip edge.' },
      { name: 'tabPresentation', type: "'icon' | 'label' | 'both'", required: false, description: 'Tab visual mode.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.arrange',
    functionName: 'arrangeWindows',
    summary: 'Switch all open groups between float and side dock modes.',
    params: [{ name: 'mode', type: "'float' | 'dock'", required: true, description: 'Arrangement mode.' }],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.save-named-layout',
    functionName: 'saveNamedLayout',
    summary: 'Save a sanitized personal named layout preset.',
    params: [
      { name: 'name', type: 'string', required: true, description: 'Preset label.' },
      { name: 'layout', type: 'WindowLayout', required: true, description: 'Layout snapshot.' },
    ],
    preservesViewIdentity: true,
  },
  {
    id: 'tint.window.load-named-layout',
    functionName: 'loadNamedLayout',
    summary: 'Restore a personal named layout preset filtered to known view ids.',
    params: [{ name: 'name', type: 'string', required: true, description: 'Preset label.' }],
    preservesViewIdentity: true,
  },
] as const

export const WINDOW_CAPABILITIES = {
  version: 1,
  module: '@nebula/tint/window',
  components: [
    {
      id: 'tint.window.window-layer',
      component: 'WindowLayer',
      importPath: '@nebula/tint/window',
      summary: 'Unified Float, Dock, and recursive Split host that keeps stateful views mounted across layout changes.',
      operations: WINDOW_OPERATIONS.map((op) => op.id),
      examples: ['window/basic', 'window/media-composition', 'patterns/agentic-ide', 'patterns/watch-together'],
      accessibilityPattern: 'APG Tabs + Window Move Menu + Keyboard Split Resize + Escape Drag Cancel',
    },
    {
      id: 'tint.window.panel-group',
      component: 'PanelGroup',
      importPath: '@nebula/tint/window',
      summary: 'Standalone tabbed panel container with configurable tab placement and icon/label presentation.',
      operations: ['tint.window.set-group-tabs', 'tint.window.reorder-tab', 'tint.window.close'],
      examples: ['panel-group/playground', 'panel-group/overflow', 'panel-group/vertical'],
      accessibilityPattern: 'APG Tabs (horizontal/vertical orientation, roving tabindex, Home/End/Delete)',
    },
    {
      id: 'tint.window.view-menu',
      component: 'ViewMenu',
      importPath: '@nebula/tint/window',
      summary: 'Single control for switching layout mode and toggling open views.',
      operations: ['tint.window.arrange', 'tint.window.open', 'tint.window.close'],
      examples: ['window/basic', 'window/media-composition'],
      accessibilityPattern: 'Controlled Popover dialog with pressed layout toggles and view checkboxes',
    },
  ] satisfies readonly ComponentCapabilitySpec[],
  operations: WINDOW_OPERATIONS,
} as const
