<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements'
  import Button from '../button/Button.svelte'
  import SliderField from '../../form/SliderField.svelte'
  import TextField from '../../form/TextField.svelte'
  import ToggleField from '../../form/ToggleField.svelte'
  import type { AvatarFraming, AvatarInspection, AvatarLighting, AvatarModelInfo } from './engine'

  // Generic inspection controls for an AvatarStage: camera, light, overlays,
  // pinned expressions and spring response. Host-specific authoring (persona
  // appearance, wardrobe choices) belongs to the host, not here.
  type Props = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
    /** What the loaded model offers, from AvatarStage's `onModelInfo`. */
    info: AvatarModelInfo | null
    inspection: AvatarInspection
    onInspectionChange: (inspection: AvatarInspection) => void
    framing: AvatarFraming
    onFramingChange: (framing: AvatarFraming) => void
    /** Prefix for control ids, so two inspectors can share a page. */
    idPrefix?: string
  }

  let { info, inspection, onInspectionChange, framing, onFramingChange, idPrefix = 'avatar-inspector', class: className, ...rest }: Props = $props()

  const framings: AvatarFraming[] = ['portrait', 'bust', 'full']
  const views = [{ label: 'front', degrees: 0 }, { label: 'three-quarter', degrees: 35 }, { label: 'side', degrees: 90 }, { label: 'back', degrees: 180 }]
  const lightings: AvatarLighting[] = ['studio', 'neutral', 'broadcast']
  let filter = $state('')
  const shown = $derived((info?.expressions ?? []).filter((name) => name.toLowerCase().includes(filter.toLowerCase())))
  const set = (patch: Partial<AvatarInspection>) => onInspectionChange({ ...inspection, ...patch })
</script>

<section class={['tint-avatar-inspector', className]} aria-label="Avatar inspection" {...rest}>
  <div class="row" role="group" aria-label="Framing">
    {#each framings as option (option)}
      <Button size="sm" variant="ghost" aria-pressed={framing === option} onclick={() => onFramingChange(option)}>{option}</Button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="View">
    {#each views as view (view.label)}
      <Button size="sm" variant="ghost" aria-pressed={(inspection.view ?? 0) === view.degrees} onclick={() => set({ view: view.degrees })}>{view.label}</Button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="Lighting">
    {#each lightings as lighting (lighting)}
      <Button size="sm" variant="ghost" aria-pressed={(inspection.lighting ?? 'studio') === lighting} onclick={() => set({ lighting })}>{lighting}</Button>
    {/each}
  </div>
  <div class="row">
    <ToggleField id={`${idPrefix}-wireframe`} label="Wireframe" inline checked={inspection.wireframe ?? false} onCheckedChange={(next) => set({ wireframe: next })} />
    <ToggleField id={`${idPrefix}-skeleton`} label="Skeleton" inline checked={inspection.skeleton ?? false} onCheckedChange={(next) => set({ skeleton: next })} />
    <ToggleField id={`${idPrefix}-springs`} label="Springs and colliders" inline checked={inspection.springs ?? false} onCheckedChange={(next) => set({ springs: next })} />
  </div>
  {#if info}
    <p class="summary">{info.expressions.length} expressions · {info.joints} spring joints · {info.colliders} colliders</p>
    {#if info.springGroups.length}
      <div class="grid" role="group" aria-label="Spring response">
        {#each info.springGroups as group (group)}
          <SliderField id={`${idPrefix}-spring-${group}`} label={`${group} response`} min={0.2} max={2} step={0.05}
            value={inspection.springResponse?.[group] ?? 1} formatValue={(value) => `${value.toFixed(2)}×`}
            onValueChange={(next) => set({ springResponse: { ...inspection.springResponse, [group]: next } })} />
        {/each}
      </div>
    {/if}
    <TextField id={`${idPrefix}-filter`} label="Filter expressions" value={filter} onValueChange={(next) => { filter = next }} />
    <div class="grid expressions" role="group" aria-label="Expressions">
      {#each shown as name (name)}
        <SliderField id={`${idPrefix}-expression-${name}`} label={name} min={0} max={1} step={0.05}
          value={inspection.expressions?.[name] ?? 0}
          onValueChange={(next) => set({ expressions: { ...inspection.expressions, [name]: next } })} />
      {/each}
    </div>
    <Button size="sm" variant="ghost" onclick={() => set({ expressions: {} })}>Release pinned expressions</Button>
  {:else}
    <p class="summary">Load a model to inspect it.</p>
  {/if}
</section>

<style>
  .tint-avatar-inspector { display: grid; gap: var(--tint-space-3); align-content: start; }
  .row { display: flex; flex-wrap: wrap; gap: var(--tint-space-2); align-items: center; }
  .grid { display: grid; gap: var(--tint-space-2); grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); }
  .expressions { max-height: 22rem; overflow: auto; }
  .summary { margin: 0; color: var(--tint-muted); }
</style>
