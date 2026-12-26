<script lang="ts">
  import PanelGroup from './PanelGroup.svelte'
  import type { PanelGroupTab, WindowTabPlacement, WindowTabPresentation } from './types'

  let { tabs, initial, placement = 'top', presentation = 'both', onSelect, onClose }: {
    tabs: readonly PanelGroupTab[]
    initial: string
    placement?: WindowTabPlacement
    presentation?: WindowTabPresentation
    onSelect?: (id: string) => void
    onClose?: (id: string) => void
  } = $props()
  let active = $derived(initial)
</script>

<div style="height: 240px">
  <PanelGroup {tabs} {active} {placement} {presentation} label="Tools"
    onSelect={(id) => { active = id; onSelect?.(id) }} {onClose}>
    {#snippet content(id)}<label>{id} draft<input /></label>{/snippet}
  </PanelGroup>
</div>
