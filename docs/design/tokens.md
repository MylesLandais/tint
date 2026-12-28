# Tint tokens and the Carbon bridge

Tint's `--tint-*` tokens are the public vocabulary and the only thing themes
declare. `src/styles/carbon-bridge.css` derives Carbon's `--cds-*` names from
them, one way:

```text
--tint-*  ->  --cds-*  ->  components
```

Carbon is a private implementation dependency. Hosts import Tint components. The bridge is mapped by
purpose, not colour: a selected row is not `--cds-interactive` just because both
happen to be blue in one theme.

## Colour tokens (themed, all palettes)

| Tint token | Meaning | Carbon analogue | Notes |
|---|---|---|---|
| `bg` | Page background | `background` | |
| `surface` | Secondary page tone | `layer-02` | Tint has two depths, so `layer-03` reuses `panel`. |
| `panel` | Raised container | `layer-01`, `layer-03` | |
| `field` | Input fill, inset from the panel | `field-01`, `field-02` | New in Step 2. |
| `ink` | Primary text and icons | `text-primary`, `icon-primary` | |
| `muted` | Secondary text, helper, placeholder | `text-secondary`, `text-helper`, `text-placeholder`, `icon-secondary` | No separate "subtle" token: the audit found no case that needs one. |
| `border` | Default divider and outline | `border-subtle-01/02` | |
| `border-strong` | Emphasised outline | `border-strong-01` | |
| `accent`, `accent-hover` | Primary interactive colour | `interactive`, `button-primary(-hover)`, `border-interactive` | |
| `accent-soft` | Tinted accent wash | `highlight` | |
| `on-accent` | Text on accent | `text-on-color` | |
| `focus` | Keyboard focus ring | `focus` | New in Step 2. |
| `selection` | Selected row, token or option | `layer-selected-01` | New in Step 2. Not the same concept as `accent`. |
| `danger`, `warning`, `success`, `info` (+ `-soft`, `-ink`) | Status | `support-error/warning/success/info`, `text-error` | `-soft` and `-ink` have no Carbon equivalent and stay Tint-only. |
| `shadow-color` | Elevation shadow colour | none | Carbon shadows are fixed. |
| `code-*`, `chrome-*` | Code blocks, media chrome | none | Tint-only. |

Derived, no token of their own: `layer-hover-01` is `color-mix(panel, ink 6%)`.

## Layout scale (not themed, `src/styles/layout-scale.css`)

| Group | Tokens |
|---|---|
| Spacing (4px base) | `space-1` to `space-7` |
| Radius | `radius-sm`, `radius-md` (0.45rem, matches `.tint-button`), `radius-lg`, `radius-full` |
| Control height | `control-sm`, `control-md` (2.25rem, matches `.tint-button`), `control-lg` |
| Type | `font-size-xs` to `font-size-xl`, `leading-tight`, `leading-normal` |
| Focus ring | `focus-width`, `focus-offset` |
| Motion | `motion-fast`, `motion-base`, `ease` (durations go to 0 under `prefers-reduced-motion`) |

Typefaces stay in Tailwind's `@theme` (`--font-sans`, `--font-mono`, IBM Plex).

## Use a token

Query `node scripts/tint-guide.mjs --tint-layer` for layer names. For checked
custom property names, import the generated type from the theme entry point.

```ts
import type { TintToken } from '@nebula/tint/theme'

const inspector: TintToken = '--tint-viewport-inspector'
element.style.setProperty(inspector, '18rem')
```

CSS owns the values. The manifest generator reads names from the default
palette and layout scale. Run `npm run docs:manifest` after changing names,
then `npm run design:check` to verify the generated type, guide and theme
contract. Conditional values stay in CSS so user preferences remain live.

## Sizing and layers

| Role | Contract |
|---|---|
| Button | `button-sm`, `button-md`, `button-lg` keep the existing 30, 44 and 48 CSS pixel minimums at a 16px root. An unsized anchor uses `control-md`. |
| DataTable | Public densities `compact`, `comfortable`, `spacious` select suffixes `compact`, `normal`, `comfortable` respectively for `row-*` minimum height and `cell-*` block padding. Text size stays fixed across density choices. |
| Workspace | `viewport-header`, `viewport-inspector` and `viewport-inset` size the primary controls, dock and edge clearance. |
| Tools | `toolbar-target` increases for coarse pointers. `toolbar-gap` and `toolbar-bottom-offset` set spacing. |
| Overlays | `overlay-blur` and `overlay-opacity` respect reduced transparency and forced colors. Combine `overlay-shadow` geometry with the local theme's `shadow-color`. |
| Order | Keep `layer-marker`, `layer-selection`, `layer-tools` and `layer-inspector` inside the isolated primary pane. Use `layer-portal`, `layer-dialog` and `layer-toast` for their document hosts. |

Use `z-index: var(--tint-layer-tools)` or `z-[var(--tint-layer-tools)]`.
Data-driven ordering inside a layer can still vary per item. Fixed layer
numbers in Svelte or shared CSS fail the theme tests.

## Theme scope

The bridge applies to `:root, [data-theme]` so a subtree resolves its local
palette. A new colour belongs in [contract.css](../../src/styles/contract.css)
and every palette in [themes](../../src/styles/themes/). Add a contrast pair
in [themes.test.ts](../../src/styles/themes.test.ts) for each text role.
The Button adapter uses Carbon internally and keeps Tint's class, variants
and sizes available for native anchors and inputs.
