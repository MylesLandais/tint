<script lang="ts">
  import { Languages } from '@lucide/svelte'
  import Icon from '../icon/Icon.svelte'
  import SettingsPopout from './SettingsPopout.svelte'
  import type { AudioTrackMenuProps } from './playerTypes'

  let {
    tracks, value, onSelect, onOpenChange, label = 'Audio tracks',
    hint, loading = false, error, disabled = false,
  }: AudioTrackMenuProps = $props()

  let open = $state(false)
  const current = $derived(tracks.find((track) => track.id === value))
  const title = $derived(current ? `${label} · ${current.label}` : label)

  $effect(() => { if (disabled && open) setOpen(false) })

  function setOpen(next: boolean) {
    if (open === next || (next && disabled)) return
    open = next
    onOpenChange?.(next)
  }

  function choose(id: string) {
    if (disabled || loading || error || id === value) return
    if (tracks.some((track) => track.id === id)) onSelect(id)
  }
</script>

<SettingsPopout
  isOpen={open && !disabled}
  onOpenChange={setOpen}
  {label}
  placeholder="Find an audio track"
  items={loading || error ? [] : tracks}
  {value}
  onSelect={choose}
  footer={hint}
>
  {#snippet trigger(props)}
    <button {...props} type="button" class="audio-tracks" aria-label={title} {title} {disabled}>
      <Icon icon={Languages} size="sm" />
    </button>
  {/snippet}
  {#snippet emptySearchText()}
    <span role="status">{loading ? 'Checking audio tracks…' : error || (tracks.length ? 'No matching audio tracks' : 'No audio tracks available')}</span>
  {/snippet}
</SettingsPopout>

<style>
  .audio-tracks {
    display: inline-grid;
    place-items: center;
    inline-size: 2rem;
    block-size: 2rem;
    border: 0;
    border-radius: var(--tint-radius-sm);
    padding: 0;
    color: inherit;
    background: transparent;
    cursor: pointer;
  }
  .audio-tracks:hover, .audio-tracks[aria-expanded='true'] {
    background: color-mix(in srgb, currentColor 12%, transparent);
  }
  .audio-tracks:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .audio-tracks:disabled { opacity: .5; cursor: not-allowed; }
  @media (pointer: coarse) {
    .audio-tracks { inline-size: var(--tint-control-lg); block-size: var(--tint-control-lg); }
  }
</style>
