<script lang="ts">
  import AvatarStage from '../svelte/components/avatar/AvatarStage.svelte'
  import type { AvatarClip, AvatarPerformance, AvatarStageStatus } from '../core/avatar'
  import Button from '../svelte/components/button/Button.svelte'
  import TextField from '../svelte/form/TextField.svelte'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  // The docs ship no model or clips: VRM models and Mixamo-derived clips are
  // host assets. Point these at files your browser can fetch.
  let modelUrl = $state('')
  let clipBase = $state('')
  let status = $state<AvatarStageStatus>({ kind: 'empty' })
  let performance = $state<AvatarPerformance | null>(null)
  let count = 0
  const clipFiles = [
    { id: 'idle', label: 'idles', kind: 'idle', file: 'emotion-neutral-idle.vrma' },
    { id: 'wave', label: 'waves', kind: 'gesture', file: 'emotion-waving.vrma' },
    { id: 'backflip', label: 'does a backflip', kind: 'dance', file: 'emotion-backflip.vrma' },
    { id: 'macarena', label: 'dances the macarena', kind: 'dance', file: 'mixamo-macarena.vrma' },
  ] as const
  const clips = $derived<AvatarClip[]>(clipFiles.map(({ file, ...clip }) => ({ ...clip, url: `${clipBase.replace(/\/$/, '')}/${file}` })))
  const perform = (clip: string) => { count += 1; performance = { id: `doc-${count}`, clip } }

  const api: ApiRow[] = [
    { prop: 'modelUrl', type: 'string | null', description: 'VRM model URL. `null` shows the empty state.' },
    { prop: 'modelSha256', type: 'string', description: 'Expected SHA-256 of the model bytes; a mismatch is shown as an error, not rendered.' },
    { prop: 'subject', type: 'string', description: 'Who the avatar is; used in the accessible name and in announcements such as "Maya waves".' },
    { prop: 'clips', type: 'readonly AvatarClip[]', description: 'Clips the stage may play: `{ id, label, kind, url, sha256? }`. Idle clips loop; others play once.' },
    { prop: 'idle', type: 'string | null', description: 'Catalog id of the clip that loops underneath performances.' },
    { prop: 'performance', type: 'AvatarPerformance | null', description: 'Newest request `{ id, clip }`. Each id plays once; pass live requests only, not history.' },
    { prop: 'framing', type: "'portrait' | 'full'", description: 'Head and shoulders, or the whole body.' },
    { prop: 'interactive', type: 'boolean', description: 'Allow orbiting and zooming the camera.' },
    { prop: 'height', type: 'string', description: 'Stage height as a CSS length. Defaults to 18rem.' },
    { prop: 'onStatusChange', type: '(status: AvatarStageStatus) => void', description: 'empty, loading, ready (with the one-shot clip playing) or error.' },
    { prop: 'onPerformanceEnd', type: '(performance: string) => void', description: 'A performance finished, was announced without motion, or was rejected.' },
    { prop: 'children', type: 'Snippet', description: 'Optional overlay content.' },
  ]
  const usage = `import { AvatarStage } from '@nebula/tint/avatar'

<AvatarStage subject="Maya" modelUrl={avatar.url} modelSha256={avatar.sha256}
  clips={catalog.clips} idle="idle" {performance} framing="portrait" />`
</script>

<DocPage
  title="Avatar Stage"
  description="A VRM avatar that loops an idle clip and plays performances such as a wave or a backflip on top, with crossfades. Hosts own the model, the clip catalog and when to perform."
  importPath="@nebula/tint/avatar"
  {usage}
  {api}
  accessibility="The stage is one image named after its subject; the canvas is hidden from assistive technology. Each performance is announced in a polite live region. A Pause motion button stops continuous animation (WCAG 2.2.2). Under reduced motion the avatar holds a rest pose and performances are announced instead of played. Loading, empty and error states are text."
>
  <div class="demo">
    <div class="fields">
      <TextField id="avatar-doc-model" label="Model URL (.vrm)" value={modelUrl} onValueChange={(next) => { modelUrl = next }} />
      <TextField id="avatar-doc-clips" label="Clip folder URL (.vrma)" value={clipBase} onValueChange={(next) => { clipBase = next }} />
    </div>
    <AvatarStage subject="Maya" modelUrl={modelUrl || null} {clips} idle="idle" {performance} framing="full" interactive height="22rem" onStatusChange={(next) => { status = next }} />
    <div class="actions" role="group" aria-label="Perform">
      {#each clipFiles.filter((clip) => clip.kind !== 'idle') as clip (clip.id)}
        <Button size="sm" disabled={status.kind !== 'ready'} onclick={() => perform(clip.id)}>{clip.label}</Button>
      {/each}
    </div>
  </div>
</DocPage>

<style>
  .demo { display: grid; gap: var(--tint-space-3); padding: var(--tint-space-4); }
  .fields { display: grid; gap: var(--tint-space-3); grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--tint-space-2); }
</style>
