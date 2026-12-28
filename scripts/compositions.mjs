// Authoring guidance only. Validate every suggestion against this checkout.
export function compositionGuides(modules, routes) {
  const guides = [
    {
      name: 'Immersive tabletop',
      keywords: ['tabletop', 'game', 'gameplay', 'games', 'vtt', 'commander', 'mtg', 'battlefield', 'immersive'],
      page: 'immersive',
      layout: 'Use WorkspaceLayout immersive with one compact toolbar. Mount Canvas as primary for boards or RenderSurface for streams. Show selection details on demand.',
      imports: { shell: ['WorkspaceLayout'], canvas: ['Canvas'], framebuffer: ['RenderSurface'], toolbar: ['FloatingToolbar', 'ToolbarAction'], presentation: ['placeCanvasOverlay'] },
      verify: [
        'Use representative content. Inspect a visible card by keyboard, then restore focus with Escape. Never request hidden art.',
        'Reserve adjacent pieces and zoom controls. Fall back to the inspector when a label cannot fit.',
        'Compare the active view at 360, 390, 997 and wide widths. Keep a single mounted play surface and one header.',
      ],
    },
    {
      name: 'Docked editor',
      keywords: ['editor', 'ide', 'workspace', 'desktop', 'window', 'dock', 'lua'],
      page: 'patterns',
      layout: 'Keep a stable primary view. Place tools in named groups and let the user move or collapse them.',
      imports: { window: ['WindowLayer', 'PanelGroup', 'ViewMenu'], 'code-editor': ['CodeEditor'] },
      verify: ['Move a tab by keyboard. Restore the layout with the same selection, editor draft and live surface.'],
    },
    {
      name: 'Collection explorer',
      keywords: ['collection', 'gallery', 'explorer', 'deck', 'catalog', 'dataset'],
      page: 'collection',
      layout: 'Reuse the collection projection. Offer views of the same records and a contextual inspector.',
      imports: { collection: ['CollectionView', 'EntityInspector', 'ViewSettings'] },
      verify: ['Keep entity identity across view changes. Check empty, denied and stale views with long labels.'],
    },
    {
      name: 'Conversation',
      keywords: ['thread', 'conversation', 'chat', 'messages'],
      page: 'chat',
      layout: 'Keep one thread and one draft. Identify human and agent authors and show real pending work.',
      imports: { chat: ['ChatMessageList', 'ChatComposer', 'ChatApproval'] },
      verify: ['Check reply focus, offline drafts and a denied action. Keep private content out of notices.'],
    },
    {
      name: 'Shared playback',
      keywords: ['watch', 'listen', 'playback', 'player', 'video', 'audio'],
      page: 'media',
      layout: 'Give playback the primary pane. Reveal queue and communication on demand.',
      imports: { media: ['MediaPlayer', 'PlaybackQueue'], shell: ['WorkspaceLayout'] },
      verify: ['Resize without restarting playback. Verify disabled controls and return focus after closing settings.'],
    },
  ]
  return guides.map(({ page, imports, ...guide }) => {
    if (!routes.has(page)) throw new Error('Missing composition page: ' + page)
    const resolved = {}
    for (const [subpath, names] of Object.entries(imports)) {
      const mod = modules.find(m => m.subpath === subpath)
      for (const name of names) {
        if (!mod || !(mod.components.some(c => c.name === name) || mod.runtimeExports.includes(name))) {
          throw new Error(`Unknown guide import ${subpath}/${name}`)
        }
      }
      resolved[mod.importPath] = names
    }
    return { ...guide, docs: '#/components/' + page, imports: resolved }
  })
}
