<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { ArrowLeft, Moon, Sun } from '@lucide/svelte'
  import type {
    CanvasSelection,
    EntityDetail,
    PresentationCommand,
    ViewSnapshot,
  } from '../../core/presentation'
  import type { DataFilterField, DataFilterModel } from '../../core/table/filterTypes'
  import { Canvas } from '../../svelte/components/canvas'
  import { Icon } from '../../svelte/components/icon'
  import {
    createSatisfactoryClient,
    type SatisfactoryNodesDataset,
  } from './satisfactoryClient'

  let scheme = $state<'dark' | 'light'>('dark')
  let readOnly = $state(false)
  let filterFields = $state<DataFilterField[]>([])
  let filterModel = $state<DataFilterModel>({ items: [] })

  let client = $state<ReturnType<typeof createSatisfactoryClient> | null>(null)
  let snapshot = $state<ViewSnapshot | null>(null)
  let selection = $state<CanvasSelection>({ items: [] })
  let selectedEntity = $state<EntityDetail | null>(null)
  let loadError = $state<string | null>(null)
  let feedback = $state<string | null>(null)

  function refresh() {
    if (!client) return
    snapshot = client.buildSnapshot(filterModel, readOnly)
    const primaryId = untrack(() => selection.primary?.entityId)
    if (primaryId) {
      selectedEntity = client.getEntity(primaryId)
      if (!selectedEntity) selection = { items: [] }
    }
  }

  onMount(() => {
    const base = import.meta.env.BASE_URL ?? '/'
    const url = `${base.endsWith('/') ? base : `${base}/`}satisfactory-reference/nodes.json`
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<SatisfactoryNodesDataset>
      })
      .then((dataset) => {
        const names = Array.from(new Set(dataset.nodes.map((n) => n.resource))).sort()
        filterFields = [
          {
            id: 'resource',
            label: 'Resource',
            type: 'select',
            operators: ['equals', 'notEquals'],
            options: names.map((name) => ({ value: name, label: name })),
          },
          {
            id: 'purity',
            label: 'Purity',
            type: 'select',
            operators: ['equals', 'notEquals'],
            options: [
              { value: 'pure', label: 'Pure' },
              { value: 'normal', label: 'Normal' },
              { value: 'impure', label: 'Impure' },
            ],
          },
          {
            id: 'elevation',
            label: 'Elevation (m)',
            type: 'number',
          },
        ]
        client = createSatisfactoryClient(dataset)
        refresh()
      })
      .catch((err) => {
        loadError = err instanceof Error ? err.message : String(err)
      })
  })

  $effect(() => {
    void filterModel
    void readOnly
    refresh()
  })

  $effect(() => {
    document.documentElement.dataset.scheme = scheme
  })

  function handleSelectionChange(next: CanvasSelection) {
    selection = next
    const id = next.primary?.entityId
    selectedEntity = id && client ? client.getEntity(id) : null
  }

  function handleCommand(command: PresentationCommand) {
    if (!client) return
    const receipt = client.dispatchCommand(command)
    if (!receipt.ok) {
      if (command.type !== 'annotation.create') {
        feedback = receipt.message
        setTimeout(() => { feedback = null }, 3600)
      }
      refresh()
      return receipt
    }
    refresh()
    if (command.type === 'annotation.create' && receipt.entityId) {
      const ref = {
        viewId: command.payload.viewId,
        entityId: receipt.entityId,
        renderItemId: receipt.anchorId ? `item.${receipt.anchorId}` : receipt.entityId,
        anchorId: receipt.anchorId,
      }
      selection = { items: [ref], primary: ref }
      selectedEntity = client.getEntity(receipt.entityId)
    }
    return receipt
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
        <h1>Satisfactory — MASSAGE-2(A-B)b</h1>
        <span class="pill">SCIM 1.0 · {snapshot ? snapshot.items.length : '…'} nodes</span>
      </div>
    </div>

    <div class="bar-right">
      <button
        type="button"
        class="icon-btn"
        aria-label={scheme === 'dark' ? 'Switch to light scheme' : 'Switch to dark scheme'}
        title={scheme === 'dark' ? 'Light mode' : 'Dark mode'}
        onclick={() => (scheme = scheme === 'dark' ? 'light' : 'dark')}
      >
        <Icon icon={scheme === 'dark' ? Sun : Moon} size="sm" />
      </button>
    </div>
  </header>

  {#if feedback}
    <div class="toast" role="alert">{feedback}</div>
  {/if}

  <main class="proto-stage">
    {#if loadError}
      <div class="error-state" role="alert">
        Failed to load Satisfactory node dataset: {loadError}
      </div>
    {:else if snapshot}
      <Canvas
        {snapshot}
        {selection}
        {selectedEntity}
        progressOwners={[
          { kind: 'group', id: 'pioneers', label: 'Factory team' },
          { kind: 'individual', id: 'pioneer', label: 'My progress' },
        ]}
        {filterFields}
        {filterModel}
        onFilterModelChange={(next) => (filterModel = next)}
        height="100%"
        class="edge-to-edge"
        onSelectionChange={handleSelectionChange}
        onCommand={handleCommand}
      />
    {:else}
      <div class="loading-state" role="status">Loading MASSAGE-2(A-B)b resource nodes…</div>
    {/if}
  </main>
</div>

<style>
  :global(html, body, #satisfactory-map-app) {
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
    gap: 0.55rem;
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
    white-space: nowrap;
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

  .loading-state,
  .error-state {
    display: grid;
    place-items: center;
    height: 100%;
    font-size: var(--tint-font-size-sm);
    color: var(--tint-muted);
  }

  .error-state {
    color: var(--tint-danger-ink);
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
