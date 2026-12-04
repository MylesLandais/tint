<script lang="ts">
  import { attachmentPresets, crewOwners } from './composer'
  import { untrack } from 'svelte'
  import { ArrowLeft, Moon, Sun } from '@lucide/svelte'
  import {
    createMockPresentationClient,
    type CanvasSelection,
    type DemoPrincipalId,
    type EntityDetail,
    type PresentationCommand,
    type ViewSnapshot,
  } from '../../core/presentation'
  import { Canvas } from '../../svelte/components/canvas'
  import { Icon } from '../../svelte/components/icon'

  let principal = $state<DemoPrincipalId>('crew.editor')
  let scheme = $state<'dark' | 'light'>('dark')
  let selection = $state<CanvasSelection>({ items: [] })
  let selectedEntity = $state<EntityDetail | null>(null)
  let mapSnapshot = $state<ViewSnapshot | null>(null)
  let feedback = $state<string | null>(null)

  const client = createMockPresentationClient({
    principal: 'crew.editor',
    storageKey: 'tint.docs.canvas.v2',
  })

  async function refresh() {
    mapSnapshot = await client.queryView({ viewId: 'gta6.map' })

    const primaryId = untrack(() => selection.primary?.entityId)
    if (primaryId) {
      selectedEntity = await client.getEntity(primaryId)
      if (!selectedEntity) selection = { items: [] }
    }
  }

  $effect(() => {
    client.setPrincipal?.(principal)
    void refresh()
  })

  $effect(() => {
    document.documentElement.dataset.scheme = scheme
  })

  async function handleSelectionChange(next: CanvasSelection) {
    selection = next
    const id = next.primary?.entityId
    selectedEntity = id ? await client.getEntity(id) : null
  }

  async function handleCommand(command: PresentationCommand) {
    const receipt = await client.dispatchCommand(command)
    if (!receipt.ok) {
      if (command.type !== 'annotation.create') {
        feedback = receipt.message
        setTimeout(() => { feedback = null }, 3600)
      }
      await refresh()
      return receipt
    }
    await refresh()
    if (command.type === 'annotation.create' && receipt.entityId) {
      const ref = {
        viewId: command.payload.viewId,
        entityId: receipt.entityId,
        renderItemId: receipt.anchorId ? `item.${receipt.anchorId}` : receipt.entityId,
        anchorId: receipt.anchorId,
      }
      selection = { items: [ref], primary: ref }
      selectedEntity = await client.getEntity(receipt.entityId)
    }
    return receipt
  }

  function toggleScheme() {
    scheme = scheme === 'dark' ? 'light' : 'dark'
  }
</script>

<div class="proto-shell">
  <header class="proto-bar">
    <div class="bar-left">
      <a class="back-link" href="{import.meta.env.BASE_URL}#/components/canvas" title="Back to Tint Canvas docs">
        <Icon icon={ArrowLeft} size="sm" />
        <span>Tint Docs</span>
      </a>
      <span class="sep" aria-hidden="true"></span>
      <div class="brand">
        <h1>GTA VI — Leonida</h1>
        <span class="pill">GTADB day</span>
      </div>
    </div>

    <div class="bar-right">
      <label class="role-select">
        <span class="sr-only">Principal role</span>
        <select bind:value={principal} aria-label="Principal role">
          <option value="crew.editor">Editor (read/write)</option>
          <option value="crew.viewer">Viewer (read-only)</option>
        </select>
      </label>

      <button
        type="button"
        class="icon-btn"
        aria-label={scheme === 'dark' ? 'Switch to light scheme' : 'Switch to dark scheme'}
        title={scheme === 'dark' ? 'Light mode' : 'Dark mode'}
        onclick={toggleScheme}
      >
        <Icon icon={scheme === 'dark' ? Sun : Moon} size="sm" />
      </button>
    </div>
  </header>

  {#if feedback}
    <div class="toast" role="alert">{feedback}</div>
  {/if}

  <main class="proto-stage">
    {#if mapSnapshot}
      <Canvas
        {attachmentPresets}
        progressOwners={crewOwners}
        snapshot={mapSnapshot}
        {selection}
        {selectedEntity}
        height="100%"
        class="edge-to-edge"
        onSelectionChange={handleSelectionChange}
        onCommand={handleCommand}
      />
    {/if}
  </main>
</div>

<style>
  :global(html, body, #gta6-map-app) {
    height: 100%;
    margin: 0;
    overflow: hidden;
    background: var(--tint-bg);
    color: var(--tint-ink);
  }

  .proto-shell {
    position: relative;
    display: grid;
    grid-template-rows: 3rem minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr);
    height: 100dvh;
    width: 100vw;
    overflow: hidden;
  }

  .proto-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0 0.85rem;
    border-bottom: 1px solid var(--tint-border);
    background: var(--tint-panel);
    z-index: 30;
  }

  .bar-left,
  .bar-right {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.3rem 0.5rem;
    border-radius: var(--tint-radius-sm);
    color: var(--tint-muted);
    text-decoration: none;
    font-size: var(--tint-font-size-xs);
    font-weight: 500;
  }

  .back-link:hover {
    background: var(--tint-surface);
    color: var(--tint-ink);
  }

  .sep {
    width: 1px;
    height: 1.1rem;
    background: var(--tint-border);
  }

  .brand {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .brand h1 {
    overflow: hidden;
    text-overflow: ellipsis;
    margin: 0;
    font-size: 0.88rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  .pill {
    padding: 0.12rem 0.45rem;
    border: 1px solid var(--tint-border);
    border-radius: 999px;
    background: var(--tint-surface);
    color: var(--tint-muted);
    font-size: 0.68rem;
    font-family: var(--font-mono);
  }

  .role-select select {
    height: 1.95rem;
    padding: 0 0.55rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
    color: var(--tint-ink);
    font: inherit;
    font-size: var(--tint-font-size-xs);
    cursor: pointer;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.95rem;
    height: 1.95rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
    color: var(--tint-muted);
    cursor: pointer;
  }

  .icon-btn:hover {
    color: var(--tint-ink);
    border-color: var(--tint-border-strong);
  }

  .proto-stage {
    position: relative;
    min-height: 0;
    height: 100%;
    width: 100%;
  }

  .proto-stage :global(.edge-to-edge) {
    border: 0;
    border-radius: 0;
  }

  .toast {
    position: fixed;
    top: 3.75rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 40;
    padding: 0.45rem 0.85rem;
    border: 1px solid var(--tint-danger);
    border-radius: var(--tint-radius-md);
    background: var(--tint-danger-soft);
    color: var(--tint-danger-ink);
    font-size: var(--tint-font-size-xs);
    box-shadow: 0 8px 20px var(--tint-shadow-color);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 780px) {
    .bar-left { gap: 0.35rem; }
    .bar-right { flex: 0 0 auto; }
    .sep { display: none; }
    .pill,
    .back-link span {
      display: none;
    }
  }
</style>
