<script lang="ts">
  import { untrack } from 'svelte'
  import { mountCodeEditor, reviewCodeEditor, setCodeEditorExtensions, setCodeEditorLabel, setCodeEditorValue, type CodeEditorView } from '../../../core/code-editor'
  import type { CodeEditorProps } from './types'

  let { session, value, onValueChange, presence, readOnly = false, label = 'Lua source editor', extensions, onSave, review = null, onView }: CodeEditorProps = $props()
  // Omitted optional props may share the parent's spread invalidation. Derived
  // identities keep a text/callback update from rebuilding the editor.
  const activeSession = $derived(session)
  const activePresence = $derived(presence)
  const activeReadOnly = $derived(readOnly)
  const activeLabel = $derived(label)
  const activeExtensions = $derived(extensions)
  const activeReview = $derived(review)
  let host = $state<HTMLDivElement | null>(null)
  let view = $state.raw<CodeEditorView | null>(null)

  $effect(() => {
    if (!host) return
    const parent = host, currentSession = activeSession, currentPresence = activePresence, currentReadOnly = activeReadOnly
    const mounted = untrack(() => {
      const shared = { readOnly: currentReadOnly, label: activeLabel, ...(onSave ? { onSave: () => onSave?.() } : {}) }
      return mountCodeEditor(parent, currentSession
        ? { session: currentSession, presence: currentPresence, ...shared }
        : { value: value ?? '', onValueChange: next => onValueChange?.(next), ...shared })
    })
    view = mounted
    untrack(() => onView?.(mounted))
    return () => {
      untrack(() => onView?.(null))
      view = null
      mounted.destroy()
    }
  })

  $effect(() => {
    if (!session && view && value !== undefined) setCodeEditorValue(view, value)
  })
  $effect(() => { if (view) setCodeEditorLabel(view, activeLabel) })
  // After the value, so a language connection opens with the current text.
  $effect(() => { if (view) setCodeEditorExtensions(view, activeExtensions ?? []) })
  $effect(() => {
    if (!view || !activeReview) return
    const reviewed = view
    reviewCodeEditor(reviewed, activeReview)
    return () => { if (view === reviewed) reviewCodeEditor(reviewed, null) }
  })
</script>

<div bind:this={host} data-tint-code-editor></div>

<style>
  /* No specificity, so a host with little space can go lower. */
  :where([data-tint-code-editor]) { height: 100%; min-height: 180px; overflow: hidden; }
</style>
