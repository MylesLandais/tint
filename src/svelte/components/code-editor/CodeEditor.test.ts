import { render } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import type { CollabSession } from '../../../core/collab/types'

const mocks = vi.hoisted(() => {
  const views: { destroy: ReturnType<typeof vi.fn> }[] = []
  const mount = vi.fn((_parent: HTMLElement, _options: unknown) => {
    const view = { destroy: vi.fn() }
    views.push(view)
    return view
  })
  return { views, mount, sync: vi.fn(), extend: vi.fn(), label: vi.fn(), review: vi.fn() }
})
vi.mock('../../../core/code-editor', () => ({ mountCodeEditor: mocks.mount, setCodeEditorValue: mocks.sync, setCodeEditorExtensions: mocks.extend, setCodeEditorLabel: mocks.label, reviewCodeEditor: mocks.review }))

import CodeEditor from './CodeEditor.svelte'

describe('Svelte CodeEditor lifecycle', () => {
  it('synchronizes controlled text without remounting on each edit and uses the current callback', async () => {
    const first = vi.fn(), second = vi.fn(), onView = vi.fn()
    const { rerender, unmount } = render(CodeEditor, { value: 'first', onValueChange: first, onView })
    const mounted = mocks.mount.mock.calls.at(-1)!
    const options = mounted[1] as { onValueChange: (value: string) => void }
    const count = mocks.mount.mock.calls.length
    await rerender({ value: 'next', onValueChange: second, onView })
    expect(mocks.mount.mock.calls.length).toBe(count)
    expect(mocks.sync).toHaveBeenLastCalledWith(mocks.views.at(-1), 'next')
    options.onValueChange('typed')
    expect(second).toHaveBeenCalledWith('typed')
    expect(first).not.toHaveBeenCalled()
    unmount()
    expect(onView).toHaveBeenLastCalledWith(null)
  })
  it('changes language support, label and review without rebuilding the editor', async () => {
    const onValueChange = vi.fn(), extension: never[] = []
    const { rerender, unmount } = render(CodeEditor, { value: 'text', onValueChange, label: 'old.lua', review: null })
    const count = mocks.mount.mock.calls.length, view = mocks.views.at(-1)
    await rerender({ value: 'text', onValueChange, label: 'renamed.lua', extensions: extension, review: { original: 'before' } })
    expect(mocks.label).toHaveBeenLastCalledWith(view, 'renamed.lua')
    expect(mocks.extend).toHaveBeenLastCalledWith(view, extension)
    expect(mocks.review).toHaveBeenLastCalledWith(view, { original: 'before' })
    await rerender({ value: 'text', onValueChange, label: 'renamed.lua', extensions: undefined, review: null })
    expect(mocks.extend).toHaveBeenLastCalledWith(view, [])
    expect(mocks.review).toHaveBeenLastCalledWith(view, null)
    expect(mocks.mount.mock.calls.length).toBe(count)
    unmount()
  })
  it('rebuilds on session or editor option changes and reports view teardown', async () => {
    mocks.views.length = 0
    const first = { fragment: { toString: () => 'first' } } as CollabSession
    const second = { fragment: { toString: () => 'second' } } as CollabSession
    const onView = vi.fn()
    const view = render(CodeEditor, { session: first, readOnly: false, label: 'Code', onView })
    expect(mocks.mount).toHaveBeenCalledWith(expect.any(HTMLElement), { session: first, presence: undefined, readOnly: false, label: 'Code' })
    expect(onView).toHaveBeenCalledWith(mocks.views[0])
    await view.rerender({ session: second, readOnly: true, label: 'Code', onView })
    expect(mocks.views[0]?.destroy).toHaveBeenCalledOnce()
    expect(onView).toHaveBeenCalledWith(null)
    expect(mocks.mount).toHaveBeenLastCalledWith(expect.any(HTMLElement), { session: second, presence: undefined, readOnly: true, label: 'Code' })
    view.unmount()
    expect(mocks.views[1]?.destroy).toHaveBeenCalledOnce()
  })
})
