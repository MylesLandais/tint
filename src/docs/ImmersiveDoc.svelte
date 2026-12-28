<script lang="ts">
  import { tick } from 'svelte'
  import { Castle, Compass, Eye, Mountain, Tent, X } from '@lucide/svelte'
  import { WorkspaceLayout, FloatingToolbar, ToolbarAction, Icon, placeCanvasOverlay } from '../svelte'
  import DocPage from './svelte/DocPage.svelte'

  const places = [
    { name: 'West camp', icon: Tent, x: .22, y: .63, detail: 'Shelter under the pines. The trail follows the river east.' },
    { name: 'Stone gate', icon: Castle, x: .5, y: .46, detail: 'A twin arch spans the river. The northern path leads to the pass.' },
    { name: 'High pass', icon: Mountain, x: .78, y: .28, detail: 'The ridge overlooks both the gate and the camp.' },
  ]
  let current = $state(1)
  let open = $state(false)
  let width = $state(0), height = $state(0), size = $state(0)
  let labelWidth = $state(0), labelHeight = $state(0)
  let inspector = $state<HTMLElement>()
  let trigger: HTMLElement | null = null
  let points = $derived(places.map(p => {
    const left = p.x * width - size / 2, top = p.y * height - size / 2
    return { left, top, right: left + size, bottom: top + size, width: size, height: size }
  }))
  let label = $derived(placeCanvasOverlay(points[current], { width: labelWidth, height: labelHeight },
    { width, height }, points, 'bottom'))

  async function toggle() {
    if (open) {
      open = false
      await tick()
      trigger?.focus({ preventScroll: true })
    } else {
      trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
      open = true
      await tick()
      inspector?.focus({ preventScroll: true })
    }
  }
  function dismiss(event: KeyboardEvent) {
    if (open && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      void toggle()
    }
  }
  const usage = `<script lang="ts">
  import { WorkspaceLayout } from '@nebula/tint/shell'
  import type { Snippet } from 'svelte'
  let { map, controls, details }: {
    map: Snippet
    controls: Snippet
    details?: Snippet
  } = $props()
${'<'}/script>

<!-- Give the parent a bounded height. Keep the map mounted. -->
<WorkspaceLayout immersive toolbar={controls} primary={map} inspector={details} />`
</script>

{#snippet details()}
    <section class="details" aria-label="Landmark details" tabindex="-1" bind:this={inspector}>
      <h3>{places[current].name}</h3>
      <p>{places[current].detail}</p>
    </section>
{/snippet}

<DocPage title="Immersive workspace" description="Inspect a landmark without losing the map. Resize the pane with the inspector open to see the same view adapt."
  importPath="@nebula/tint/shell" {usage}
  api={[
    { prop: 'immersive', type: 'boolean', description: 'Fill a bounded parent and isolate the primary view. Defaults to false.' },
    { prop: 'theme', type: 'string', description: 'Optional palette name for this workspace.' },
    { prop: 'toolbar', type: 'Snippet', description: 'One compact row for navigation, selection and frequent actions.' },
    { prop: 'primary', type: 'Snippet', description: 'Required. Keep the canvas, stream or editor mounted here.' },
    { prop: 'inspector / navigation', type: 'Snippet', description: 'Optional docks. Omit inactive snippets to release their space.' },
    { prop: 'inspectorWidth / navigationWidth', type: 'number | string', description: 'CSS lengths or pixel counts for side docks.' },
    { prop: 'split', type: "'container' | 'always'", description: 'Container stacks docks below 56rem. Always keeps columns.' },
    { prop: 'drawer / drawerMode / drawerHeight', type: 'Snippet / inline | overlay / number | string', description: 'Inline reserves up to a quarter of the immersive pane. Overlay covers its bottom edge.' },
  ]}
  anatomy="This illustrated route is a local fixture. The header carries the selected name even when its label cannot fit on the map. The inspector takes its own space. Only the selection changes when you move between landmarks."
  accessibility="Use arrow keys or Home and End on toolbar actions. Enter opens details. Escape restores focus to the initiating control. Map points also work by keyboard."
  styling="Override --tint-viewport-header and --tint-viewport-inspector on the workspace. Keep large text and touch targets usable."
  lifecycle="Measure after resizing. Pass viewport-local rectangles for the selection, controls and neighboring pieces to placeCanvasOverlay from @nebula/tint/presentation. If all four positions are blocked, keep the name in the header."
  ontology="The host supplies visible landmarks and available actions. Selection alone grants no permission."
>
  <div class="example" data-immersive-example="">
    <WorkspaceLayout immersive inspector={open ? details : undefined} onkeydown={dismiss}>
      {#snippet toolbar()}
        <div class="bar">
          <Icon icon={Compass} size="sm" />
          <strong aria-live="polite">{places[current].name}</strong>
          <FloatingToolbar label="Map actions">
            {#each places as place, index}
              <ToolbarAction label={place.name} icon={place.icon} pressed={current === index} onPress={() => current = index} />
            {/each}
            <ToolbarAction preserveFocus={false} label={open ? 'Close details' : 'Inspect landmark'} expanded={open} icon={open ? X : Eye} onPress={toggle} />
          </FloatingToolbar>
        </div>
      {/snippet}
      {#snippet primary()}
        <div class="terrain" bind:clientWidth={width} bind:clientHeight={height}>
          <svg viewBox="0 0 800 400" preserveAspectRatio="none" aria-hidden="true">
            {#each Array(21) as _, n}
              <path transform={'translate(0 '+n*12+')'} d="M-10 70 Q110 -60 220 25 T430 10 Q530 -25 612 30 T820 -10" />
              <path transform={'translate(0 '+n*10+')'} d="M-10 301 Q130 190 258 260 T530 228 Q620 160 701 180 T820 210" />
            {/each}
            <path class="river" d="M325 -10 C570 124 245 220 481 276 Q560 300 492 420" />
            <path class="route" d="M176 252 Q275 169 400 184 Q530 200 624 112" />
          </svg>
          {#each places as place, i}
            <button type="button" aria-label={'Select '+place.name} aria-pressed={current === i}
              style:left={place.x*100+'%'} style:top={place.y*100+'%'}
              onclick={() => current = i} bind:offsetWidth={size}>
              <Icon icon={place.icon} />
            </button>
          {/each}
          <span aria-hidden="true" class="caption" bind:offsetWidth={labelWidth} bind:offsetHeight={labelHeight}
            style:visibility={label ? 'visible' : 'hidden'} style:left={(label?.left ?? 0)+'px'} style:top={(label?.top ?? 0)+'px'}>
            {places[current].name}
          </span>
        </div>
      {/snippet}
    </WorkspaceLayout>
  </div>
</DocPage>

<style>
  .example { height: 28rem; border: 1px solid var(--tint-border); }
  .bar { display: flex; align-items: center; gap: var(--tint-space-2); padding-inline: var(--tint-space-2); min-height: var(--tint-viewport-header); }
  strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--tint-font-size-sm); }
  .terrain { position: relative; height: 100%; overflow: hidden; background: var(--tint-surface); }
  svg { width: 100%; height: 100%; stroke: var(--tint-border); fill: none; }
  .river { stroke: var(--tint-info); stroke-width: 20; opacity: .22; }
  .route { stroke: var(--tint-accent); stroke-width: 3; stroke-dasharray: 6 6; }
  button, .caption { position: absolute; background: var(--tint-panel); color: var(--tint-ink); border: 1px solid var(--tint-border-strong); }
  button { display: grid; place-items: center; width: var(--tint-control-lg); height: var(--tint-control-lg); padding: 0; transform: translate(-50%,-50%); border-radius: var(--tint-radius-full); cursor: pointer; }
  button[aria-pressed=true] { background: var(--tint-accent); color: var(--tint-on-accent); }
  button:focus-visible, .details:focus { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  .caption { pointer-events: none; width: max-content; padding: var(--tint-space-1) var(--tint-space-2); border-radius: var(--tint-radius-sm); font-size: var(--tint-font-size-xs); }
  .details { padding: var(--tint-space-4); font-size: var(--tint-font-size-sm); }
  .details:focus { outline-offset: calc(-1 * var(--tint-focus-width)); }
  h3 { margin: 0; font-size: var(--tint-font-size-md); }
</style>
