import type { AnnotationTool } from '../../../core/annotation'
import { ANNOTATION_GLYPHS } from '../icon/glyphs'
import type { CanvasEditorTool } from '../canvas-editor/types'

/** The annotation surface's tools, for a `CanvasEditor` around an `AnnotationCanvas`. */
export const annotationTools: readonly CanvasEditorTool<AnnotationTool>[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: ANNOTATION_GLYPHS.select },
  { id: 'box', label: 'Bounding box', shortcut: 'B', icon: ANNOTATION_GLYPHS.box },
  { id: 'polygon', label: 'Polygon', shortcut: 'P', icon: ANNOTATION_GLYPHS.polygon },
  { id: 'brush', label: 'Brush', shortcut: 'M', icon: ANNOTATION_GLYPHS.brush, options: true },
  { id: 'erase', label: 'Erase', shortcut: 'E', icon: ANNOTATION_GLYPHS.erase, options: true },
]
