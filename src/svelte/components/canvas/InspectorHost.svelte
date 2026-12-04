<script lang="ts">
  import type {
    CapabilityMap,
    EntityDetail,
    ObjectiveProgress,
    ProgressState,
    SpatialRef,
  } from '../../../core/presentation'
  import { AttachmentList } from '../attachments'

  type Props = {
    spatialRef?: SpatialRef
    entity: EntityDetail | null
    capabilities: CapabilityMap
    frameLabel?: string
    onClose?: () => void
    onRemoveAnchor?: (anchorId: string, expectedRevision: string) => void
    onRemoveDrawing?: (drawingId: string, expectedRevision: string) => void
    onSetProgress?: (progress: ObjectiveProgress, nextState: ProgressState) => void
  }

  let {
    spatialRef,
    entity,
    capabilities,
    frameLabel,
    onClose,
    onRemoveAnchor,
    onRemoveDrawing,
    onSetProgress,
  }: Props = $props()

  const states: readonly ProgressState[] = ['planned', 'active', 'blocked', 'done']
</script>

<aside class="inspector" aria-label="Selected item inspector">
  {#if !entity}
    <div class="empty">
      <p class="eyebrow">Inspector</p>
      <p>Select a place, post, objective, or drawing on the canvas to inspect its canonical record and provenance.</p>
    </div>
  {:else}
    <header class="head">
      <div>
        <span class="kind">{entity.kind.replace('_', ' ')}</span>
        <h3>{entity.title}</h3>
        {#if entity.subtitle}<p class="sub">{entity.subtitle}</p>{/if}
      </div>
      {#if onClose}
        <button type="button" class="close-btn" aria-label="Close inspector" onclick={onClose}>×</button>
      {/if}
    </header>

    <div class="body">
      {#if entity.provenance}
        <div class="provenance" data-status={entity.provenance.verification ?? entity.provenance.status ?? entity.provenance.origin}>
          <span>Origin: <strong>{entity.provenance.origin}</strong></span>
          {#if entity.provenance.nameStatus === 'unknown'}
            <span>Status: <strong>Name unknown · source unconfirmed</strong></span>
          {:else if entity.provenance.verification === 'unconfirmed'}
            <span>Status: <strong>Unconfirmed source record</strong></span>
          {:else if entity.provenance.verification === 'source_reported'}
            <span>Status: <strong>Source-reported place</strong></span>
          {:else if entity.provenance.status}
            <span>Status: <strong>{entity.provenance.status}</strong></span>
          {/if}
          {#if entity.provenance.upstreamId}<span>Source ID: <code>{entity.provenance.upstreamId}</code> · <code>{entity.id}</code></span>{/if}
          {#if entity.tags && entity.tags.length > 0}<span>Tags: <code>{entity.tags.join(', ')}</code></span>{/if}
          {#if entity.provenance.attribution}<small>{entity.provenance.attribution}</small>{/if}
        </div>
      {/if}

      {#if entity.gamePosition}
        <div class="box">
          <strong>Game coordinates{frameLabel ? ` (${frameLabel})` : ''}</strong>
          <code data-game-x={entity.gamePosition[0]}>x: {entity.gamePosition[0]}</code>
          <code data-game-y={entity.gamePosition[1]}>y: {entity.gamePosition[1]}</code>
        </div>
      {/if}

      {#if entity.body}
        <p class="copy">{entity.body}</p>
      {/if}

      {#if entity.realWorldCounterpart}
        <div class="box">
          <strong>Real-world counterpart (separate from game XY)</strong>
          <p>{entity.realWorldCounterpart.name}</p>
          {#if entity.realWorldCounterpart.latitude !== undefined}
            <code>{entity.realWorldCounterpart.latitude.toFixed(4)}, {entity.realWorldCounterpart.longitude?.toFixed(4)}</code>
          {/if}
        </div>
      {/if}

      {#if entity.attachments && entity.attachments.length > 0}
        <section class="section">
          <h4>Attachments ({entity.attachments.length})</h4>
          <AttachmentList attachments={entity.attachments} />
        </section>
      {/if}

      {#if entity.progress && entity.progress.length > 0}
        <section class="section">
          <h4>Objective Progress</h4>
          {#each entity.progress as prog (`${prog.ownerRef.kind}:${prog.ownerRef.id}`)}
            <div class="progress-card">
              <div class="prog-head">
                <strong>{prog.ownerRef.label}</strong>
                <span class="pill">{prog.state}</span>
              </div>
              <div class="state-row" role="group" aria-label={`Progress for ${prog.ownerRef.label}`}>
                {#each states as st (st)}
                  <button
                    type="button"
                    class="state-btn"
                    aria-pressed={prog.state === st}
                    disabled={!capabilities.setObjectiveProgress}
                    onclick={() => onSetProgress?.(prog, st)}
                  >
                    {st}
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </section>
      {/if}

      {#if entity.comments && entity.comments.length > 0}
        <section class="section">
          <h4>Thread ({entity.comments.length})</h4>
          <ul class="comments">
            {#each entity.comments as comment (comment.id)}
              <li>
                <strong>{comment.authorName}</strong>
                <p>{comment.body}</p>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if entity.relatedAnchors && entity.relatedAnchors.length > 0}
        <section class="section">
          <h4>Spatial Anchors ({entity.relatedAnchors.length})</h4>
          {#each entity.relatedAnchors as anchor (anchor.anchorId)}
            <div class="anchor-row">
              <code>
                {anchor.geometry.kind === 'point'
                  ? `(${Math.round(anchor.geometry.position[0])}, ${Math.round(anchor.geometry.position[1])})`
                  : anchor.geometry.kind}
                · {anchor.frameRef.id}
              </code>
              {#if capabilities.removeAnchor && onRemoveAnchor && spatialRef?.kind === 'anchor' && spatialRef.anchorId === anchor.anchorId}
                <button
                  type="button"
                  class="danger-btn"
                  onclick={() => onRemoveAnchor(anchor.anchorId, spatialRef.revision)}
                >
                  Remove pin (keep post)
                </button>
              {/if}
            </div>
          {/each}
        </section>
      {/if}

      {#if spatialRef?.kind === 'drawing' && capabilities.draw && onRemoveDrawing}
        <button type="button" class="danger-btn" onclick={() => onRemoveDrawing(spatialRef.drawingId, spatialRef.revision)}>
          Delete drawing
        </button>
      {/if}

      {#if entity.rawSource}
        <details class="raw">
          <summary>Raw upstream source record</summary>
          <pre>{JSON.stringify(entity.rawSource, null, 2)}</pre>
        </details>
      {/if}
    </div>
  {/if}
</aside>

<style>
  .inspector {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    border-left: 1px solid var(--tint-border);
    background: var(--tint-panel);
    color: var(--tint-ink);
  }
  .empty {
    padding: 1.25rem;
    color: var(--tint-muted);
    font-size: var(--tint-font-size-sm);
    line-height: 1.5;
  }
  .eyebrow {
    margin: 0 0 0.4rem;
    color: var(--tint-accent);
    font-size: var(--tint-font-size-xs);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.85rem 1rem;
    border-bottom: 1px solid var(--tint-border);
  }
  .kind {
    display: inline-block;
    color: var(--tint-accent);
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  h3 {
    margin: 0.15rem 0 0;
    font-size: 1rem;
    line-height: 1.3;
  }
  .sub {
    margin: 0.2rem 0 0;
    color: var(--tint-muted);
    font-size: var(--tint-font-size-xs);
  }
  .close-btn {
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
    color: var(--tint-ink);
    width: 1.75rem;
    height: 1.75rem;
    cursor: pointer;
    font: inherit;
  }
  .body {
    overflow-y: auto;
    padding: 0.9rem 1rem;
    display: grid;
    align-content: start;
    gap: 0.9rem;
    font-size: var(--tint-font-size-xs);
  }
  .provenance {
    display: grid;
    gap: 0.2rem;
    padding: 0.55rem 0.7rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
    color: var(--tint-muted);
  }
  .provenance[data-status='unconfirmed'],
  .provenance[data-status='unknown'] {
    border-style: dashed;
    border-color: var(--tint-warning);
  }
  .provenance strong {
    color: var(--tint-ink);
  }
  .copy {
    margin: 0;
    font-size: 0.84rem;
    line-height: 1.5;
  }
  .box {
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
    display: grid;
    gap: 0.2rem;
  }
  .box p {
    margin: 0;
    color: var(--tint-muted);
  }
  .section {
    display: grid;
    gap: 0.5rem;
  }
  h4 {
    margin: 0;
    font-size: 0.74rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--tint-muted);
  }
  .prog-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .pill {
    padding: 0.1rem 0.4rem;
    border-radius: var(--tint-radius-full);
    background: var(--tint-accent-soft);
    color: var(--tint-accent);
    font-size: 0.66rem;
    font-weight: 600;
  }
  .progress-card {
    display: grid;
    gap: 0.45rem;
    padding: 0.6rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-md);
    background: var(--tint-surface);
  }
  .state-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .state-btn {
    padding: 0.2rem 0.5rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-panel);
    color: var(--tint-ink);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .state-btn[aria-pressed='true'] {
    border-color: var(--tint-accent);
    background: var(--tint-accent);
    color: var(--tint-on-accent);
  }
  .state-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .comments {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 0.45rem;
  }
  .comments li {
    padding: 0.5rem 0.65rem;
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
  }
  .comments p {
    margin: 0.2rem 0 0;
    color: var(--tint-muted);
  }
  .anchor-row {
    display: grid;
    gap: 0.4rem;
    padding: 0.5rem;
    border: 1px solid var(--tint-border);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-surface);
  }
  .danger-btn {
    justify-self: start;
    padding: 0.3rem 0.6rem;
    border: 1px solid var(--tint-danger);
    border-radius: var(--tint-radius-sm);
    background: var(--tint-danger-soft);
    color: var(--tint-danger-ink);
    font: inherit;
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
  }
  .raw pre {
    margin: 0.4rem 0 0;
    padding: 0.6rem;
    overflow-x: auto;
    border-radius: var(--tint-radius-sm);
    background: var(--tint-code);
    color: var(--tint-code-ink);
    font-size: 0.7rem;
  }
  small {
    color: var(--tint-muted);
    line-height: 1.4;
  }
  button:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: var(--tint-focus-offset);
  }
</style>
