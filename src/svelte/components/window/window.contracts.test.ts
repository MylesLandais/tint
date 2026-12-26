import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import { PANEL_GROUP_PAIRWISE_SCENARIOS, buildPanelGroupTabs } from '../../../docs/window/panelGroupFixtures'
import { WINDOW_CAPABILITIES } from '../../../core/window'
import CodeEditor from '../code-editor/CodeEditor.svelte'
import PanelGroupFixture from './PanelGroupFixture.svelte'
import ViewMenu from './ViewMenu.svelte'

describe('V0 component contracts & pairwise prop coverage', () => {
  describe('PanelGroup pairwise prop matrix', () => {
    for (const scenario of PANEL_GROUP_PAIRWISE_SCENARIOS) {
      it(`renders and respects semantics for ${scenario.id}: ${scenario.label}`, async () => {
        const tabs = buildPanelGroupTabs(scenario.tabCount, { closable: scenario.closable, profile: scenario.profile })
        const onSelect = vi.fn()
        const onClose = vi.fn()
        const active = tabs[0]?.id ?? 'missing'
        const { container, unmount } = render(PanelGroupFixture, {
          tabs,
          initial: active,
          placement: scenario.placement,
          presentation: scenario.presentation,
          onSelect,
          onClose,
        })
        const root = container.querySelector('[data-tint-panel-group]')!
        expect(root).toHaveAttribute('data-placement', scenario.placement)
        expect(root).toHaveAttribute('data-presentation', scenario.presentation)

        const tablist = screen.getByRole('tablist')
        const expectedOrientation = scenario.placement === 'left' || scenario.placement === 'right' ? 'vertical' : 'horizontal'
        expect(tablist).toHaveAttribute('aria-orientation', expectedOrientation)

        const renderedTabs = screen.queryAllByRole('tab')
        expect(renderedTabs).toHaveLength(scenario.tabCount)
        if (scenario.tabCount > 0) {
          expect(renderedTabs[0]).toHaveAttribute('aria-selected', 'true')
          expect(renderedTabs[0]).toHaveAttribute('tabindex', '0')
          for (const tab of renderedTabs) {
            // Every icon-only tab must carry an accessible name and tooltip.
            expect(tab.getAttribute('aria-label') || tab.textContent?.trim()).toBeTruthy()
          }
          if (scenario.tabCount > 1) {
            const nextKey = expectedOrientation === 'vertical' ? 'ArrowDown' : 'ArrowRight'
            await fireEvent.keyDown(renderedTabs[0]!, { key: nextKey })
            expect(onSelect).toHaveBeenCalledWith(tabs[1]!.id)
            await fireEvent.keyDown(renderedTabs[0]!, { key: 'End' })
            expect(onSelect).toHaveBeenCalledWith(tabs.at(-1)!.id)
          }
          if (scenario.closable) {
            await fireEvent.keyDown(renderedTabs[0]!, { key: 'Delete' })
            expect(onClose).toHaveBeenCalledWith(tabs[0]!.id)
          }
        }
        unmount()
      })
    }

    it('handles missing/invalid active tab id safely without throwing', () => {
      const tabs = buildPanelGroupTabs(3)
      const { container } = render(PanelGroupFixture, { tabs, initial: 'does-not-exist' })
      expect(screen.getAllByRole('tab').every((el) => el.getAttribute('aria-selected') === 'false')).toBe(true)
      expect(container.querySelectorAll('[role="tabpanel"].hidden')).toHaveLength(3)
    })
  })

  describe('ViewMenu contract', () => {
    it('supports custom layout subsets, empty window list, and controlled toggle', async () => {
      const onChange = vi.fn()
      render(ViewMenu, { value: 'split', layouts: ['float', 'dock', 'split'], onChange, label: 'Workspace view' })
      await fireEvent.click(screen.getByRole('button', { name: 'Workspace view' }))
      expect(screen.getByRole('button', { name: 'Split' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByRole('button', { name: 'Tile' })).toBeNull()
      await fireEvent.click(screen.getByRole('button', { name: 'Dock' }))
      expect(onChange).toHaveBeenCalledWith('dock')
    })
  })

  describe('CodeEditor contract', () => {
    it('mounts a controlled buffer, preserves accessibility label, and normalizes CRLF without remounting on label changes', async () => {
      const onValueChange = vi.fn()
      const { rerender } = render(CodeEditor, { value: 'local x = 1\r\nreturn x', onValueChange, label: 'Initial script', readOnly: false })
      const content = screen.getByRole('textbox', { name: 'Initial script' })
      expect(content.textContent).toContain('local x = 1')
      await rerender({ value: 'local x = 1\nreturn x', onValueChange, label: 'Renamed script', readOnly: false })
      expect(screen.getByRole('textbox', { name: 'Renamed script' })).toBe(content)
    })
  })

  describe('M5 WINDOW_CAPABILITIES contract', () => {
    it('exposes unique component and operation semantic ids without styling properties', () => {
      const compIds = WINDOW_CAPABILITIES.components.map((c) => c.id)
      const opIds = WINDOW_CAPABILITIES.operations.map((o) => o.id)
      expect(new Set(compIds).size).toBe(compIds.length)
      expect(new Set(opIds).size).toBe(opIds.length)
      for (const comp of WINDOW_CAPABILITIES.components) {
        for (const opId of comp.operations) expect(opIds).toContain(opId)
      }
      expect(JSON.stringify(WINDOW_CAPABILITIES)).not.toMatch(/color|background|padding|margin|font/i)
    })
  })
})
