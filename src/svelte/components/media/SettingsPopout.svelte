<script lang="ts">
  import { tick, type Snippet } from 'svelte'
  import { Check, Search, X } from '@lucide/svelte'
  import { filterSettings, groupSettings, type SettingsItem } from '../../../core/media/settings'
  import Icon from '../icon/Icon.svelte'
  import Popover from '../popover/Popover.svelte'
  import type { PopoverTriggerProps } from '../popover/types'

  type Props = {
    compact?: boolean
    isOpen: boolean
    onOpenChange: (open: boolean) => void
    items: readonly SettingsItem[]
    /** The selected item, or one selected item per group. */
    value?: string | readonly string[]
    onSelect?: (id: string) => void
    label?: string
    placeholder?: string
    footer?: string | Snippet
    emptySearchText?: string | Snippet
    onQueryChange?: (query: string) => void
    trigger?: Snippet<[PopoverTriggerProps]>
    class?: string
  }
  let {
    compact = false, isOpen, onOpenChange, items, value, onSelect,
    label = 'Settings', placeholder = 'Search settings…', footer,
    emptySearchText = 'No results', onQueryChange, trigger, class: className,
  }: Props = $props()
  const listId = $props.id()
  let triggerHolder = $state<HTMLSpanElement>()
  let query = $state('')
  let activeIndex = $state(0)
  let wasOpen = false
  let filtered = $derived(filterSettings(items, query))
  let groups = $derived(groupSettings(filtered))
  let selected = $derived(new Set(typeof value === 'string' ? [value] : value))
  let flat = $derived(groups.flatMap((group) => group.items))

  $effect(() => {
    if (isOpen && !wasOpen) {
      query = ''
      activeIndex = Math.max(0, flat.findIndex((item) => selected.has(item.id)))
      wasOpen = true
    } else if (!isOpen) {
      wasOpen = false
      query = ''
      activeIndex = 0
    }
  })

  function closeAndFocus() {
    onOpenChange(false)
    void tick().then(() => triggerHolder?.querySelector<HTMLElement>('[data-tint-trigger]')?.focus())
  }

  function select(id: string) {
    onSelect?.(id)
    closeAndFocus()
  }

  async function onKeydown(event: KeyboardEvent, focused?: number) {
    if (focused !== undefined) {
      if (event.key === 'Enter') return
      activeIndex = focused
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      activeIndex = flat.length ? (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length : 0
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      activeIndex = event.key === 'Home' ? 0 : Math.max(flat.length - 1, 0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = flat[activeIndex]
      if (item) select(item.id)
      return
    } else return
    await tick()
    const active = flat[activeIndex]
    if (!active) return
    const node = document.getElementById(listId + '-' + active.id)
    if (focused !== undefined) node?.focus({ preventScroll: true })
    node?.scrollIntoView?.({ block: 'nearest' })
  }
</script>

{#snippet forwardedTrigger(triggerProps: PopoverTriggerProps)}
  <span bind:this={triggerHolder} class="trigger-holder">
    {#if trigger}
      {@render trigger(triggerProps)}
    {:else}
      <button id={triggerProps.id} type="button" data-tint-trigger="" aria-haspopup={triggerProps['aria-haspopup']} aria-expanded={triggerProps['aria-expanded']} aria-controls={triggerProps['aria-controls']} onclick={triggerProps.onclick}>{label}</button>
    {/if}
  </span>
{/snippet}

<Popover open={isOpen} {onOpenChange} trigger={forwardedTrigger} {label} side="top" class={['tint-settings-popout', className].filter(Boolean).join(' ')}>
  {#if compact}
    <div class="compact-header">{label}<button type="button" aria-label="Close settings" onclick={closeAndFocus}><Icon icon={X} size="sm" /></button></div>
  {:else}
  <div class="search-row"><Icon icon={Search} size="sm" /><input
    role="combobox"
    aria-label={`Search ${label}`}
    aria-expanded="true"
    aria-controls={listId}
    aria-autocomplete="list"
    aria-activedescendant={flat[activeIndex] ? `${listId}-${flat[activeIndex].id}` : undefined}
    {placeholder}
    value={query}
    oninput={(event) => { query = event.currentTarget.value; activeIndex = 0; onQueryChange?.(query) }}
    onkeydown={onKeydown}
  /></div>
  {/if}
  {#if flat.length === 0}
    <div class="empty">{#if typeof emptySearchText === 'string'}{emptySearchText}{:else}{@render emptySearchText()}{/if}</div>
  {/if}
  <div id={listId} role="listbox" aria-label={label} class="list" hidden={!flat.length}>
    {#each groups as group (group.heading ?? 'ungrouped')}
      <div class="group">
        {#if group.heading}<div class="heading">{group.heading}</div>{/if}
        {#each group.items as item (item.id)}
          {@const index = flat.findIndex((candidate) => candidate.id === item.id)}
          <button
            id={`${listId}-${item.id}`}
            type="button"
            role="option"
            aria-selected={selected.has(item.id)}
            data-active={!compact && index === activeIndex}
            onkeydown={compact ? (event) => onKeydown(event, index) : undefined}
            onpointermove={() => activeIndex = index}
            onclick={() => select(item.id)}
          >
            <span class="item-label">{item.label}</span>
            {#if item.shortcut}<kbd>{item.shortcut}</kbd>{/if}
            {#if selected.has(item.id)}<Icon icon={Check} size="sm" />{/if}
          </button>
        {/each}
      </div>
    {/each}
  </div>
  <div class="footer">{#if footer}{#if typeof footer === 'string'}{footer}{:else}{@render footer()}{/if}{:else}↑ ↓ navigate · ↵ select · esc close{/if}</div>
</Popover>

<style>
  .trigger-holder { display: inline-flex; }
  .trigger-holder button { border: 0; border-radius: var(--tint-radius-sm); padding: var(--tint-space-2); background: transparent; color: var(--tint-chrome-ink); cursor: pointer; }
  :global(.tint-settings-popout) { width: 18rem !important; max-width: min(20rem, calc(100vw - 1rem)) !important; padding: 0 !important; border-color: var(--tint-chrome-border) !important; backdrop-filter: blur(1rem); background: var(--tint-chrome) !important; color: var(--tint-chrome-ink) !important; }
  .compact-header { display: flex; align-items: center; justify-content: space-between; padding: .25rem .5rem .25rem 1rem; font-weight: 600; font-size: var(--tint-font-size-sm); border-bottom: 1px solid var(--tint-chrome-border); }
  .compact-header button { display: grid; place-items: center; width: 2rem; height: 2rem; color: inherit; border: none; background: transparent; cursor: pointer; border-radius: var(--tint-radius-full); }
  .compact-header button:hover, .compact-header ~ .list button:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
  .compact-header ~ .list { max-height: min(19rem, 55vh); }
  .compact-header ~ .list .heading { text-transform: none; letter-spacing: normal; padding-block: .25rem 0; }
  .compact-header ~ .list button { padding-block: .375rem; }
  .compact-header ~ .list kbd { font: inherit; font-size: var(--tint-font-size-xs); }
  .search-row { display: flex; align-items: center; gap: .5rem; padding: .625rem .75rem; border-bottom: 1px solid var(--tint-chrome-border); }
  .search-row:focus-within { outline: 2px solid var(--tint-accent); outline-offset: -2px; }
  input { min-width: 0; width: 100%; border: 0; background: transparent; color: inherit; font: inherit; font-size: var(--tint-font-size-sm); outline: none; }
  input::placeholder { color: color-mix(in srgb, var(--tint-chrome-ink) 80%, transparent); }
  .list { max-height: 16rem; overflow: auto; padding: .375rem; }
  .group + .group { margin-top: .25rem; }
  .heading { padding: .375rem .625rem .25rem; color: color-mix(in srgb, var(--tint-chrome-ink) 85%, transparent); font-size: .6875rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
  .group button { display: flex; width: 100%; align-items: center; gap: .5rem; padding: .5rem .625rem; border: 0; border-radius: var(--tint-radius-sm); background: transparent; color: inherit; font: inherit; font-size: var(--tint-font-size-sm); text-align: left; cursor: pointer; }
  .group button[data-active='true'] { background: color-mix(in srgb, var(--tint-chrome-ink) 12%, transparent); }
  .group button:focus-visible { outline: 2px solid var(--tint-chrome-ink); }
  .item-label { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  kbd { border-radius: var(--tint-radius-sm); padding: .125rem .375rem; background: color-mix(in srgb, var(--tint-chrome-ink) 10%, transparent); font-size: .6875rem; }
  .empty { padding: 1.5rem .75rem; color: color-mix(in srgb, var(--tint-chrome-ink) 85%, transparent); text-align: center; }
  .footer { overflow-wrap: anywhere; border-top: 1px solid var(--tint-chrome-border); padding: .5rem .75rem; color: color-mix(in srgb, var(--tint-chrome-ink) 85%, transparent); font-size: .6875rem; }
</style>
