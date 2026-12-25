import type { EditorView } from '@codemirror/view'
import type { CodeEditorOptions, CodeEditorReview } from '../../../core/code-editor'

export type CodeEditorProps = CodeEditorOptions & {
  /** Mark changes against an earlier text. Null or absent when not reviewing. */
  review?: CodeEditorReview | null
  onView?: (view: EditorView | null) => void
}
