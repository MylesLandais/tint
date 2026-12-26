import { undo, undoDepth } from '@codemirror/commands'
import { describe, expect, it, vi } from 'vitest'
import { createCollabSession } from '../collab/createCollabSession'
import { createCodeEditorState, editCodeEditor, getCodeEditorOriginal, mountCodeEditor, revealCodeEditorLine, reviewCodeEditor, setCodeEditorExtensions, setCodeEditorLabel, setCodeEditorValue } from './editor'
import { mergeText } from './merge'
import { EditorState } from '@codemirror/state'

function createSession() {
  const session = createCollabSession({ room: 'code-editor-test', awareness: false, network: { kind: 'none' } })
  session.fragment.insert(0, 'print("hello")')
  return session
}

describe('CodeMirror editor model', () => {
  it('starts from the host document and applies read-only and accessible content options', () => {
    const session = createSession()
    const state = createCodeEditorState({ session, readOnly: true, label: 'Script' })
    expect(state.doc.toString()).toBe('print("hello")')
    expect(state.readOnly).toBe(true)
    session.destroy()
  })

  it('mounts and destroys an editor view without owning the collaborative session', () => {
    const session = createSession()
    const destroy = vi.spyOn(session, 'destroy')
    const host = document.createElement('div')
    document.body.append(host)
    const view = mountCodeEditor(host, { session, label: 'Lua source' })
    expect(view.contentDOM).toHaveAttribute('aria-label', 'Lua source')
    expect(view.state.doc.toString()).toBe('print("hello")')
    view.destroy()
    expect(destroy).not.toHaveBeenCalled()
    host.remove()
    session.destroy()
  })
})

describe('controlled source buffers', () => {
  it('reports local edits and undo but never turns a host replacement into a user edit', () => {
    const host = document.createElement('div'), onValueChange = vi.fn()
    const view = mountCodeEditor(host, { value: 'local count = 1', onValueChange })
    view.dispatch({ changes: { from: 14, insert: '0' } })
    expect(onValueChange).toHaveBeenLastCalledWith('local count = 01')
    expect(undoDepth(view.state)).toBe(1)
    expect(undo(view)).toBe(true)
    expect(onValueChange).toHaveBeenLastCalledWith('local count = 1')
    onValueChange.mockClear()
    setCodeEditorValue(view, '-- another file\nreturn false')
    expect(view.state.doc.toString()).toBe('-- another file\nreturn false')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(undoDepth(view.state)).toBe(0)
    view.destroy()
  })
  it('reveals a bounded debugger line without editing or changing read-only state', () => {
    const host = document.createElement('div'), onValueChange = vi.fn()
    document.body.append(host)
    const view = mountCodeEditor(host, { value: 'first\nsecond\nthird', onValueChange, readOnly: true })
    revealCodeEditorLine(view, 2)
    expect(view.state.selection.main.head).toBe(6)
    expect(view.hasFocus).toBe(true)
    revealCodeEditorLine(view, 100)
    expect(view.state.selection.main.head).toBe(13)
    revealCodeEditorLine(view, -2)
    expect(view.state.selection.main.head).toBe(0)
    revealCodeEditorLine(view, Number.NaN)
    expect(view.state.doc.toString()).toBe('first\nsecond\nthird')
    expect(view.state.readOnly).toBe(true)
    expect(onValueChange).not.toHaveBeenCalled()
    view.destroy(); host.remove()
  })
})

describe('editing on behalf of an agent', () => {
  it('changes only what differs, reports it, keeps the cursor and undoes in one step', () => {
    const host = document.createElement('div'), onValueChange = vi.fn()
    const view = mountCodeEditor(host, { value: 'one\ntwo\nthree', onValueChange })
    view.dispatch({ selection: { anchor: 13 } })
    editCodeEditor(view, 'zero\none\nTWO\nthree')
    expect(onValueChange).toHaveBeenLastCalledWith('zero\none\nTWO\nthree')
    expect(view.state.doc.lineAt(view.state.selection.main.head).text).toBe('three')
    expect(undo(view)).toBe(true)
    expect(view.state.doc.toString()).toBe('one\ntwo\nthree')
    view.destroy()
  })
  it('marks changes against an earlier text and can take one back', () => {
    const host = document.createElement('div'), onValueChange = vi.fn()
    document.body.append(host)
    const view = mountCodeEditor(host, { value: 'one\nTWO\nthree', onValueChange })
    reviewCodeEditor(view, { original: 'one\ntwo\nthree' })
    const buttons = [...host.querySelectorAll('.cm-deletedChunk button')] as HTMLButtonElement[]
    expect(buttons.map(button => button.textContent)).toEqual(['Keep', 'Undo'])
    buttons[1]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(view.state.doc.toString()).toBe('one\ntwo\nthree')
    expect(onValueChange).toHaveBeenLastCalledWith('one\ntwo\nthree')
    reviewCodeEditor(view, null)
    expect(host.querySelector('.cm-deletedChunk')).toBeNull()
    view.destroy(); host.remove()
  })
  it('updates accessible label without losing undo and reads back the review original after Keep', () => {
    const host = document.createElement('div'), onValueChange = vi.fn()
    document.body.append(host)
    const view = mountCodeEditor(host, { value: 'one\nTWO\nthree', onValueChange, label: 'old.lua source' })
    view.dispatch({ changes: { from: 0, to: 3, insert: 'ONE' } })
    setCodeEditorLabel(view, 'renamed.lua source')
    expect(view.contentDOM).toHaveAttribute('aria-label', 'renamed.lua source')
    expect(undoDepth(view.state)).toBe(1)
    expect(getCodeEditorOriginal(view)).toBeNull()
    reviewCodeEditor(view, { original: 'one\ntwo\nthree' })
    expect(getCodeEditorOriginal(view)).toBe('one\ntwo\nthree')
    const keepButtons = [...host.querySelectorAll('.cm-deletedChunk button')].filter((b) => b.textContent === 'Keep') as HTMLButtonElement[]
    keepButtons[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(getCodeEditorOriginal(view)).toBe('ONE\nTWO\nthree')
    view.destroy(); host.remove()
  })
  it('swaps host extensions without losing undo', () => {
    const host = document.createElement('div')
    const view = mountCodeEditor(host, { value: 'a', onValueChange: vi.fn() })
    view.dispatch({ changes: { from: 1, insert: 'b' } })
    setCodeEditorExtensions(view, EditorState.tabSize.of(7))
    expect([view.state.tabSize, undoDepth(view.state)]).toEqual([7, 1])
    view.destroy()
  })
})

describe('mergeText', () => {
  const base = 'a\nb\nc\nd\ne'
  it.each([
    ['separate lines', 'A\nb\nc\nd\ne', 'a\nb\nc\nd\nE', 'A\nb\nc\nd\nE'],
    ['an insertion above an edit', 'new\na\nb\nc\nd\ne', 'a\nb\nc\nD\ne', 'new\na\nb\nc\nD\ne'],
    ['the same edit twice', 'a\nB\nc\nd\ne', 'a\nB\nc\nd\ne', 'a\nB\nc\nd\ne'],
    ['shared hunk plus separate edit', 'a\nB\nc\nd\ne', 'a\nB\nc\nd\nE', 'a\nB\nc\nd\nE'],
    ['CRLF inputs normalized to LF', 'A\r\nb\r\nc\r\nd\r\ne', 'a\nb\nc\nd\nE', 'A\nb\nc\nd\nE'],
    ['one side only', base, 'a\nb', 'a\nb'],
  ])('combines %s', (_, mine, theirs, text) => {
    expect(mergeText(base, mine, theirs)).toEqual({ text, conflict: false })
  })
  it.each([
    ['one line edited twice', 'a\nb1\nc\nd\ne', 'a\nb2\nc\nd\ne'],
    ['a line edited and deleted', 'a\nB\nc\nd\ne', 'a\nc\nd\ne'],
  ])('reports %s instead of choosing', (_, mine, theirs) => {
    expect(mergeText(base, mine, theirs)).toEqual({ text: null, conflict: true })
  })
})
