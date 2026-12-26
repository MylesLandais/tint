import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, indentWithTab, history, historyKeymap } from '@codemirror/commands'
import { StreamLanguage, syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput } from '@codemirror/language'
import { lua } from '@codemirror/legacy-modes/mode/lua'
import { lintKeymap } from '@codemirror/lint'
import { getOriginalDoc, unifiedMergeView } from '@codemirror/merge'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { tags } from '@lezer/highlight'
import { Annotation, Compartment, EditorState, Transaction, type Extension } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, tooltips } from '@codemirror/view'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import type { Text as ExternalText } from 'yjs'
import { normalizeLineEndings, textChanges } from './merge'
import type { CollabSession } from '../collab/types'
import type { EditorPresence } from '../collab/editorPresence'

type EditorOptions = {
  readOnly?: boolean
  label?: string
  /** Language support or other host behavior. Can change without losing undo. */
  extensions?: Extension
  /** Ctrl+S or Cmd+S. The browser's own dialog stays closed. */
  onSave?: () => void
}
export type CodeEditorOptions = EditorOptions & (
  | { session: CollabSession; presence?: EditorPresence; value?: never; onValueChange?: never }
  | { value: string; onValueChange: (value: string) => void; session?: never; presence?: never }
)
export type CodeEditorView = EditorView
const externalValue = Annotation.define<boolean>()

const hostExtensions = new Compartment()
const reviewExtensions = new Compartment()
const labelExtension = new Compartment()

const tintHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--tint-code-keyword)' },
  { tag: tags.string, color: 'var(--tint-code-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--tint-code-number)' },
  { tag: tags.comment, color: 'var(--tint-code-comment)' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: 'var(--tint-code-function)' },
])

// Popups follow Tint's tokens, so every theme and language server looks alike.
const popup = { border: '1px solid var(--tint-chrome-border)', borderRadius: '0', color: 'var(--tint-ink)', backgroundColor: 'var(--tint-field)' }
const tintEditorTheme = EditorView.theme({
  '&': { height: '100%', fontSize: '12px', color: 'var(--tint-code-ink)', backgroundColor: 'var(--tint-code)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { overflow: 'auto', fontFamily: 'ui-monospace, monospace' },
  '.cm-gutters': { backgroundColor: 'var(--tint-code)', color: 'var(--tint-code-muted)', border: 'none' },
  '.cm-content': { padding: '12px 0', caretColor: 'var(--tint-accent)' },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--tint-accent)' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--tint-code-ink) 6%, transparent)' },
  '.cm-selectionMatch, .cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--tint-warning) 26%, transparent)' },
  '.cm-searchMatch-selected': { outline: '1px solid var(--tint-warning)' },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: 'transparent', outline: '1px solid var(--tint-code-muted)' },
  '&.cm-focused .cm-nonmatchingBracket': { backgroundColor: 'transparent', outline: '1px solid var(--tint-danger)' },
  '.cm-tooltip': { ...popup, maxWidth: 'min(34rem, 90vw)', fontFamily: 'inherit', fontSize: '12px', lineHeight: '1.5', zIndex: '1000' },
  '.cm-tooltip-hover, .cm-tooltip.cm-lsp-signature-tooltip': { maxHeight: '18rem', overflow: 'auto', padding: '6px 10px' },
  '.cm-tooltip .cm-tooltip-section:not(:first-child)': { borderTop: '1px solid var(--tint-chrome-border)' },
  '.cm-tooltip pre, .cm-tooltip code': { fontFamily: 'ui-monospace, monospace', whiteSpace: 'pre-wrap' },
  '.cm-tooltip hr': { border: 0, borderTop: '1px solid var(--tint-chrome-border)' },
  '.cm-tooltip a': { color: 'var(--tint-accent)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'ui-monospace, monospace', maxHeight: '16rem' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '3px 8px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { color: 'var(--tint-ink)', backgroundColor: 'color-mix(in srgb, var(--tint-accent) 24%, transparent)' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--tint-accent)' },
  '.cm-tooltip.cm-completionInfo': { padding: '6px 10px' },
  '.cm-diagnostic': { padding: '4px 10px', borderLeft: '3px solid var(--tint-chrome-border)' },
  '.cm-diagnostic-error': { borderLeftColor: 'var(--tint-danger)' },
  '.cm-diagnostic-warning': { borderLeftColor: 'var(--tint-warning)' },
  '.cm-lintRange-error, .cm-lintRange-warning, .cm-lintRange-info, .cm-lintRange-hint': { backgroundImage: 'none', textDecoration: 'underline wavy 1px', textUnderlineOffset: '3px' },
  '.cm-lintRange-error': { textDecorationColor: 'var(--tint-danger)' },
  '.cm-lintRange-warning': { textDecorationColor: 'var(--tint-warning)' },
  '.cm-lintRange-info, .cm-lintRange-hint': { textDecorationColor: 'var(--tint-code-muted)' },
  '.cm-panels': { color: 'var(--tint-ink)', backgroundColor: 'var(--tint-field)' },
  '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--tint-chrome-border)' },
  '.cm-panel input, .cm-panel button': { ...popup, backgroundImage: 'none', fontFamily: 'inherit', fontSize: 'inherit', padding: '3px 8px' },
  '&.cm-merge-b .cm-changedLine, .cm-inlineChangedLine, .cm-insertedLine': { backgroundColor: 'color-mix(in srgb, var(--tint-success) 14%, transparent)' },
  '&.cm-merge-b .cm-changedText': { background: 'color-mix(in srgb, var(--tint-success) 30%, transparent)' },
  '.cm-deletedChunk': { backgroundColor: 'color-mix(in srgb, var(--tint-danger) 12%, transparent)' },
  '.cm-deletedChunk .cm-deletedText': { background: 'color-mix(in srgb, var(--tint-danger) 28%, transparent)' },
  '.cm-deletedChunk .cm-chunkButtons': { insetInlineEnd: '8px' },
  '.cm-deletedChunk button': { ...popup, margin: '0 0 0 4px', padding: '1px 8px', fontSize: '11px', cursor: 'pointer' },
  '.cm-changeGutter .cm-changedLineGutter': { background: 'var(--tint-success)' },
}, { dark: true })

/** Build a host-owned collaborative or controlled CodeMirror buffer. */
export function createCodeEditorState({ session, presence, value, onValueChange, readOnly = false, label = 'Lua source editor', extensions = [], onSave }: CodeEditorOptions): EditorState {
  return EditorState.create({
    doc: session ? session.fragment.toString() : value,
    extensions: [
      lineNumbers(), drawSelection(), highlightActiveLine(), highlightActiveLineGutter(),
      bracketMatching(), closeBrackets(), indentOnInput(), highlightSelectionMatches(), search({ top: true }), autocompletion(),
      tooltips({ position: 'fixed' }),
      hostExtensions.of(extensions), reviewExtensions.of([]),
      keymap.of([
        ...(onSave ? [{ key: 'Mod-s', preventDefault: true, run: () => { onSave(); return true } }] : []),
        ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...lintKeymap,
        ...(session ? yUndoManagerKeymap : historyKeymap), ...defaultKeymap, indentWithTab,
      ]),
      StreamLanguage.define(lua), syntaxHighlighting(tintHighlightStyle),
      session ? yCollab(session.fragment as unknown as ExternalText, presence) : history(),
      EditorView.updateListener.of((update) => {
        if (!session && update.docChanged && update.transactions.some(transaction => transaction.docChanged && !transaction.annotation(externalValue))) {
          onValueChange?.(update.state.doc.toString())
        }
      }),
      EditorState.readOnly.of(readOnly),
      labelExtension.of(EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' })),
      tintEditorTheme,
    ],
  })
}

/** Mount a state in a host element; callers own `destroy()` on lifecycle changes. */
export function mountCodeEditor(parent: HTMLElement, options: CodeEditorOptions): EditorView {
  return new EditorView({ parent, state: createCodeEditorState(options) })
}

/** Apply a host replacement without reporting it as a user edit or local undo. */
export function setCodeEditorValue(view: EditorView, value: string): void {
  const next = normalizeLineEndings(value)
  if (view.state.doc.toString() === next) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next },
    annotations: [externalValue.of(true), Transaction.addToHistory.of(false)] })
}

/** Update the accessible label without remounting the editor or losing undo. */
export function setCodeEditorLabel(view: EditorView, label: string): void {
  view.dispatch({ effects: labelExtension.reconfigure(EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' })) })
}

/** Read the current review's original document after per-change Keep actions, or null if not reviewing. */
export function getCodeEditorOriginal(view: EditorView): string | null {
  try { return getOriginalDoc(view.state).toString() } catch { return null }
}

/** Swap host extensions, such as a language connection, keeping text and undo. */
export function setCodeEditorExtensions(view: EditorView, extensions: Extension): void {
  view.dispatch({ effects: hostExtensions.reconfigure(extensions) })
}

/** Make an edit on someone's behalf. Only the changed ranges move, it is
 * reported as an edit, and one undo takes it back. */
export function editCodeEditor(view: EditorView, value: string): void {
  const changes = textChanges(view.state.doc.toString(), value)
  if (!changes.empty) view.dispatch({ changes, annotations: Transaction.userEvent.of('input.edit') })
}

/** `keep` and `undo` name the buttons on each change. */
export type CodeEditorReview = { original: string; keep?: string; undo?: string }

/** Mark how the buffer differs from an earlier text. `keep` accepts a change and
 * `undo` puts the earlier text back. The buffer is always the result. Null ends
 * the review. */
export function reviewCodeEditor(view: EditorView, review: CodeEditorReview | null): void {
  const { original = null, keep = 'Keep', undo = 'Undo' } = review ?? {}
  view.dispatch({ effects: reviewExtensions.reconfigure(original === null ? [] : unifiedMergeView({
    original, gutter: true, highlightChanges: true,
    mergeControls: (type, action) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = type === 'accept' ? keep : undo
      button.addEventListener('mousedown', action)
      // Keyboard activation has no mousedown.
      button.addEventListener('click', event => { if (event.detail === 0) action(event) })
      return button
    },
  })) })
}

/** Reveal debugger/source-tree locations without changing the buffer. */
export function revealCodeEditorLine(view: EditorView | null, line: number): void {
  if (!view || !Number.isFinite(line)) return
  const anchor = view.state.doc.line(Math.max(1, Math.min(view.state.doc.lines, Math.trunc(line)))).from
  view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) })
  view.focus()
}
