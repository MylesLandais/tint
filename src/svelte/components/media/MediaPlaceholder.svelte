<script lang="ts">
  let { class: className, label }: { class?: string; label?: string } = $props()
</script>

<div aria-hidden="true" class={['tint-media-placeholder', className].filter(Boolean).join(' ')} data-labelled={label ? '' : undefined}>
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="14" stroke="currentColor" stroke-width="2" />
    <circle cx="24" cy="24" r="5" fill="currentColor" />
  </svg>
  {#if label}<span class="label">{label}</span>{/if}
</div>

<style>
  .tint-media-placeholder { display: grid; width: 100%; height: 100%; place-items: center; align-content: center; gap: var(--tint-space-1); background: var(--tint-surface); color: var(--tint-border-strong); }
  svg { width: 1.5rem; height: 1.5rem; }
  .label { max-width: 90%; overflow: hidden; color: var(--tint-muted); font-size: var(--tint-font-size-xs); text-overflow: ellipsis; white-space: nowrap; }
</style>
