<script lang="ts">
  import type { LucideIcon } from '@lucide/svelte'
  import Icon from '../icon/Icon.svelte'

  type Props = {
    /** Bind the action for focus return after closing a panel. */
    element?: HTMLButtonElement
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
    /** Keep focus on an active editor when clicking a tool. */
    preserveFocus?: boolean
    disabled?: boolean
    class?: string
    onPress?: () => void
  }

  let {
    element = $bindable(),
    label,
    icon,
    text,
    badge,
    pressed,
    expanded,
    controls,
    shortcut,
    preserveFocus = true,
    disabled = false,
    class: className,
    onPress,
  }: Props = $props()
</script>

<button
  bind:this={element}
  type="button"
  aria-label={label}
  title={shortcut ? `${label} (${shortcut})` : label}
  aria-keyshortcuts={shortcut}
  aria-controls={controls}
  aria-pressed={pressed}
  aria-expanded={expanded}
  {disabled}
  class={['toolbar-action', Boolean(text) && 'has-text', className]}
  onmousedown={(event) => { if (preserveFocus) event.preventDefault() }}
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
    min-width: var(--tint-toolbar-target);
    height: var(--tint-toolbar-target);
    align-items: center;
    justify-content: center;
    gap: var(--tint-space-1);
    border: 0;
    border-radius: var(--tint-radius-sm);
    background: transparent;
    padding: 0 var(--tint-space-1);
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
    padding: 0 var(--tint-space-2);
  }

  /* A saved view name can be longer than the entire pane. */
  :global([data-tint-floating-toolbar][data-appearance='inline']) .toolbar-action.has-text {
    max-width: 100%;
    min-height: var(--tint-toolbar-target);
    height: auto;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .toolbar-action.has-text[aria-pressed='true'] .action-text {
    text-decoration: underline;
    text-underline-offset: var(--tint-space-1);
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
    font-size: var(--tint-font-size-xs);
    font-variant-numeric: tabular-nums;
    opacity: 0.85;
  }
</style>
