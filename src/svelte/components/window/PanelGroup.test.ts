import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import FileCode from '@lucide/svelte/icons/file-code'
import FolderTree from '@lucide/svelte/icons/folder-tree'
import Terminal from '@lucide/svelte/icons/terminal'
import { describe, expect, it, vi } from 'vitest'
import PanelGroupFixture from './PanelGroupFixture.svelte'

describe('PanelGroup', () => {
  it('switches horizontal tabs via keyboard and preserves inactive pane DOM state', async () => {
    const onSelect = vi.fn()
    render(PanelGroupFixture, {
      tabs: [
        { id: 'explorer', title: 'Explorer', icon: FolderTree },
        { id: 'editor', title: 'Editor', icon: FileCode, closable: true },
        { id: 'console', title: 'Console', icon: Terminal },
      ],
      initial: 'explorer',
      onSelect,
    })
    const input = screen.getByLabelText('explorer draft') as HTMLInputElement
    input.value = 'unsaved state'
    const first = screen.getByRole('tab', { name: 'Explorer' })
    await fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(onSelect).toHaveBeenLastCalledWith('editor')
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Editor' })).toHaveFocus())
    expect(screen.getByLabelText('explorer draft')).toBe(input)
    expect(input.value).toBe('unsaved state')
  })

  it('supports icon-only presentation with accessible names and vertical left placement', async () => {
    const onSelect = vi.fn()
    render(PanelGroupFixture, {
      tabs: [
        { id: 'explorer', title: 'Explorer', icon: FolderTree },
        { id: 'console', title: 'Console', icon: Terminal },
      ],
      initial: 'explorer',
      placement: 'left',
      presentation: 'icon',
      onSelect,
    })
    const list = screen.getByRole('tablist')
    expect(list).toHaveAttribute('aria-orientation', 'vertical')
    const tab = screen.getByRole('tab', { name: 'Explorer' })
    await fireEvent.keyDown(tab, { key: 'ArrowDown' })
    expect(onSelect).toHaveBeenLastCalledWith('console')
  })

  it('closes closable tabs with Delete key', async () => {
    const onClose = vi.fn()
    render(PanelGroupFixture, {
      tabs: [
        { id: 'editor', title: 'Editor', icon: FileCode, closable: true },
        { id: 'console', title: 'Console', icon: Terminal },
      ],
      initial: 'editor',
      onClose,
    })
    await fireEvent.keyDown(screen.getByRole('tab', { name: 'Editor' }), { key: 'Delete' })
    expect(onClose).toHaveBeenCalledWith('editor')
  })
})
