<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import { FileText } from '@lucide/svelte'
  import { safeHref, stripBidi, type ChatDocumentData } from '../../../core/chat'
  import { createChatClipboard, type ChatCopyState } from '../../../core/chat/clipboard'
  import Button from '../button/Button.svelte'
  import ChatMarkdown from './ChatMarkdown.svelte'

  let { document, onOpen, class: className, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'children'> & {
    document: ChatDocumentData
    onOpen?: () => void
  } = $props()
  const readerId = $props.id()
  let expanded = $state(false)
  let copyState = $state<ChatCopyState>('idle')
  const href = $derived(safeHref(document.href))
  const source = $derived(safeHref(document.source?.url))
  const clipboard = createChatClipboard(
    () => href ? { identity: href, text: new URL(href, window.location.href).href } : null,
    (text) => navigator.clipboard.writeText(text),
    (state) => { copyState = state },
  )
  $effect(() => { void href; clipboard.invalidate() })
  onDestroy(clipboard.dispose)

  function toggleReader() {
    expanded = !expanded
    if (expanded && document.markdown === undefined) onOpen?.()
  }
</script>

<section {...rest} data-chat-part="artifact" data-kind="document" data-status={document.status}
  class={['min-w-0 rounded-xl border border-tint-border bg-tint-panel', className]}>
  <div class="flex items-start gap-3 p-3">
    <FileText size={18} aria-hidden="true" />
    <div class="min-w-0 flex-1">
      <h4 class="m-0 break-words text-sm font-semibold">{stripBidi(document.title)}</h4>
      <p class="m-0 text-xs text-tint-muted">Document</p>
      {#if document.summary}<p class="mb-0 mt-2 break-words text-sm">{stripBidi(document.summary)}</p>{/if}
      <div class="mt-2 flex flex-wrap items-center gap-2">
        {#if document.markdown !== undefined || onOpen}
          <Button size="sm" variant="secondary" aria-expanded={expanded} aria-controls={readerId} onclick={toggleReader}>
            {expanded ? 'Close document' : 'Open document'}
          </Button>
        {:else if href}
          <a href={href} class="text-sm text-tint-accent underline">Open document</a>
        {/if}
        {#if href}
          <Button size="sm" variant="ghost" disabled={copyState === 'pending'} onclick={() => void clipboard.copy()}>
            {copyState === 'copied' ? 'Copied' : 'Copy link'}
          </Button>
        {/if}
        {#if source}
          <a href={source} target="_blank" rel="noopener noreferrer" class="text-sm text-tint-accent underline">
            {stripBidi(document.source?.title ?? 'Source')}
          </a>
        {/if}
      </div>
      {#if copyState === 'failed'}<p role="status" class="text-xs text-tint-danger-ink">Unable to copy the link.</p>{/if}
    </div>
  </div>
  <div id={readerId} hidden={!expanded} class="border-t border-tint-border p-3">
    {#if expanded}
      {#if document.markdown !== undefined}
        <ChatMarkdown markdown={document.markdown} class="document-reader overflow-x-auto" />
      {:else if document.status === 'error'}
        <p role="alert" class="text-sm text-tint-danger-ink">Could not load the document.</p>
        {#if onOpen}<Button size="sm" variant="secondary" onclick={onOpen}>Retry</Button>{/if}
      {:else}
        <p role="status" class="text-sm text-tint-muted">Loading document…</p>
      {/if}
    {/if}
  </div>
</section>

<style>
  a:focus-visible { outline: 2px solid var(--tint-accent); outline-offset: 2px; }
  :global(.document-reader) :global(h1) { font-size: 1.4rem; font-weight: 650; margin: 0 0 .75rem; }
  :global(.document-reader) :global(h2) { font-size: 1.1rem; font-weight: 650; margin: 1rem 0 .5rem; }
</style>
