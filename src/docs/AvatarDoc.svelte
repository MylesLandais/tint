<script lang="ts">
  import AvatarStage from '../svelte/components/avatar/AvatarStage.svelte'
  import { resumeSpeech, speechTap } from '../svelte/components/avatar/speech'
  import type { AvatarClip, AvatarMood, AvatarPerformance, AvatarStageStatus } from '../core/avatar'
  import Button from '../svelte/components/button/Button.svelte'
  import TextField from '../svelte/form/TextField.svelte'
  import SliderField from '../svelte/form/SliderField.svelte'
  import ToggleField from '../svelte/form/ToggleField.svelte'
  import type { AvatarInspection, AvatarModelInfo } from '../svelte/components/avatar/engine'
  import DocPage from './svelte/DocPage.svelte'
  import type { ApiRow } from './svelte/types'

  // The docs ship no model or clips: VRM models and Mixamo-derived clips are
  // host assets. Point these at files your browser can fetch.
  let modelUrl = $state('')
  let clipBase = $state('')
  let status = $state<AvatarStageStatus>({ kind: 'empty' })
  let performance = $state<AvatarPerformance | null>(null)
  let mood = $state<AvatarMood>('neutral')
  let speechUrl = $state('')
  let speech = $state<HTMLAudioElement | undefined>()
  let count = 0
  const moods: AvatarMood[] = ['neutral', 'happy', 'sad', 'surprised', 'relaxed', 'angry', 'curious', 'thinking', 'playful',
    'attentive', 'amused', 'skeptical', 'delighted', 'embarrassed', 'focused']
  let framing = $state<'portrait' | 'full'>('full')
  // Character Studio: inspection of the loaded model.
  let info = $state<AvatarModelInfo | null>(null)
  let wireframe = $state(false)
  let skeleton = $state(false)
  let springs = $state(false)
  let pinned = $state<Record<string, number>>({})
  let response = $state<Record<string, number>>({})
  let expressionFilter = $state('')
  let previewUrl = $state('')
  let compareUrl = $state('')
  const previewId = $derived(`preview:${previewUrl}`)
  const inspection = $derived<AvatarInspection>({ wireframe, skeleton, springs, expressions: pinned, springResponse: response })
  const shownExpressions = $derived((info?.expressions ?? []).filter((name) => name.toLowerCase().includes(expressionFilter.toLowerCase())))
  // Wrap the element once, before it first plays, so its sound never changes route.
  $effect(() => { if (speech) speechTap(speech) })
  const clipFiles = [
    { id: 'idle', label: 'idles', kind: 'idle', file: 'emotion-neutral-idle.vrma' },
    { id: 'wave', label: 'waves', kind: 'gesture', file: 'emotion-waving.vrma' },
    { id: 'backflip', label: 'does a backflip', kind: 'dance', file: 'emotion-backflip.vrma' },
    { id: 'macarena', label: 'dances the macarena', kind: 'dance', file: 'mixamo-macarena.vrma' },
  ] as const
  const clips = $derived<AvatarClip[]>([
    ...clipFiles.map(({ file, ...clip }) => ({ ...clip, url: `${clipBase.replace(/\/$/, '')}/${file}` })),
    // The engine caches clips by id, so each preview URL gets its own id.
    ...(previewUrl ? [{ id: previewId, label: 'plays the preview clip', kind: 'gesture' as const, url: previewUrl }] : []),
  ])
  const perform = (clip: string) => { count += 1; performance = { id: `doc-${count}`, clip } }

  const api: ApiRow[] = [
    { prop: 'modelUrl', type: 'string | null', description: 'VRM model URL. `null` shows the empty state.' },
    { prop: 'modelSha256', type: 'string', description: 'Expected SHA-256 of the model bytes; a mismatch is shown as an error, not rendered.' },
    { prop: 'subject', type: 'string', description: 'Who the avatar is; used in the accessible name and in announcements such as "Maya waves".' },
    { prop: 'clips', type: 'readonly AvatarClip[]', description: 'Clips the stage may play: `{ id, label, kind, url, sha256? }`. Idle clips loop; others play once.' },
    { prop: 'idle', type: 'string | null', description: 'Catalog id of the clip that loops underneath performances.' },
    { prop: 'performance', type: 'AvatarPerformance | null', description: 'Newest request `{ id, clip }`. Each id plays once; pass live requests only, not history.' },
    { prop: 'inspection', type: 'AvatarInspection', description: 'Developer inspection (Character Studio): `wireframe`, `skeleton` and `springs` overlays, `expressions` pinned weights that win over the face, and `springResponse` multipliers by joint-bone prefix such as `hair` or `skirt`. Leave unset in product surfaces.' },
    { prop: 'onModelInfo', type: '(info: AvatarModelInfo) => void', description: 'The loaded model\'s expression names, spring groups, joint and collider counts.' },
    { prop: 'framing', type: "'portrait' | 'full'", description: 'Head and shoulders, or the whole body.' },
    { prop: 'interactive', type: 'boolean', description: 'Allow orbiting and zooming the camera.' },
    { prop: 'mood', type: 'AvatarMood', description: 'Held facial mood: neutral, happy, angry, sad, relaxed, surprised, curious, thinking, playful, attentive, amused, skeptical, delighted, embarrassed or focused. A model without a custom mood shows a reviewed stand-in (curious: lighter surprised; playful, amused, delighted, embarrassed: happy at their own strength; attentive: lighter relaxed) or neutral.' },
    { prop: 'moodIntensity', type: 'number', description: 'Strength of the mood, 0 to 1. Defaults to 1. Mood changes crossfade over 250 ms.' },
    { prop: 'speech', type: 'HTMLMediaElement | null', description: 'Element playing the avatar\'s speech; its loudness and spectrum drive the mouth. The host owns playback. Call `speechTap(element)` once before first play and `resumeSpeech()` from a user gesture.' },
    { prop: 'height', type: 'string', description: 'Stage height as a CSS length. Defaults to 18rem.' },
    { prop: 'onStatusChange', type: '(status: AvatarStageStatus) => void', description: 'empty, loading, ready (with the one-shot clip playing) or error.' },
    { prop: 'onPerformanceEnd', type: '(performance: string) => void', description: 'A performance finished, was announced without motion, or was rejected.' },
    { prop: 'children', type: 'Snippet', description: 'Optional overlay content.' },
  ]
  const usage = `import { AvatarStage, resumeSpeech, speechTap } from '@nebula/tint/avatar'

// Once, when the host creates its speech element; resume on a click.
speechTap(audio)
await resumeSpeech()

<AvatarStage subject="Maya" modelUrl={avatar.url} modelSha256={avatar.sha256}
  clips={catalog.clips} idle="idle" {performance} mood="happy" speech={audio} framing="portrait" />`
</script>

<DocPage
  title="Avatar Stage"
  description="A VRM avatar that loops an idle clip and plays performances such as a wave or a backflip on top, with crossfades. Hosts own the model, the clip catalog and when to perform."
  importPath="@nebula/tint/avatar"
  {usage}
  {api}
  accessibility="The stage is one image named after its subject; the canvas is hidden from assistive technology. Each performance is announced in a polite live region. Once a model shows, the face blinks, glances and lip-syncs, so a Pause motion button is always offered (WCAG 2.2.2). Under reduced motion the avatar holds a rest pose, keeps blinking and eye contact without eye darts, and performances are announced instead of played. Lip sync never replaces captions: hosts show the spoken text. Loading, empty and error states are text."
>
  <div class="demo">
    <div class="fields">
      <TextField id="avatar-doc-model" label="Model URL (.vrm)" value={modelUrl} onValueChange={(next) => { modelUrl = next }} />
      <TextField id="avatar-doc-clips" label="Clip folder URL (.vrma)" value={clipBase} onValueChange={(next) => { clipBase = next }} />
      <TextField id="avatar-doc-speech" label="Speech audio URL" value={speechUrl} onValueChange={(next) => { speechUrl = next }} />
    </div>
    {#if speechUrl}
      <audio bind:this={speech} src={speechUrl} controls onplay={() => void resumeSpeech()}></audio>
    {/if}
    <div class="stages" class:compare={!!compareUrl}>
      <AvatarStage subject="Maya" modelUrl={modelUrl || null} {clips} idle="idle" {performance} {mood} speech={speech ?? null} {framing} {inspection}
        interactive height="22rem" onStatusChange={(next) => { status = next }} onModelInfo={(next) => { info = next; pinned = {}; response = {} }} />
      {#if compareUrl}
        <AvatarStage subject="Comparison" modelUrl={compareUrl} {clips} idle="idle" {performance} {mood} {framing} interactive height="22rem" />
      {/if}
    </div>
    <div class="actions" role="group" aria-label="Perform">
      {#each clipFiles.filter((clip) => clip.kind !== 'idle') as clip (clip.id)}
        <Button size="sm" disabled={status.kind !== 'ready'} onclick={() => perform(clip.id)}>{clip.label}</Button>
      {/each}
    </div>
    <div class="actions" role="group" aria-label="Framing">
      {#each ['full', 'portrait'] as const as option (option)}
        <Button size="sm" variant="ghost" aria-pressed={framing === option} onclick={() => { framing = option }}>{option}</Button>
      {/each}
    </div>
    {#if previewUrl}
      <div class="actions" role="group" aria-label="Preview">
        <Button size="sm" disabled={status.kind !== 'ready'} onclick={() => perform(previewId)}>play the preview clip</Button>
      </div>
    {/if}
    <div class="actions" role="group" aria-label="Mood">
      {#each moods as option (option)}
        <Button size="sm" variant="ghost" aria-pressed={mood === option} onclick={() => { mood = option }}>{option}</Button>
      {/each}
    </div>
    <section class="studio" aria-label="Character Studio">
      <h3>Character Studio</h3>
      <div class="fields">
        <TextField id="avatar-doc-preview" label="Preview clip URL (.vrma)" value={previewUrl} onValueChange={(next) => { previewUrl = next }} />
        <TextField id="avatar-doc-compare" label="Compare with model URL (.vrm)" value={compareUrl} onValueChange={(next) => { compareUrl = next }} />
      </div>
      <div class="toggles">
        <ToggleField id="avatar-doc-wireframe" label="Wireframe" inline checked={wireframe} onCheckedChange={(next) => { wireframe = next }} />
        <ToggleField id="avatar-doc-skeleton" label="Skeleton" inline checked={skeleton} onCheckedChange={(next) => { skeleton = next }} />
        <ToggleField id="avatar-doc-springs" label="Springs and colliders" inline checked={springs} onCheckedChange={(next) => { springs = next }} />
      </div>
      {#if info}
        <p class="summary">{info.expressions.length} expressions · {info.joints} spring joints · {info.colliders} colliders</p>
        {#if info.springGroups.length}
          <div class="sliders" role="group" aria-label="Spring response">
            {#each info.springGroups as group (group)}
              <SliderField id={`avatar-doc-spring-${group}`} label={`${group} response`} min={0.2} max={2} step={0.05}
                value={response[group] ?? 1} onValueChange={(next) => { response = { ...response, [group]: next } }} formatValue={(value) => `${value.toFixed(2)}×`} />
            {/each}
          </div>
        {/if}
        <TextField id="avatar-doc-expression-filter" label="Filter expressions" value={expressionFilter} onValueChange={(next) => { expressionFilter = next }} />
        <div class="sliders expressions" role="group" aria-label="Expressions">
          {#each shownExpressions as name (name)}
            <SliderField id={`avatar-doc-expression-${name}`} label={name} min={0} max={1} step={0.05}
              value={pinned[name] ?? 0} onValueChange={(next) => { pinned = { ...pinned, [name]: next } }} />
          {/each}
        </div>
        <Button size="sm" variant="ghost" onclick={() => { pinned = {} }}>Release pinned expressions</Button>
      {/if}
    </section>
  </div>
</DocPage>

<style>
  .demo { display: grid; gap: var(--tint-space-3); padding: var(--tint-space-4); }
  .fields { display: grid; gap: var(--tint-space-3); grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
  .actions { display: flex; flex-wrap: wrap; gap: var(--tint-space-2); }
  .stages { display: grid; gap: var(--tint-space-3); }
  .stages.compare { grid-template-columns: 1fr 1fr; }
  .studio { display: grid; gap: var(--tint-space-3); }
  .studio h3 { margin: 0; }
  .toggles { display: flex; flex-wrap: wrap; gap: var(--tint-space-4); }
  .sliders { display: grid; gap: var(--tint-space-2); grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); }
  .expressions { max-height: 24rem; overflow: auto; }
  .summary { margin: 0; color: var(--tint-muted); }
</style>
