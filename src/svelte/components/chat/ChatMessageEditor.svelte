<script lang="ts">
  import Button from '../button/Button.svelte'
  import Icon from '../icon/Icon.svelte'
  import { GLYPHS } from '../icon/glyphs'
  import type { ChatMessageEditorProps } from './types'

  let { value, onValueChange, onSave, onCancel, busy = false, error,
    label = 'Edit message', mode = 'save', maxLength, class: className }: ChatMessageEditorProps = $props()
  const id = $props.id()
  let sending = $derived(mode === 'send')

  function save() { if (!busy && value.trim()) onSave() }
  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !busy) { event.preventDefault(); onCancel() }
    if (event.key !== 'Enter' || event.isComposing) return
    if (event.ctrlKey || event.metaKey || (sending && !event.shiftKey)) { event.preventDefault(); save() }
  }
</script>

<form class={['flex min-w-0 flex-col gap-2 py-2', className]} aria-busy={busy}
  onsubmit={(event) => { event.preventDefault(); save() }}>
  <label for={id} class="text-xs font-medium">{label}</label>
  <textarea {id} {value} maxlength={maxLength} disabled={busy} rows={sending ? 2 : 5}
    aria-describedby={error ? `${id}-error` : undefined} aria-invalid={Boolean(error)}
    class={['w-full min-w-0 resize-y rounded border border-tint-border bg-tint-panel p-2 text-sm text-tint-ink focus-visible:outline-2 focus-visible:outline-tint-accent', sending && 'field-sizing-content min-h-16 max-h-80']}
    oninput={(event) => onValueChange(event.currentTarget.value)} onkeydown={keydown}></textarea>
  {#if error}<p id={`${id}-error`} role="alert" class="text-sm text-tint-danger">{error}</p>{/if}
  <div class="flex flex-wrap gap-2">
    <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!value.trim()}>
      {#snippet leading()}{#if sending}<Icon icon={GLYPHS.send} size="sm" />{/if}{/snippet}
      {#if sending}{busy ? 'Sending…' : 'Send'}{:else}{busy ? 'Saving…' : 'Save message'}{/if}
    </Button>
    <Button variant="ghost" size="sm" disabled={busy} onclick={onCancel}>Cancel</Button>
  </div>
</form>
