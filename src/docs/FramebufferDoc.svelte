<script lang="ts">
  import { createMockFrameSocket } from '../svelte/components/framebuffer'
  import { Framebuffer, WorkspaceLayout } from '../svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  const sessions = ['alpha', 'beta']
  let account = $state(sessions[0])
  let streamStatus = $state('')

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
</DocPage>

<style>
  .frame-workspace { min-height: 18rem; border: 1px solid var(--tint-border); border-radius: var(--tint-radius-md); }
  .session-tabs { display: flex; gap: .25rem; overflow-x: auto; padding: .5rem; }
  .session-tabs button { flex: none; padding: .5rem .75rem; border: 0; border-radius: var(--tint-radius-sm); background: transparent; color: var(--tint-ink); font: inherit; cursor: pointer; }
  .session-tabs button[aria-selected="true"] { background: var(--tint-accent); color: var(--tint-on-accent); }
  .session-tabs button:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  .frame-area { display: grid; place-items: center; width: 100%; min-height: 16rem; aspect-ratio: 16 / 9; background: var(--tint-surface); }
  p[role="status"] { margin: .65rem 0 0; color: var(--tint-muted); font-size: .85rem; }
</style>
