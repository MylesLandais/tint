<script lang="ts">
  import type { Position2D, PresenceParticipant } from '../../../core/presentation'

  type Props = {
    participants: readonly PresenceParticipant[]
    projectPoint: (world: Position2D) => { x: number; y: number }
  }

  let { participants, projectPoint }: Props = $props()

  function strokePath(points: readonly Position2D[]): string {
    return points
      .map((pt, idx) => {
        const s = projectPoint(pt)
        return `${idx === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`
      })
      .join(' ')
  }
</script>

<div class="presence-overlay" aria-hidden="true">
  <svg class="presence-strokes">
    {#each participants as person (person.id)}
      {#if person.draftStroke && person.draftStroke.length > 1}
        <path
          d={strokePath(person.draftStroke)}
          fill="none"
          stroke={person.color ?? 'var(--tint-info)'}
          stroke-width="2.5"
          stroke-dasharray="5 4"
          stroke-linecap="round"
        />
      {/if}
    {/each}
  </svg>

  {#each participants as person (person.id)}
    {#if person.cursor}
      {@const screen = projectPoint(person.cursor)}
      <div
        class="cursor"
        style:transform={`translate(${screen.x}px, ${screen.y}px)`}
        style:--cursor-color={person.color ?? 'var(--tint-info)'}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" class="pointer">
          <path d="M2 2 L14 7 L8.5 9 L6.5 14.5 Z" fill="var(--cursor-color)" stroke="var(--tint-panel)" stroke-width="1.2" />
        </svg>
        <span class="tag">
          {person.name}{#if person.status === 'drawing'} · drawing{/if}
        </span>
      </div>
    {/if}
  {/each}
</div>

<style>
  .presence-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .presence-strokes {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .cursor {
    position: absolute;
    top: 0;
    left: 0;
    display: inline-flex;
    align-items: flex-start;
    gap: 0.25rem;
    transition: transform 140ms linear;
  }
  .pointer {
    flex: none;
  }
  .tag {
    padding: 0.1rem 0.4rem;
    border-radius: var(--tint-radius-full);
    background: var(--cursor-color);
    color: var(--tint-on-accent);
    font-size: 0.68rem;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 2px 6px var(--tint-shadow-color);
  }
  @media (prefers-reduced-motion: reduce) {
    .cursor {
      transition: none;
    }
  }
</style>
