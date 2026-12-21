<script lang="ts">
  import type { ActionDescriptor } from '../../../core/interaction/actions'
  import Button from '../button/Button.svelte'

  let { actions, onAction }: { actions: readonly ActionDescriptor[]; onAction?: (id: string) => void } = $props()
  const id = $props.id()
  let reasons = $derived(actions.filter((action) => action.disabled && action.disabledReason))
</script>

{#if actions.length}
  <div class="actions">
    {#each actions as action (action.id)}
      <Button size="sm" variant={action.emphasis === 'primary' ? 'primary' : 'secondary'} disabled={action.disabled}
        aria-describedby={action.disabled && action.disabledReason ? `${id}-${action.id}` : undefined}
        onclick={() => onAction?.(action.id)}>{action.label}</Button>
    {/each}
  </div>
  {#each reasons as action (action.id)}<p id={`${id}-${action.id}`} class="reason">{action.label}: {action.disabledReason}</p>{/each}
{/if}

<style>
  .actions { display: flex; flex-wrap: wrap; gap: var(--tint-space-2); }
  .reason { margin: 0; color: var(--tint-muted); font-size: var(--tint-font-size-xs); }
</style>
