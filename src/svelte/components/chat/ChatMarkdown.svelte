<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'
  import { renderChatMarkdown } from '../../../core/chat'

  let { markdown, class: className, ...rest }: HTMLAttributes<HTMLDivElement> & { markdown: string } = $props()
</script>

<div {...rest} class={['markdown min-w-0 break-words text-[0.9375rem] leading-7', className]}>
  {@html renderChatMarkdown(markdown)}
</div>

<style>
  .markdown :global(p) { margin: .5rem 0; }
  .markdown :global(p:first-child) { margin-top: 0; }
  .markdown :global(p:last-child) { margin-bottom: 0; }
  .markdown :global(a) { color: var(--tint-accent); text-decoration: underline; }
  .markdown :global(blockquote) { padding-left: 1rem; border-left: 2px solid var(--tint-border); }
  .markdown :global(code) { padding: .125rem .25rem; border-radius: .25rem; background: var(--tint-surface); }
  .markdown :global(pre) { overflow-x: auto; }
  .markdown :global(table) { width: 100%; margin: .75rem 0; border-collapse: collapse; }
  .markdown :global(th), .markdown :global(td) { padding: .5rem; border: 1px solid var(--tint-border); }
  .markdown :global(ul), .markdown :global(ol) { margin: .5rem 0; padding-left: 1.25rem; }
</style>
