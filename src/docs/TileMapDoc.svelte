<script lang="ts">
  import { onMount } from 'svelte'
  import { TileMapViewport, createMockExplorationClient, createPokeforceExplorationClient,
    type ExplorationClient, type ExplorationSnapshot, type PokeforceMapPack,
    type TileMapDocument, type TileMapMove } from '../svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  let client: ExplorationClient = createMockExplorationClient()
  let snapshot = $state<ExplorationSnapshot>(client.getSnapshot())

  onMount(() => {
    let active = true
    let unsubscribe = client.subscribe(() => snapshot = client.getSnapshot())
    void fetch(`${import.meta.env.BASE_URL}pokeforce/map.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Map pack request failed: ${response.status}`)
        return response.json() as Promise<PokeforceMapPack>
      })
      .then((pack) => {
        if (!active) return
        unsubscribe()
        client = createPokeforceExplorationClient(pack)
        snapshot = client.getSnapshot()
        unsubscribe = client.subscribe(() => snapshot = client.getSnapshot())
      })
      .catch(() => { /* The deterministic mock remains available without the sample pack. */ })
    return () => { active = false; unsubscribe() }
  })

  function move(direction: TileMapMove) { void client.move(direction) }
  // A game reports positions in its own world. The host moves them to the view's corner.
  const corner = { x: 120, y: 48 }
  const local = (point: { x: number; y: number }) => ({ x: point.x - corner.x, y: point.y - corner.y })
  const worldRoute = [[121, 54], [121, 51], [126, 51], [126, 49], [130, 49]].map(([x, y]) => ({ x, y }))
  let showRoute = $state(true)
  const route = $derived<TileMapDocument>({
    id: 'route', title: 'Planned route', tileSize: 24, width: 12, height: 8, spawn: local(worldRoute[0]),
    cells: Array.from({ length: 96 }, (_, i) => {
      const x = i % 12, y = Math.floor(i / 12)
      return { id: `${x}:${y}`, x, y, terrain: x > 7 && y > 3 ? 'water' : 'grass', blocked: x > 7 && y > 3 }
    }),
    entities: [{ id: 'goal', kind: 'marker', ...local(worldRoute.at(-1)!), label: 'Destination', color: '#b3261e' }],
    path: showRoute ? worldRoute.map(local) : undefined,
    pathColor: '#7a3f00',
  })
  const routeUsage = `const local = ({ x, y }) => ({ x: x - corner.x, y: y - corner.y })

const document: TileMapDocument = {
  ...tiles,
  entities: [{ id: 'goal', kind: 'marker', ...local(goal), label: 'Destination' }],
  path: route.map(local),   // corners in order; two or more draw a line
  pathColor: '#7a3f00',     // optional
}

<TileMapViewport {document} player={local(position)} ariaLabel="Route to the destination" />`
  const api: ApiRow[] = [
    { prop: 'document / player', type: 'TileMapDocument / { x, y }', description: 'Host-owned map and authoritative player position.' },
    { prop: 'document.path / pathColor', type: '{ x, y }[] / string', description: 'Route drawn over the tiles and under the markers, in tile coordinates. Two or more points draw a line.' },
    { prop: 'document.entities', type: 'TileEntity[]', description: 'Markers and followers. Their labels are not drawn, so describe them in the page as well.' },
    { prop: 'onMove / onInteract', type: 'intent callbacks', description: 'Move and interaction requests; the host applies accepted state.' },
    { prop: 'ariaLabel / onKeyDown / onPointerDown', type: 'string / event callbacks', description: 'Accessible name and optional low-level input hooks.' },
    { prop: 'createMockExplorationClient', type: 'pure TypeScript client', description: 'Deterministic local client with the same move and interact shape as a live adapter.' },
  ]
  const usage = `import { TileMapViewport, createMockExplorationClient } from '@nebula/tint/tile-map'

const client = createMockExplorationClient()
let snapshot = $state(client.getSnapshot())
const unsubscribe = client.subscribe(() => snapshot = client.getSnapshot())

<TileMapViewport document={snapshot.document} player={snapshot.position}
  onMove={(direction) => void client.move(direction)}
  onInteract={() => void client.interact()} />`
</script>

<DocPage title="Tile Map" description="A controlled 2D map surface for Godot-derived chunks and assets. The preview uses a deterministic local reconstruction when the sample pack is unavailable." importPath="@nebula/tint/tile-map" {usage} {api} accessibility="The map is a named, keyboard-focusable button. Arrow keys and WASD request moves, and Enter or E requests interaction. Collision is checked in plain TypeScript before forwarding movement; visible focus uses Tint tokens.">
  <div class="tile-demo">
    <TileMapViewport document={snapshot.document} player={snapshot.position} onMove={move} onInteract={() => void client.interact()} />
    <aside><h2>Local session</h2><p>{snapshot.document.title}</p><p>Position ({snapshot.position.x}, {snapshot.position.y})</p><p role="status">{snapshot.notice}</p></aside>
  </div>
  {#snippet extra()}
    <section id="route-overlay">
      <h2>Route and markers</h2>
      <p>Paths, markers and the player all use tile coordinates counted from the top left of the document. Convert game positions before passing them in.</p>
      <label><input type="checkbox" bind:checked={showRoute} /> Show route</label>
      <div class="route-demo"><TileMapViewport document={route} player={local(worldRoute[0])} ariaLabel="Planned route" /></div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre tabindex="0" role="region" aria-label="Route usage"><code>{routeUsage}</code></pre>
    </section>
  {/snippet}
</DocPage>

<style>
  .tile-demo { display: grid; gap: 1rem; min-width: 0; }
  aside { padding: 1rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-md); background: var(--tint-surface); }
  aside h2 { margin: 0 0 .75rem; color: var(--tint-ink); font-size: .8rem; text-transform: uppercase; }
  .route-demo { max-width: 36rem; }
  pre { overflow-x: auto; }
  p { margin: .5rem 0; color: var(--tint-muted); font-size: .84rem; }
  @container (min-width: 780px) { .tile-demo { grid-template-columns: minmax(0, 1fr) 15rem; } }
</style>
