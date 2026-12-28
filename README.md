# Tint

Tint is a Svelte 5 component library for media, chat, editing, data, and Workspace interfaces. Components render host-owned state and report user intent through props and callbacks. Framework-neutral models and engines live in plain TypeScript under `src/core`.

The [live docs](src/docs/svelte/routes.ts) cover component APIs and examples. The root package export and component subpaths expose Svelte components; `@nebula/tint/client` and `@nebula/tint/collab` expose plain TypeScript contracts and runtimes.

## Find a composition

Run `npm run guide -- "multiplayer card game"` for imports and visual checks,
`npm run guide -- WorkspaceLayout` for props or `npm run guide -- --tint-layer`
for token names. Open `#/components/immersive` in the docs to try the
[map and inspector](src/docs/ImmersiveDoc.svelte). The
[developer workflow](docs/design/agent-workflow.md) covers installed packages,
machine-readable output and the [tabletop review](eval/scenarios/immersive.md).
Run `npm run design:check` to check token and inventory drift.

## Design system

Tint is the authoritative home of the Nebula frontend design system. Consumers
reference these files and do not copy them.

| Resource | What it covers |
|---|---|
| [docs/philosophy.md](docs/philosophy.md) | What we value |
| [docs/vocabulary.md](docs/vocabulary.md) | What things mean (a projection of the ontology) |
| [docs/brand/identity.md](docs/brand/identity.md), [docs/brand/voice.md](docs/brand/voice.md) | Who we are, and how we write |
| [docs/style-guide.md](docs/style-guide.md) | How things look |
| [docs/anti-patterns.md](docs/anti-patterns.md) | What not to build |
| [docs/patterns.md](docs/patterns.md) | How things behave |
| [docs/accessibility.md](docs/accessibility.md) | How everyone takes part |
| [components.md](components.md) | What we build with (generated) |
| [docs/architecture/overview.md](docs/architecture/overview.md) | Layers, contracts, extensibility |
| [instructions.md](instructions.md) | How agents implement |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How the system evolves |
| [eval/README.md](eval/README.md) | How we measure quality |

## Install

Tint is published privately as `@nebula/tint` in the nebula Forgejo registry. Configure only the `@nebula` scope in your app's `.npmrc`:

```ini
@nebula:registry=https://git.nebula-1.com/api/packages/nebula/npm/
//git.nebula-1.com/api/packages/nebula/npm/:_authToken=${NODE_AUTH_TOKEN}
```

Set `NODE_AUTH_TOKEN` to a Forgejo token with `read:package`, then install the package:

```bash
npm install @nebula/tint
```

Tint publishes TypeScript and Svelte source. Use Svelte 5, a bundler configured to compile `.svelte` files in dependencies, and Tailwind CSS v4. For Vite, use `@sveltejs/vite-plugin-svelte`. Import Tint's stylesheet once at your app entry; it provides semantic `--tint-*` tokens, component styles, and a Tailwind `@source` directive for Tint's own source.

```svelte
<script lang="ts">
  import { Button } from '@nebula/tint'
  import '@nebula/tint/styles.css'

  let count = $state(0)
</script>

<Button variant="primary" onclick={() => count += 1}>Clicked {count} times</Button>
```

Use Tint's public components in applications. Carbon Components Svelte is an internal Tint implementation dependency and is not part of Tint's public API.

The [Framebuffer preview](src/docs/FramebufferDoc.svelte) documents account-bound
native video. Its renderer prefers hardware WebGPU, including a Compatibility
adapter when Core provides only software, and falls back to WebGL2 when WebGPU
is unavailable. A backend label does not verify visible presentation; qualify
the actual browser/GPU configuration with source frames and rendered output.

For toolbar imports, use `UploadDropzone` from `@nebula/tint/media-assets` with
`compact`, a `label`, and `maxFiles={1}`. It composes Tint's native button with
the existing file classifier and returns original `File` objects. Repeated
choices reset the input; disabled or destroyed intake ignores late delivery.
Parsing, persistence, and operation ownership stay in the application. The
[Media Assets docs](src/docs/MediaAssetsDoc.svelte) show both presentations.

`MediaPlayer` audio supports `preload`, source-qualified `onError`, optional
`playbackGroup` exclusion and absolute `seekRequest` intents. Each seek supplies
its source and a fresh ID; ignored or consumed requests never replay after a
source/authority change in that mount. Source replacement retires the old media
element and pending play failures; teardown releases owned playback. The
[Media example](src/docs/MediaDoc.svelte) exercises linked previews and chapters.

`WorkspaceTabs` keeps active and inactive border/text utility classes mutually
exclusive so the selected tab stays visible in consumer Tailwind builds. The
host still controls selection; the shared component owns keyboard focus and
keeps hidden panel contents mounted. See the [Shell API](src/docs/ShellDoc.svelte).

`CommandMenu` from `@nebula/tint/shell` renders the shared command listbox
used by `CommandPalette` and editor slash completion. Inline hosts can set
`preserveInputFocus`, `grouped={false}` and `icon={false}`; use
`commandOptionId` and `nextCommandIndex` for active-option identity and keyboard
navigation. Hosts retain draft, filtering policy, dismissal and execution.
`ChatComposer` accepts `inputExpanded` alongside its listbox and input-key hooks.
See the [Shell API](src/docs/ShellDoc.svelte).

`TextField` from `@nebula/tint/form` accepts optional native `minLength`,
`maxLength` and `list` attributes. Length constraints retain browser validation;
server validation and host values remain application-owned.
The host renders the datalist and retains free-form value ownership; suggestions
never impose a closed catalog or select a value automatically. See the
[Form Fields example](src/docs/form/FormFieldsDoc.svelte).

`ResizeHandle` and `WorkspaceSplit` from `@nebula/tint/shell` expose optional
`onResizingChange` for pointer capture lifetime. Start/end callbacks let hosts
coordinate their own drag appearance and persistence. Cancellation, disable,
axis/side change and destruction end capture once. Keyboard intent only emits
`onSizeChange`; saved values and application policy remain host-owned.

`FileField.onFileChange` supplies the original browser File (or null) separately
from serializable form metadata. The host owns encoding and upload. Repeated
choices clear native selection; disabled/destroyed intake ignores late events.
Only preview URLs created by the component are released by it.

`JsonView.previewLimit` bounds long evidence with existing Tint Button disclosure;
`previewExpanded` can be bound to host state. Truncated text remains clearly a
preview, and missing/invalid evidence remains distinct. See the
[Code examples](src/docs/CodeDoc.svelte).

`ChatReasoning` and built-in reasoning message parts accept opt-in `copyable`
and an optional `copyLabel`. The existing disclosure preserves the reader's
choice across streaming updates and renders plain text with whitespace intact.
Reasoning remains excluded from message-level copy. Shared message/code/reasoning copy
excludes duplicate pending writes, reports failures, and qualifies feedback by
source, message, part and mounted lifetime; a stale clipboard completion cannot
claim the new text was copied. Message copy emits its captured action only after
a current write succeeds. Idle copy feedback adds no status region; failures
expose their retryable message without replacing transcript announcements. See the [Chat example](src/docs/ChatDoc.svelte).

## Themes

The default stylesheet supplies the Tint palette and the token contract. To use another included palette, import its stylesheet after `styles.css` and set `data-theme` on a parent element:

```svelte
<script lang="ts">
  import '@nebula/tint/styles.css'
  import '@nebula/tint/themes/solarized.css'
</script>

<div data-theme="solarized">
  <!-- App content -->
</div>
```

Other palette subpaths are listed in [package.json](package.json). Light and dark colors follow the host's color scheme unless the host sets one explicitly. See [the token contract](src/styles/contract.css) for semantic color and spacing tokens.
The `carbon.css` palette provides Gray 10 / Gray 100 surfaces with Carbon blue
accents; import `@nebula/tint/themes/carbon.css` and set `data-theme="carbon"`.

## Develop

```bash
npm install
npm run dev
```

The published docs are at <https://myleslandais.github.io/tint/>. The [Pages workflow](.github/workflows/pages.yml) redeploys them from every release tag pushed to GitHub. Docs pages use mock data or browser storage, so they need no backend.

Locally, the docs site runs at `http://tint.localhost/` through the local Traefik route. Vite binds directly to `127.0.0.1:45173` and refuses a different port. The Svelte [route registry](src/docs/svelte/routes.ts) controls sidebar navigation, page search, and aliases for older bookmarks. `svelte-docs.html` redirects to `/` while preserving the hash. The Design Lab is at `/design-lab.html`.

After changing component imports, regenerate the docs dependency graph:

```bash
python3 scripts/gen-docs-graph.py
```

After adding or removing package source, refresh the checked migration inventory:

```bash
npm run migration:refresh
```

The inventory records source coverage; manual accessibility reviews are tracked in `migration/svelte-a11y-reviewed.txt`.

### Checks

| Command | Purpose |
| --- | --- |
| `npm run check` | React-free and Carbon boundaries, TypeScript, Svelte diagnostics, lint, unit tests |
| `npm run build` | TypeScript and Svelte checks, then production Vite build |
| `npm run test:e2e` | Build and run the Playwright browser suite against Vite preview |
| `npm run check:migration` | React-free source/dependencies, Carbon boundary, generated inventory |
| `npm run migration:refresh` | Regenerate the inventory after source changes |

The source portability and consumer contract tests check that published TypeScript entry points work outside Tint's own TypeScript program. `src/docs/componentGraph.test.ts` checks generated graph data, and `src/docs/svelte/routing.test.ts` checks docs routes and aliases.

## Sign-in and registration

`@nebula/tint` exports `AuthLayout` (`plain`, `card`, `split`), `LoginForm` (password or email-first), `RegistrationForm`, `OAuthButtons`, `AuthDivider` and `ProviderMark`. Discord, GitHub and Google get brand marks automatically. Provider sign-in goes through the same `AuthTransport`: the host lists providers in `getConfig`, builds the redirect in `oauthStartUrl`, and reports the provider as the session's first `authenticationMethods` entry after its callback. `AuthSnapshot.lastUsedMethod` drives the "Last used" badge; it is remembered on the device, and a server can override it with `AuthConfig.lastUsedMethod`. Tint ships no OAuth server. See `#/components/auth-forms` in the docs.

Roleplay editors (`GroupEditor`, `PersonaEditor`, `RegexRulesEditor`, `ImportReview`)
compose the same shared buttons and fields. Saved unknown enum values, regex
extensions, ordered members and empty optional depths remain host-owned data;
Tint does not execute regex rules or save profiles. See the
[roleplay forms examples](src/docs/form/RoleplayFormsDoc.svelte).

## Source layout

- `src/core/`: framework-neutral contracts, state machines, parsers, and engines (including `core/auth` provider registry, last-used memory and registration validation).
- `src/svelte/`: public Svelte components and bindings. `src/svelte/index.ts` is the root API.
- `src/docs/`: Svelte docs pages, fixtures, route registry, and generated graph data. Docs are not published.
- `src/styles/` and `src/index.css`: semantic tokens, palettes, and component styles.
- `src/vendor/`: vendored Yjs and TanStack table engine with provenance and boundary checks.
- `src/auth/client/` and `src/client/`: transport-neutral client contracts and adapters.
- `e2e/`: browser behavior checks.

## Workspace and releases

The Workspace gateway consumes Tint as a pinned git submodule at `third_party/tint`; published consumers move by package version. Make library changes in this checkout, land them on `dev`, then advance the gateway's submodule pin and run its `npm run check`. The consumer contract test here checks package entry points under a host TypeScript program before a pin or release moves.

Releases are versioned by date as `YYYY.MMDD.N`, where `N` counts releases that day from 0. The first release on 4 December 2026 is `2026.1204.0`, and 5 January 2027 is `2027.105.0` because npm rejects leading zeros. Date versions carry no compatibility promise, so consumers pin an exact version.

To publish, update `version` in `package.json` on `dev`, commit, and push a matching `v<version>` tag to Forgejo. The [release workflow](.forgejo/workflows/release.yml) runs checks and publishes with `FORGEJO_NPM_TOKEN`. `publishConfig` fixes the target registry to Forgejo. More repository history and mirror details are in [docs/git-history.md](docs/git-history.md).

### Agent chat composers

`ChatComposer` accepts `appearance="agent"` for a multiline draft card and an
optional `controls` snippet beside its attachment/action controls. Hosts can put
their model selector there while retaining the same controlled `value`,
attachments, metadata and submit callback. Controls should use `type="button"`
so selecting a model does not submit or replace the draft. The host disables
model changes while a submission is in flight and owns tool permissions.
The standard appearance remains the default. Enter, Shift+Enter and IME behavior
use the existing composer input contract in both appearances.

`WorkspaceTabs` accepts a shared `content: Snippet<[WorkspaceTab]>` renderer for
session lists built from data. A tab's own `content` snippet takes precedence.
The controlled `value` and `onChange` API still owns selection and keyboard navigation.

See [Workspace names and mixed-version compatibility](docs/migrations/workspace-names.md) for the current APIs, deprecated aliases and preview runtime configuration.

`SliderField` from `@nebula/tint/form` accepts optional `formatValue` for visible
output and accessible value text, such as percentages. Native bounds, step and
callback values stay numeric; omission preserves the existing presentation.
See the [form field examples](http://tint.localhost/#/components/form-fields).

`TextField` from `@nebula/tint/form` forwards optional `onkeydown` to the native
input. Hosts can prevent implicit Enter submission for an auxiliary form field
without global key listeners or private DOM selectors. Value changes remain controlled.

`Dialog` retains the original opener across a host-controlled modal replacement.
Nested dialogs return to their parent while it exists; closing the parent first
transfers the return target to the surviving child. Body scroll stays locked
until the last dialog closes. Late focus restoration cannot steal focus from a new modal.

`TextField` and `TextAreaField` from `@nebula/tint/form` accept optional native
`maxLength` bounds. The browser enforces user input limits; Tint preserves host
values unchanged. See `#/components/form-fields` for the bounded search example.

Route navigation reuses `NavigationList orientation="horizontal"` with wrapped native links. Graph runtime summaries distinguish `unknown` and `cancelled` from ready, queued, success and failure; hosts own reconciliation and execution policy. See the [navigation](src/docs/NavigationDoc.svelte) and [graph](src/docs/graph/GraphDoc.svelte) examples.

### Channel session presentation

`@nebula/tint/session` exposes controlled `SessionHeader`, `ParticipantList`,
`RequestQueue`, `StageView` and `SyncStatus` components. The host owns grants,
connections, FIFO order and playback. No controller lease is implied. The live
`#/components/watch-together` page replays Rust-validated command/time snapshots;
`src/docs/fixtures/session/golden.json` must match the host's contract fixture.

Nebula hosts may import `@nebula/tint/themes/nebula.css`. The palette
is scoped by `data-theme="nebula"`; typography and compact product recipes
remain host-owned. Media Slider `onCommit` / MediaScrubber `onSeekCommit` separate
completed gestures from `onChange` previews for shared playback.

The `@nebula/tint/graph` entry point includes `VectorDiagramView` for read-only captured diagrams. Pass a validated `VectorDiagram` and its accessible label. Readers can enlarge the SVG, select its text, and highlight labeled nodes with the pointer, Enter, or Space. Escape clears the highlight. See [the diagram model](src/core/graph/vectorDiagram.ts).
