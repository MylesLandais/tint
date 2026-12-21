<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'
  import { automationRunSummary, stripBidi, type ChatAutomationRunPart, type ChatAutomationStepStatus } from '../../../core/chat'
  import Badge from '../badge/Badge.svelte'
  import ChatPartActions from './ChatPartActions.svelte'

  let { part, onAction, class: className, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'children' | 'part'> & {
    part: ChatAutomationRunPart
    onAction?: (id: string) => void
  } = $props()
  const words: Record<ChatAutomationStepStatus, string> = {
    queued: 'Queued', waiting: 'Waiting', running: 'Running', succeeded: 'Done', failed: 'Failed', cancelled: 'Cancelled',
  }
  const tone = (status: ChatAutomationStepStatus) =>
    status === 'succeeded' ? 'success' : status === 'failed' ? 'danger' : status === 'running' ? 'accent' : status === 'waiting' ? 'warning' : 'neutral'
  let title = $derived(stripBidi(part.title))
</script>

<section {...rest} data-chat-part="automation-run" data-status={part.runStatus} aria-label={title} class={['run', className]}>
  <header><h4>{title}</h4><Badge tone={tone(part.runStatus)}>{words[part.runStatus]}</Badge></header>
  <p class="summary" role="status">{automationRunSummary(part.steps)}</p>
  {#if part.error}<p class="error" role="alert">{stripBidi(part.error)}</p>{/if}
  <details>
    <summary>Steps</summary>
    <ol>
      {#each part.steps as step (step.id)}
        <li data-status={step.status}>
          <span class="name">{stripBidi(step.label)}{#if step.detail}<small>{stripBidi(step.detail)}</small>{/if}</span>
          <span class="state">{step.reused ? 'Reused' : words[step.status]}{#if step.durationMs !== undefined && !step.reused} · {(step.durationMs / 1000).toFixed(1)} s{/if}</span>
        </li>
      {/each}
    </ol>
  </details>
  <ChatPartActions actions={part.actions ?? []} {onAction} />
</section>

<style>
  .run { display: grid; min-width: 0; gap: var(--tint-space-2); padding: var(--tint-space-3); border: 1px solid var(--tint-border); border-radius: var(--tint-radius-lg); background: var(--tint-panel); }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--tint-space-2); }
  h4 { min-width: 0; margin: 0; overflow-wrap: anywhere; font-size: var(--tint-font-size-sm); font-weight: 600; }
  .summary { margin: 0; color: var(--tint-muted); font-size: var(--tint-font-size-sm); }
  .error { margin: 0; color: var(--tint-danger-ink); font-size: var(--tint-font-size-sm); overflow-wrap: anywhere; }
  summary { width: fit-content; color: var(--tint-muted); font-size: var(--tint-font-size-xs); cursor: pointer; }
  summary:focus-visible { outline: var(--tint-focus-width) solid var(--tint-focus); outline-offset: var(--tint-focus-offset); }
  ol { display: grid; gap: var(--tint-space-2); margin: var(--tint-space-2) 0 0; padding: 0; list-style: none; }
  li { display: flex; align-items: baseline; justify-content: space-between; gap: var(--tint-space-3); font-size: var(--tint-font-size-sm); }
  .name { min-width: 0; overflow-wrap: anywhere; }
  .name small { display: block; color: var(--tint-muted); font-size: var(--tint-font-size-xs); }
  .state { flex: none; color: var(--tint-muted); font-size: var(--tint-font-size-xs); font-variant-numeric: tabular-nums; }
  li[data-status='failed'] .state { color: var(--tint-danger-ink); }
</style>
