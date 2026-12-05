<script lang="ts">
  import type { LucideIcon } from '@lucide/svelte'
  import Icon from '../icon/Icon.svelte'

  type Props = {
    label: string
    icon?: LucideIcon
    text?: string
    badge?: string | number
    pressed?: boolean
    expanded?: boolean
    /** The element this action shows, such as a tool's settings panel. */
    controls?: string
    /** A key that also triggers the action, announced and shown in the tooltip. */
    shortcut?: string
    disabled?: boolean
    class?: string
    onPress?: () => void
  }

  let {
    label,
    icon,
    text,
    badge,
    pressed,
    expanded,
    controls,
    shortcut,
    disabled = false,
    class: className,
    onPress,
  }: Props = $props()
</script>

<button
  type="button"
  aria-label={label}
  title={shortcut ? `${label} (${shortcut})` : label}
  aria-keyshortcuts={shortcut}
  aria-controls={controls}
  aria-pressed={pressed}
  aria-expanded={expanded}
  {disabled}
  class={['toolbar-action', Boolean(text) && 'has-text', className]}
  onmousedown={(event) => event.preventDefault()}
  onclick={() => onPress?.()}
>
  {#if icon}
    <Icon {icon} size="sm" />
  {/if}
  {#if text}
    <span class="action-text">{text}</span>
  {/if}
  {#if badge !== undefined && badge !== ''}
    <span class="action-badge">{badge}</span>
  {/if}
</button>

<style>
  .toolbar-action {
    display: inline-flex;
    min-width: 2rem;
    height: 2rem;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    border: 0;
    border-radius: var(--tint-radius-sm);
    background: transparent;
    padding: 0 0.35rem;
    color: var(--tint-muted);
    cursor: pointer;
    font: inherit;
    font-size: var(--tint-font-size-xs);
    font-weight: 500;
    white-space: nowrap;
    transition:
      background-color var(--tint-motion-fast) var(--tint-ease),
      color var(--tint-motion-fast) var(--tint-ease);
  }

  .toolbar-action.has-text {
    padding: 0 0.55rem;
  }

  .toolbar-action:hover:not(:disabled) {
    background: var(--tint-surface);
    color: var(--tint-ink);
  }

  .toolbar-action[aria-pressed='true'],
  .toolbar-action[aria-expanded='true'] {
    background: var(--tint-accent-soft);
    color: var(--tint-accent);
  }

  .toolbar-action:disabled {
    opacity: 0.38;
    cursor: not-allowed;
  }

  .toolbar-action:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: var(--tint-focus-offset);
  }

  .action-badge {
    font-size: 0.68rem;
    font-variant-numeric: tabular-nums;
    opacity: 0.85;
  }
</style>
