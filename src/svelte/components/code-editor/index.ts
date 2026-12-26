export { default as CodeEditor } from './CodeEditor.svelte'
export type { CodeEditorProps } from './types'
export { editCodeEditor, getCodeEditorOriginal, mergeText, normalizeLineEndings, setCodeEditorLabel, setCodeEditorValue, revealCodeEditorLine, type TextMerge } from '../../../core/code-editor'
export type { CodeEditorReview, CodeEditorView } from '../../../core/code-editor'
