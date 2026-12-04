<script lang="ts">
  import { Film, Image as ImageIcon, Paperclip, X } from '@lucide/svelte'
  import type { AttachmentSummary } from '../../../core/presentation'
  import Icon from '../icon/Icon.svelte'
  import type { AttachmentPreset } from './types'

  type Props = {
    attachments: readonly AttachmentSummary[]
    onChange: (next: AttachmentSummary[]) => void
    accept?: string
    multiple?: boolean
    maxInlineBytes?: number
    presets?: readonly AttachmentPreset[]
    label?: string
    class?: string
  }

  let {
    attachments,
    onChange,
    accept = 'image/*,video/*',
    multiple = true,
    maxInlineBytes = 2_500_000,
    presets = [],
    label = 'Attachments',
    class: className,
  }: Props = $props()

  let fileInput = $state<HTMLInputElement | null>(null)
  let dragging = $state(false)
  let error = $state<string | null>(null)

  function readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(new Error(`Could not read ${file.name}`))
      reader.readAsDataURL(file)
    })
  }

  async function ingestFiles(fileList: FileList | File[]) {
    error = null
    const files = Array.from(fileList)
    if (files.length === 0) return

    const added: AttachmentSummary[] = []
    for (const file of files) {
      const isImage = file.type.startsWith('image/')
      const isVideo = file.type.startsWith('video/')
      if (!isImage && !isVideo) {
        error = `Unsupported file type: ${file.name} (images and videos only)`
        continue
      }
      const kind: 'image' | 'video' = isVideo ? 'video' : 'image'
      let url: string
      let attribution: string | undefined

      if (file.size <= maxInlineBytes) {
        try {
          url = await readAsDataUrl(file)
          attribution = 'Saved in local browser cache'
        } catch {
          error = `Failed to read ${file.name}`
          continue
        }
      } else {
        url = URL.createObjectURL(file)
        attribution = 'Local session only (exceeds browser cache size limit)'
      }

      added.push({
        id: `att.local.${Date.now()}.${Math.random().toString(36).slice(2, 7)}`,
        kind,
        title: file.name,
        url,
        status: 'ready',
        attribution,
      })
    }

    if (added.length > 0) {
      onChange([...attachments, ...added])
    }
  }

  function handleFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    if (input.files?.length) {
      void ingestFiles(input.files)
    }
    input.value = ''
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    dragging = false
    if (event.dataTransfer?.files.length) {
      void ingestFiles(event.dataTransfer.files)
    }
  }

  function removeAttachment(id: string) {
    onChange(attachments.filter((item) => item.id !== id))
  }

  function addPreset(preset: AttachmentPreset) {
    if (attachments.some((item) => item.id === preset.attachment.id)) return
    onChange([...attachments, preset.attachment])
  }
</script>

<div class={['tint-attachment-picker', className]} data-tint-attachment-picker="">
  <div class="picker-head">
    <span class="picker-label">{label}</span>
    {#if presets.length > 0}
      <div class="preset-row">
        {#each presets as preset (preset.id)}
          {@const added = attachments.some((item) => item.id === preset.attachment.id)}
          <button
            type="button"
            class="preset-chip"
            disabled={added}
            onclick={() => addPreset(preset)}
          >
            + {preset.label}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <input
    bind:this={fileInput}
    type="file"
    {accept}
    {multiple}
    class="sr-only"
    tabindex="-1"
    onchange={handleFileChange}
  />

  <button
    type="button"
    class={['dropzone', dragging && 'is-dragging']}
    onclick={() => fileInput?.click()}
    ondragover={(event) => { event.preventDefault(); dragging = true }}
    ondragleave={() => (dragging = false)}
    ondrop={handleDrop}
  >
    <Icon icon={Paperclip} size="sm" />
    <span>{dragging ? 'Drop image or video here' : 'Add image or video (drop or browse)'}</span>
  </button>

  {#if error}
    <p class="picker-error" role="alert">{error}</p>
  {/if}

  {#if attachments.length > 0}
    <ul class="preview-list" aria-label="Selected attachments">
      {#each attachments as att (att.id)}
        <li class="preview-item">
          <div class="thumb">
            {#if att.kind === 'image'}
              <img src={att.url} alt="" />
            {:else if att.posterUrl}
              <img src={att.posterUrl} alt="" />
              <span class="video-badge" aria-hidden="true"><Icon icon={Film} size="sm" /></span>
            {:else}
              <span class="video-fallback" aria-hidden="true"><Icon icon={Film} size="sm" /></span>
            {/if}
          </div>
          <div class="meta">
            <span class="title" title={att.title}>{att.title}</span>
            <span class="kind">
              <Icon icon={att.kind === 'video' ? Film : ImageIcon} size="sm" />
              {att.kind}
            </span>
          </div>
          <button
            type="button"
            class="remove-btn"
            aria-label={`Remove ${att.title}`}
            onclick={() => removeAttachment(att.id)}
          >
            <Icon icon={X} size="sm" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .tint-attachment-picker {
    display: grid;
    gap: 0.45rem;
  }

  .picker-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
  }

  .picker-label {
    font-size: var(--tint-font-size-xs);
    color: var(--tint-muted);
    font-weight: 500;
  }

  .preset-row {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .preset-chip {
    padding: 0.12rem 0.42rem;
    border: 1px solid var(--tint-border);
    border-radius: 999px;
    background: var(--tint-surface);
    color: var(--tint-muted);
    font: inherit;
    font-size: 0.66rem;
    cursor: pointer;
  }

  .preset-chip:hover:not(:disabled) {
    border-color: var(--tint-accent);
    color: var(--tint-accent);
  }

  .preset-chip:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .dropzone {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    width: 100%;
    padding: 0.6rem 0.75rem;
    border: 1px dashed var(--tint-border-strong);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
    color: var(--tint-muted);
    font: inherit;
    font-size: var(--tint-font-size-xs);
    cursor: pointer;
    transition: border-color var(--tint-motion-fast) var(--tint-ease), background-color var(--tint-motion-fast) var(--tint-ease), color var(--tint-motion-fast) var(--tint-ease);
  }

  .dropzone:hover,
  .dropzone.is-dragging {
    border-color: var(--tint-accent);
    background: var(--tint-accent-soft);
    color: var(--tint-accent);
  }

  .picker-error {
    margin: 0;
    font-size: 0.7rem;
    color: var(--tint-danger-ink);
  }

  .preview-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 0.35rem;
  }

  .preview-item {
    display: grid;
    grid-template-columns: 2.5rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.5rem;
    padding: 0.3rem 0.4rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
  }

  .thumb {
    position: relative;
    width: 2.5rem;
    height: 2rem;
    border-radius: 0.25rem;
    overflow: hidden;
    background: var(--tint-bg);
    display: grid;
    place-items: center;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .video-badge {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
  }

  .video-fallback {
    color: var(--tint-muted);
  }

  .meta {
    display: grid;
    min-width: 0;
  }

  .title {
    font-size: 0.72rem;
    font-weight: 500;
    color: var(--tint-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kind {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    font-size: 0.66rem;
    color: var(--tint-muted);
  }

  .remove-btn {
    display: inline-grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border: 0;
    border-radius: var(--tint-radius-sm);
    background: transparent;
    color: var(--tint-muted);
    cursor: pointer;
  }

  .remove-btn:hover {
    background: var(--tint-danger-soft);
    color: var(--tint-danger-ink);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
