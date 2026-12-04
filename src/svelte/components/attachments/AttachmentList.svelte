<script lang="ts">
  import { Play } from '@lucide/svelte'
  import type { AttachmentSummary } from '../../../core/presentation'
  import Dialog from '../dialog/Dialog.svelte'
  import Icon from '../icon/Icon.svelte'

  type Props = {
    attachments: readonly AttachmentSummary[]
    class?: string
  }

  let { attachments, class: className }: Props = $props()

  let playingVideoId = $state<string | null>(null)
  let lightbox = $state<AttachmentSummary | null>(null)

  $effect(() => {
    // Reset playback when attachment list changes
    void attachments
    playingVideoId = null
  })
</script>

{#if attachments.length > 0}
  <div class={['tint-attachment-list', className]} data-tint-attachment-list="">
    {#each attachments as att (att.id)}
      <figure class="attachment-card">
        <div class="att-head">
          <strong title={att.title}>{att.title}</strong>
          <span class="pill" data-pending={att.status === 'pending_ingestion' || undefined}>
            {att.status === 'pending_ingestion' ? 'Pending import' : att.kind}
          </span>
        </div>

        {#if att.kind === 'video'}
          {#if playingVideoId === att.id || !att.posterUrl}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video
              src={att.url}
              poster={att.posterUrl}
              controls
              autoplay={playingVideoId === att.id}
              playsinline
              class="media"
            ></video>
          {:else}
            <button type="button" class="play-poster" onclick={() => (playingVideoId = att.id)}>
              <img src={att.posterUrl} alt={att.title} class="media" />
              <span class="play-label">
                <Icon icon={Play} size="sm" />
                <span>Play clip</span>
              </span>
            </button>
          {/if}
        {:else}
          <button type="button" class="image-trigger" aria-label={`Expand ${att.title}`} onclick={() => (lightbox = att)}>
            <img src={att.url} alt={att.title} class="media" />
          </button>
        {/if}

        {#if att.attribution}
          <figcaption class="att-caption">{att.attribution}</figcaption>
        {/if}
      </figure>
    {/each}
  </div>
{/if}

<Dialog open={Boolean(lightbox)} title={lightbox?.title ?? 'Image preview'} onOpenChange={(open) => { if (!open) lightbox = null }}>
  {#if lightbox}<img src={lightbox.url} alt={lightbox.title} class="lightbox-img" />{/if}
</Dialog>

<style>
  .tint-attachment-list {
    display: grid;
    gap: 0.6rem;
  }

  .attachment-card {
    margin: 0;
    display: grid;
    gap: 0.4rem;
    padding: 0.55rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
  }

  .att-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    font-size: var(--tint-font-size-xs);
  }

  .att-head strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pill {
    flex-shrink: 0;
    padding: 0.1rem 0.42rem;
    border: 1px solid var(--tint-border);
    border-radius: 999px;
    background: var(--tint-panel);
    color: var(--tint-muted);
    font-size: 0.66rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .pill[data-pending] {
    border-color: var(--tint-warning);
    color: var(--tint-warning-ink);
  }

  .image-trigger,
  .play-poster {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 0.3rem;
    overflow: hidden;
    background: var(--tint-bg);
    cursor: pointer;
  }

  .media {
    display: block;
    width: 100%;
    max-height: 13rem;
    object-fit: cover;
    border-radius: 0.3rem;
    background: var(--tint-chrome);
  }

  .play-label {
    position: absolute;
    inset: auto auto 0.5rem 0.5rem;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.3rem 0.65rem;
    border-radius: 999px;
    background: var(--tint-chrome);
    color: var(--tint-chrome-ink);
    font-size: 0.72rem;
    font-weight: 600;
  }

  .att-caption {
    font-size: 0.68rem;
    color: var(--tint-muted);
  }

  .lightbox-img {
    display: block;
    max-width: 100%;
    margin-inline: auto;
    max-height: 70dvh;
    border-radius: var(--tint-radius-md);
    box-shadow: 0 20px 60px var(--tint-shadow-color);
  }
</style>
