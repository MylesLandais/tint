<script lang="ts">
  import { RenderSurface, createMockFrameSocket, type RenderSurfaceInputEvent, type RenderSurfaceSource } from '../svelte/components/framebuffer'
  import { Framebuffer, WorkspaceLayout } from '../svelte'
  import { onMount } from 'svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  const sessions = ['alpha', 'beta']
  let account = $state(sessions[0])
  let streamStatus = $state('')

  // The same drawing serves as the live stream and as its still image.
  const kinds = { stream: 'Media stream', framebuffer: 'Framebuffer', still: 'Still image' } as const
  let kind = $state<keyof typeof kinds>('stream')
  let stream = $state.raw<MediaStream | null>(null)
  let still = $state('')
  let interactive = $state(false)
  let lastInput = $state('None')
  const source = $derived.by<RenderSurfaceSource | null>(() => {
    if (kind === 'framebuffer') return { kind, url: 'mock:surface', accountId: 'surface', connect: () => createMockFrameSocket('surface') }
    if (kind === 'still') return still ? { kind, src: still, alt: 'Sample scene' } : null
    return stream ? { kind: 'media-stream', stream, fallbackImage: still } : null
  })
  function describe(event: RenderSurfaceInputEvent) {
    lastInput = 'x' in event ? `${event.type} at ${event.x.toFixed(2)}, ${event.y.toFixed(2)}` : 'key' in event ? `${event.type} ${event.key}` : event.type
  }
  onMount(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 360
    const context = canvas.getContext('2d')
    if (!context) return
    const draw = () => {
      context.fillStyle = '#24465a'
      context.fillRect(0, 0, 640, 360)
      context.fillStyle = '#8bbf72'
      context.fillRect(0, 250, 640, 110)
      context.fillStyle = '#ebc015'
      context.beginPath()
      context.arc(500, 90, 42, 0, Math.PI * 2)
      context.fill()
    }
    draw()
    still = canvas.toDataURL('image/png')
    stream = canvas.captureStream?.(10) ?? null
    // A canvas stream sends a frame only when the canvas is drawn.
    const timer = setInterval(draw, 100)
    return () => { clearInterval(timer); stream?.getTracks().forEach((track) => track.stop()) }
  })

  function onTabKey(event: KeyboardEvent, index: number) {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % sessions.length
    else if (event.key === 'ArrowLeft') next = (index + sessions.length - 1) % sessions.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = sessions.length - 1
    else return
    event.preventDefault()
    account = sessions[next]
    ;(event.currentTarget as HTMLButtonElement | null)?.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  const api: ApiRow[] = [
    { prop: 'url', type: 'string', description: 'WebSocket endpoint for account-bound frame envelopes.' },
    { prop: 'accountId', type: 'string', description: 'Expected account ID; mismatched frames are rejected.' },
    { prop: 'encoding / mode', type: "'rgba' | 'png' / FrameMode", description: 'Frame encoding and server request mode.' },
    { prop: 'connect', type: '(url) => FrameSocket', description: 'Opens the frame source. Defaults to a WebSocket; pass createMockFrameSocket for demos and tests.' },
    { prop: 'onStatus / showStatus', type: '(status) => void / boolean', description: 'Stream state callback and optional visible status.' },
    { prop: 'canvasProps', type: 'HTMLCanvasAttributes', description: 'Canvas label and native attributes.' },
  ]
  const surfaceApi: ApiRow[] = [
    { prop: 'source', type: 'RenderSurfaceSource | null', description: "A 'media-stream', 'framebuffer' or 'still' source. Null shows emptyText." },
    { prop: 'interactive', type: 'boolean', description: 'Sends pointer, wheel and keyboard events from a media stream to onInput, and makes the video focusable. Default: false.' },
    { prop: 'onInput', type: '(event: RenderSurfaceInputEvent) => void', description: 'Pointer positions are 0 to 1 within the picture, without its letterbox.' },
    { prop: 'fallbackSrc', type: 'string | null', description: 'Image shown until the stream plays. source.fallbackImage takes precedence. Default: null.' },
    { prop: 'alt / ariaLabel', type: 'string', description: 'Names the image and the video. Default: Live surface.' },
    { prop: 'emptyText', type: 'string', description: 'Status text while there is no source. Default: Waiting for video….' },
    { prop: 'onStatus', type: '(status: string) => void', description: 'Connection status of a framebuffer source.' },
  ]
  const surfaceUsage = `import { RenderSurface, type RenderSurfaceSource } from '@nebula/tint/framebuffer'

// The application owns the connection and its tracks. RenderSurface only plays them.
let source = $state.raw<RenderSurfaceSource | null>(null)
peer.ontrack = ({ streams }) => source = { kind: 'media-stream', stream: streams[0], fallbackImage: poster }

<RenderSurface {source} ariaLabel="Shared game" interactive={hasControl}
  onInput={(event) => channel.send(JSON.stringify(event))} />`
  const usage = `import { Framebuffer } from '@nebula/tint/framebuffer'

<Framebuffer url={frameSocketUrl} accountId={selectedAccount}
  encoding="rgba" onStatus={(status) => connectionStatus = status}
  canvasProps={{ 'aria-label': 'Game frame' }} />`
</script>

<DocPage title="Framebuffer" description="Account-bound game frames rendered by the shared TypeScript stream. This preview runs on mock sessions in your browser, with no server." importPath="@nebula/tint/framebuffer" {usage} {api} accessibility="Session tabs support arrow keys, Home, and End. The canvas has an accessible name and connection state is announced through a status region. Frame validation rejects the wrong account, mismatched session, and malformed pixel buffers.">
  <p>The renderer keeps a hardware Core WebGPU adapter when available. When Core
    offers only software or is unavailable, it also requests the Compatibility
    feature level, which can expose hardware through GLES on Linux. WebGL2 remains
    the fallback. Browser GPU settings still need visible-output verification;
    completed GPU commands alone do not establish successful presentation.</p>
  <div class="frame-workspace"><WorkspaceLayout theme="pokeforce">
    {#snippet toolbar()}
      <div class="session-tabs" role="tablist" aria-label="Game clients">
        {#each sessions as id, index (id)}
          <button type="button" role="tab" aria-selected={id === account} aria-controls="pokeforce-session-view" tabindex={id === account ? 0 : -1} onclick={() => account = id} onkeydown={(event) => onTabKey(event, index)}>{id}</button>
        {/each}
      </div>
    {/snippet}
    {#snippet primary()}
      <div id="pokeforce-session-view" role="tabpanel" aria-label={account} tabindex="0" class="frame-area">
        {#key account}
          <Framebuffer accountId={account} url={`mock:${account}`} connect={() => createMockFrameSocket(account)} showStatus={false} onStatus={(status) => streamStatus = status} />
        {/key}
      </div>
    {/snippet}
  </WorkspaceLayout></div>
  <p role="status">{account} · {streamStatus}</p>
  {#snippet extra()}
    <section id="render-surface">
      <h2>Render surface</h2>
      <p>RenderSurface shows a media stream, a framebuffer or a still image in the same place. Video stays in a native video element, so no pixels are copied.</p>
      <div class="surface-controls" role="group" aria-label="Surface source">
        {#each Object.entries(kinds) as [value, label] (value)}
          <button type="button" aria-pressed={kind === value} onclick={() => kind = value as keyof typeof kinds}>{label}</button>
        {/each}
        <label><input type="checkbox" bind:checked={interactive} disabled={kind !== 'stream'} /> Send input</label>
      </div>
      <div class="surface-demo"><RenderSurface {source} {interactive} onInput={describe} ariaLabel="Sample surface" alt="Sample surface" /></div>
      <p>Last input: <output>{lastInput}</output></p>
      <h3>Usage</h3>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre tabindex="0" role="region" aria-label="Render surface usage"><code>{surfaceUsage}</code></pre>
      <h3>Props</h3>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="surface-props" tabindex="0" role="region" aria-label="Render surface props">
        <table>
          <thead><tr><th scope="col">Prop</th><th scope="col">Type</th><th scope="col">Description</th></tr></thead>
          <tbody>{#each surfaceApi as row (row.prop)}<tr><td><code>{row.prop}</code></td><td><code>{row.type}</code></td><td>{row.description}</td></tr>{/each}</tbody>
        </table>
      </div>
      <h3>Lifecycle</h3>
      <p>Changing the source or removing the surface pauses the video and releases the stream from it. It never stops the tracks: the owner does that. Until the first frame plays, the fallback image stays visible.</p>
      <h3>Keyboard</h3>
      <p>An interactive surface takes every key while focused, including Tab. Shift+Escape gives the keyboard back. Losing focus sends <code>release_keys</code>, so no key stays held at the other end.</p>
    </section>
  {/snippet}
</DocPage>

<style>
  .frame-workspace { min-height: 18rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-md); }
  .session-tabs { display: flex; gap: .25rem; overflow-x: auto; padding: .5rem; }
  .session-tabs button { flex: none; padding: .5rem .75rem; border: 0; border-radius: var(--tint-radius-sm); background: transparent; color: var(--tint-ink); font: inherit; cursor: pointer; }
  .session-tabs button[aria-selected="true"] { background: var(--tint-accent); color: var(--tint-on-accent); }
  .session-tabs button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  .frame-area { display: grid; place-items: center; width: 100%; min-height: 16rem; aspect-ratio: 16 / 9; background: var(--tint-surface); }
  p[role="status"] { margin: .65rem 0 0; color: var(--tint-muted); font-size: .85rem; }
  .surface-controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-block: .75rem; }
  .surface-controls button { padding: .4rem .75rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-sm); background: var(--tint-surface); color: var(--tint-ink); font: inherit; cursor: pointer; }
  .surface-controls button[aria-pressed="true"] { background: var(--tint-accent); color: var(--tint-on-accent); }
  .surface-controls button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  .surface-demo { width: 100%; max-width: 40rem; aspect-ratio: 16 / 9; border: 1px solid var(--tint-border); }
  .surface-props { overflow-x: auto; }
  .surface-props table { width: 100%; border-collapse: collapse; text-align: left; }
  .surface-props :is(th, td) { padding: .5rem; border-bottom: 1px solid var(--tint-border); vertical-align: top; }
  pre { overflow-x: auto; }
</style>
