import type { CanvasTool, CapabilityMap, ViewKind } from '../../../core/presentation'
import type { CanvasEditorTool } from '../canvas-editor/types'
import { CANVAS_GLYPHS } from '../icon/glyphs'

/**
 * The tools a canvas view offers. Graph views only navigate; map views add
 * authoring tools, unavailable without the matching capability.
 */
export function canvasTools(viewKind: ViewKind, capabilities: CapabilityMap): CanvasEditorTool<CanvasTool>[] {
  const navigation: CanvasEditorTool<CanvasTool>[] = [
    { id: 'select', label: 'Select', shortcut: 'V', icon: CANVAS_GLYPHS.select },
    { id: 'pan', label: 'Pan', shortcut: 'H', icon: CANVAS_GLYPHS.pan },
  ]
  if (viewKind === 'graph') return navigation
  return [
    ...navigation,
    { id: 'post', label: 'Post here', shortcut: 'P', icon: CANVAS_GLYPHS.post, disabled: !capabilities.createAnnotation },
    { id: 'objective', label: 'Objective', shortcut: 'O', icon: CANVAS_GLYPHS.objective, disabled: !capabilities.createAnnotation },
    { id: 'draw-stroke', label: 'Draw', shortcut: 'D', icon: CANVAS_GLYPHS.draw, disabled: !capabilities.draw },
    { id: 'draw-arrow', label: 'Arrow', shortcut: 'A', icon: CANVAS_GLYPHS.arrow, disabled: !capabilities.draw },
  ]
}
