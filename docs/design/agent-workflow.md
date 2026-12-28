# Building with the installed Tint

Start from the task the person needs to finish. For a game, open an active turn
with real pieces. For a collection, select a record with a long title and a
missing field. A settings page or an empty lobby cannot demonstrate either task.

## Find the closest implementation

Run these from Tint. A consumer with the npm package can use the installed
`tint-guide` executable. A submodule consumer can run
`node third_party/tint/scripts/tint-guide.mjs VTT` from its root.

```sh
npm run guide -- "multiplayer card game"
npm run guide -- WorkspaceLayout
npm run guide -- @nebula/tint/window
npm run guide -- --tint-layer
node scripts/tint-guide.mjs editor --json
```

The first command returns a composition, a route, public imports and checks.
The second returns declared props and defaults. The last returns structured
data for developer tools. When a name also describes a task, the component
or module includes related layouts in its `compositions` field. Lookups are local and match whole task keywords,
exact exported component names, public subpaths or token prefixes. An unknown
query exits with status 1. The source is [components.json](../../components.json).
Inspect the linked component for inherited HTML attributes, generic types and
runtime restrictions. An extracted signature is a starting point.

| Primary activity | Open in the docs | Preserve |
|---|---|---|
| Play or inspect a map | `#/components/immersive` and `#/components/canvas` | Board area, selection, visible actions and focus |
| Arrange an editor | `#/components/patterns` and `#/components/window` | Stable view identity, live media and drafts |
| Browse a collection | `#/components/collection` | Selection and filters across layouts |
| Talk in a thread | `#/components/chat` | Authorship, reply target and draft |
| Watch or listen together | `#/components/media` | Playback position, controls and permission state |

## Compose an active table

Use the [working example](../../src/docs/ImmersiveDoc.svelte) for placement
and keyboard handling. Match the user's visual reference and inspect the
surrounding application before choosing which chrome belongs in this pane.

1. Give `WorkspaceLayout` a bounded parent and set `immersive`. Mount one
   primary view. Use `Canvas` for a collection's spatial projection or
   `RenderSurface` for frames or video. An engine can own its own element.
2. Reuse one toolbar. Show the active turn or selection. Put secondary actions
   in context menus or the command palette. Avoid stacking workspace, channel,
   thread and session headers above the board.
3. Open chat or details on demand through the same inspector slot. Keep drafts
   in the host. Return focus when it closes. An editor tool normally preserves
   focus on pointer press. Use `preserveFocus={false}` and `bind:element={trigger}`
   on a details trigger. After closing, `await tick()` and call `trigger?.focus()`.
4. Measure labels in viewport-local CSS pixels after camera, size or font
   changes. Give `placeCanvasOverlay` the projected anchor, measured label size,
   viewport size and reserved rectangles. Include neighbors, terrain labels
   and zoom controls. Add accepted labels to the reserved set in stable priority
   order. The helper checks four candidates. A null result means keep the
   information in the header or dock. It never grants access to an entity.
5. Inspect the narrow version with enlarged text and the dock open. A narrow
   container stacks the inspector below the still-mounted primary pane.
   A host that needs more space can omit the inspector or navigation snippet.
   Keep the current selection readable even when a preview is hidden.

## Verify the result

Run `npm run design:check`, `npm run check` and
`npm run test:e2e -- e2e/immersive.spec.ts`. Set `TINT_CAPTURE_DIR` to a
directory outside the repository to save light and dark captures. Use the
[tabletop review](../../eval/scenarios/immersive.md) in the consuming app too.
A local demo can establish geometry and keyboard behavior. Only a real
downstream session can establish that the right information reached each viewer.

For a missing capability, extend the closest primitive or core function. Add
a scenario before introducing a new abstraction. Update
[scripts/compositions.mjs](../../scripts/compositions.mjs) for a new recommended
composition. Run `npm run docs:manifest` and `npm run docs:components`. The
generator rejects references to missing routes or symbols. The guide assists
development. Hosts still decide which actions users and agents may perform.

## Fit controls in an existing pane

Use `FloatingToolbar appearance="inline"` from `@nebula/tint/toolbar` when the
parent already supplies the surface. Actions wrap at the pane edge. Arrow keys,
Home and End move focus without triggering actions. Use `ToolbarAction` with
`pressed` for an active filter and `expanded` for a disclosure. Set
`preserveFocus={false}` for standalone controls. Keep the default for tools
that should leave focus in an editor. Retain a visible text label for actions
that transfer control.

For server-ranked suggestions, use `TextField` from `@nebula/tint/form` with
a label, `bind:ref` when restoring focus, and `combobox={{ autocomplete: 'list',
listId, activeId }}`. Supply the listbox and active option IDs only while those
nodes exist. The caller owns ranking, keyboard selection and cancellation.
Use `hideLabel` only when the visible context identifies the field. Use
`Typeahead` for a local list that Tint can filter itself.

For an icon submit action, set `iconOnly` on `Button` and give it an
`aria-label`. Tint sizes the target alongside a field and enlarges small
targets for touch. When a `Menu` trigger sits in a locally themed subtree,
pass the same `theme` to the menu so its portal uses the loaded palette.
