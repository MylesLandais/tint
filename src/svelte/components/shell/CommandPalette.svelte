<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements'
  import { filterCommands, nextCommandIndex, commandOptionId } from '../../../core/shell/navigation'
  import CommandMenu from './CommandMenu.svelte'
  import type { CommandPaletteItem } from './types'

  type Props = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
    open: boolean
    onOpenChange: (open: boolean) => void
    query: string
    onQueryChange: (query: string) => void
    items: readonly CommandPaletteItem[]
    onSelect?: (id: string) => void
    label?: string
    placeholder?: string
    emptyText?: string | Snippet
    inputProps?: Omit<HTMLInputAttributes, 'value' | 'oninput' | 'children'>
  }
  let { open, onOpenChange, query, onQueryChange, items, onSelect,
    label = 'Command palette', placeholder = 'Type a command…', emptyText = 'No commands found.',
    inputProps, class: className, ...rest }: Props = $props()
  const listId = $props.id()
  let input = $state<HTMLInputElement | null>(null)
  let dialog = $state<HTMLDivElement | null>(null)
  // Keep an explicit selection when asynchronous results arrive above it.
  let activeId = $state<string>()
  let filtered = $derived(filterCommands(items, query))
  let activeIndex = $derived.by(() => {
    const index = filtered.findIndex(item => item.id === activeId && !item.disabled)
    return index >= 0 ? index : nextCommandIndex(filtered, -1, 'Home')
  })

  function choose(item: CommandPaletteItem) {
    if (item.disabled) return
    onSelect?.(item.id)
    onOpenChange(false)
  }

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape') { event.preventDefault(); onOpenChange(false); return }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      activeId = filtered[nextCommandIndex(filtered, activeIndex, event.key)]?.id
      return
    }
    if (event.key === 'Enter' && filtered[activeIndex]) {
      event.preventDefault()
      choose(filtered[activeIndex])
    }
  }

  function trapTab(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); onOpenChange(false); return }
    if (event.key !== 'Tab') return
    const focusable = [...(dialog?.querySelectorAll<HTMLElement>('input,button:not([disabled]),[tabindex]:not([tabindex="-1"])') ?? [])]
    if (!focusable.length) return
    const index = focusable.indexOf(document.activeElement as HTMLElement)
    if (event.shiftKey && index <= 0) { event.preventDefault(); focusable[focusable.length - 1].focus() }
    else if (!event.shiftKey && index === focusable.length - 1) { event.preventDefault(); focusable[0].focus() }
  }

  $effect(() => {
    if (!open) { activeId = undefined; return }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    queueMicrotask(() => input?.focus())
    return () => queueMicrotask(() => previous?.focus())
  })
</script>

{#if open}
  <div {...rest} data-tint-command-palette class={['fixed inset-0 z-[var(--tint-layer-command)] flex items-start justify-center p-4 pt-[15vh]', className]}>
    <button type="button" tabindex="-1" aria-label={`Close ${label}`} onclick={() => onOpenChange(false)}
      data-tint-command-palette-backdrop class="absolute inset-0 bg-tint-ink/30"></button>
    <div bind:this={dialog} role="dialog" aria-modal="true" aria-label={label} tabindex="-1" onkeydown={trapTab}
      class="relative w-full max-w-lg overflow-hidden rounded-xl border border-tint-border bg-tint-panel shadow-xl">
      <div class="flex items-center gap-2 border-b border-tint-border px-4 py-3">
        <span aria-hidden="true" class="text-tint-muted">⌕</span>
        <input {...inputProps} bind:this={input} role="combobox" aria-label={inputProps?.['aria-label'] ?? label} aria-expanded="true" aria-controls={listId}
          aria-activedescendant={activeIndex >= 0 ? commandOptionId(listId, filtered[activeIndex]!.id) : undefined}
          value={query} oninput={(event) => { activeId = undefined; onQueryChange(event.currentTarget.value) }} onkeydown={keydown}
          {placeholder} class={['tint-command-palette-input w-full bg-transparent text-sm placeholder:text-tint-muted', inputProps?.class]} />
      </div>
      <CommandMenu id={listId} items={filtered} query="" {label} {emptyText} grouped={false} icon={false}
        activeId={filtered[activeIndex]?.id} onActiveChange={(id) => { activeId = id }}
        onSelect={(id) => { const item = filtered.find((item) => item.id === id); if (item) choose(item) }}
        class="rounded-none border-0 shadow-none" />
    </div>
  </div>
{/if}

<style>
  .tint-command-palette-input:focus-visible {
    outline: var(--tint-focus-width) solid var(--tint-focus);
    outline-offset: var(--tint-focus-offset);
  }
</style>
