<script lang="ts">
  import { PanelGroup, type WindowTabPlacement, type WindowTabPresentation } from '../../svelte/components/window'
  import { buildPanelGroupTabs, type PanelGroupLabelProfile } from './panelGroupFixtures'

  let placement = $state<WindowTabPlacement>('top')
  let presentation = $state<WindowTabPresentation>('icon')
  let tabCount = $state(3)
  let profile = $state<PanelGroupLabelProfile>('standard')
  let closable = $state(true)
  let containerWidth = $state(420)
  let localScheme = $state<'inherit' | 'light' | 'dark'>('inherit')
  let closedIds = $state.raw<string[]>([])
  let active = $state('tab-1')
  let copied = $state(false)

  const allTabs = $derived(buildPanelGroupTabs(tabCount, { closable, profile }))
  const tabs = $derived(allTabs.filter((tab) => !closedIds.includes(tab.id)))
  const effectiveActive = $derived(tabs.some((tab) => tab.id === active) ? active : (tabs[0]?.id ?? ''))

  function setTabCount(next: number) {
    tabCount = next
    closedIds = []
    active = 'tab-1'
  }

  function closeTab(id: string) {
    closedIds = [...closedIds, id]
  }

  const generatedUsage = $derived(`<PanelGroup
  {tabs}
  active={${JSON.stringify(effectiveActive)}}
  placement=${JSON.stringify(placement)}
  presentation=${JSON.stringify(presentation)}
  label="Workspace tools"
  onSelect={(id) => (active = id)}${closable ? '\n  onClose={(id) => closeTab(id)}' : ''}
>
  {#snippet content(id)}
    <div class="pane">Active view: {id}</div>
  {/snippet}
</PanelGroup>`)

  async function copySnippet() {
    try {
      await navigator.clipboard?.writeText(generatedUsage)
      copied = true
      setTimeout(() => { copied = false }, 1500)
    } catch { /* ignore */ }
  }
</script>

<div class="playground" data-panel-group-playground>
  <div class="controls" role="group" aria-label="PanelGroup prop controls">
    <label class="ctrl">
      <span>Placement</span>
      <select aria-label="Playground placement" bind:value={placement}>
        <option value="top">top</option>
        <option value="bottom">bottom</option>
        <option value="left">left</option>
        <option value="right">right</option>
      </select>
    </label>
    <label class="ctrl">
      <span>Presentation</span>
      <select aria-label="Playground presentation" bind:value={presentation}>
        <option value="icon">icon</option>
        <option value="both">both</option>
        <option value="label">label</option>
      </select>
    </label>
    <label class="ctrl">
      <span>Tabs</span>
      <select aria-label="Playground tab count" value={String(tabCount)} onchange={(e) => setTabCount(Number((e.currentTarget as HTMLSelectElement).value))}>
        <option value="0">0 (empty)</option>
        <option value="1">1</option>
        <option value="3">3</option>
        <option value="10">10</option>
        <option value="50">50 (overflow)</option>
      </select>
    </label>
    <label class="ctrl">
      <span>Labels</span>
      <select aria-label="Playground label profile" bind:value={profile}>
        <option value="standard">Standard</option>
        <option value="overflow">Long &amp; Unicode</option>
        <option value="no-icons">No icons</option>
      </select>
    </label>
    <label class="ctrl">
      <span>Theme</span>
      <select aria-label="Playground color scheme" bind:value={localScheme}>
        <option value="inherit">Inherit</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
    <label class="ctrl width-ctrl">
      <span>Width ({containerWidth}px)</span>
      <input aria-label="Playground container width" type="range" min="160" max="640" step="20" bind:value={containerWidth} />
    </label>
    <label class="check">
      <input type="checkbox" bind:checked={closable} />
      <span>Closable</span>
    </label>
    {#if closedIds.length}
      <button type="button" class="tint-button" data-size="sm" data-variant="ghost" onclick={() => { closedIds = [] }}>Reset closed ({closedIds.length})</button>
    {/if}
  </div>

  <div class="stage-frame" data-scheme={localScheme === 'inherit' ? undefined : localScheme}>
    <div class="sized-host" style:width={`${containerWidth}px`} data-playground-host>
      <PanelGroup {tabs} active={effectiveActive} {placement} {presentation} label="Interactive PanelGroup playground"
        onSelect={(id) => { active = id }} onClose={closable ? closeTab : undefined}>
        {#snippet content(id)}
          {@const current = tabs.find((t) => t.id === id)}
          <div class="pane-body">
            <strong>{current?.title ?? id}</strong>
            <p>Active view · {tabs.findIndex((t) => t.id === id) + 1} of {tabs.length}</p>
            <input type="text" aria-label={`Draft for ${id}`} placeholder={`Stateful input for ${id}…`} />
          </div>
        {/snippet}
      </PanelGroup>
    </div>
  </div>

  <div class="snippet-box">
    <div class="snippet-head">
      <span>Generated Svelte usage</span>
      <button type="button" class="copy-snippet-btn" onclick={() => void copySnippet()}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
    <pre><code>{generatedUsage}</code></pre>
  </div>
</div>

<style>
  .playground { display: flex; flex-direction: column; gap: var(--tint-space-3); }
  .controls { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--tint-space-3); padding: var(--tint-space-3); border: 1px solid var(--tint-border); background: var(--tint-panel); }
  .ctrl { display: flex; flex-direction: column; gap: var(--tint-space-1); font-size: var(--tint-font-size-xs); color: var(--tint-muted); }
  .ctrl select { border: 1px solid var(--tint-border); background: var(--tint-surface); color: var(--tint-ink); padding: var(--tint-space-1) var(--tint-space-2); font: inherit; }
  .width-ctrl { min-width: 10rem; }
  .check { display: inline-flex; align-items: center; gap: var(--tint-space-1); font-size: var(--tint-font-size-xs); color: var(--tint-ink); height: 2rem; }
  .stage-frame { overflow-x: auto; padding: var(--tint-space-4); border: 1px solid var(--tint-border); background: var(--tint-bg); color: var(--tint-ink); }
  .sized-host { height: 15rem; max-width: 100%; }
  .pane-body { padding: var(--tint-space-3); display: flex; flex-direction: column; gap: var(--tint-space-2); }
  .pane-body p { margin: 0; font-size: var(--tint-font-size-xs); color: var(--tint-muted); }
  .pane-body input { border: 1px solid var(--tint-border); background: var(--tint-panel); color: var(--tint-ink); padding: var(--tint-space-1) var(--tint-space-2); font: inherit; font-size: var(--tint-font-size-xs); }
  .snippet-box { border: 1px solid var(--tint-code-border); background: var(--tint-code); color: var(--tint-code-ink); }
  .snippet-head { display: flex; align-items: center; justify-content: space-between; padding: var(--tint-space-1) var(--tint-space-3); border-bottom: 1px solid var(--tint-code-border); font-size: var(--tint-font-size-xs); }
  .copy-snippet-btn { border: 1px solid var(--tint-code-border); border-radius: var(--tint-radius-sm); background: transparent; color: var(--tint-code-ink); padding: 0.2rem var(--tint-space-2); font: inherit; cursor: pointer; }
  .copy-snippet-btn:hover { border-color: var(--tint-accent); }
  .copy-snippet-btn:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: 2px; }
  pre { margin: 0; padding: var(--tint-space-3); overflow-x: auto; font-size: var(--tint-font-size-xs); font-family: ui-monospace, monospace; }
</style>
