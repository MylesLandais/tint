import type { FrameEncoding, FrameMode } from './protocol'
import type { FrameSocket } from './stream'

/** Transport-agnostic rendering source consumed by Tint's `RenderSurface`.
 * Keeps WebRTC video on native `<video>` without forcing RGBA pixel copies. */
export type RenderSurfaceSource =
  | { kind: 'media-stream'; stream: MediaStream; fallbackImage?: string; muted?: boolean }
  | { kind: 'still'; src: string; alt?: string }
  | { kind: 'framebuffer'; url: string; accountId: string; encoding?: FrameEncoding; mode?: FrameMode; connect?: (url: string) => FrameSocket }

/** Normalized interactive input event forwarded from a `RenderSurface` to an application transport adapter. */
export type RenderSurfaceInputEvent =
  | { type: 'keydown' | 'keyup'; key: string; code: string; keyCode: number; which: number; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean; repeat: boolean }
  | { type: 'mousedown' | 'mouseup' | 'mousemove'; x: number; y: number; button: number; buttons: number; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }
  | { type: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { type: 'release_keys' }

export type SurfaceRect = { left: number; top: number; width: number; height: number }

/** Maps client pointer coordinates inside an `object-fit: contain` media element into normalized [0, 1] content space. */
export function projectSurfacePoint(
  rect: SurfaceRect,
  mediaWidth: number,
  mediaHeight: number,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  if (
    !Number.isFinite(rect.left) || !Number.isFinite(rect.top) ||
    !Number.isFinite(rect.width) || !Number.isFinite(rect.height) ||
    !Number.isFinite(clientX) || !Number.isFinite(clientY) ||
    rect.width <= 0 || rect.height <= 0
  ) return null
  const vw = Number.isFinite(mediaWidth) && mediaWidth > 0 ? mediaWidth : 1280
  const vh = Number.isFinite(mediaHeight) && mediaHeight > 0 ? mediaHeight : 720
  const scale = Math.min(rect.width / vw, rect.height / vh)
  const rw = vw * scale
  const rh = vh * scale
  if (rw <= 0 || rh <= 0) return null
  const ox = rect.left + (rect.width - rw) / 2
  const oy = rect.top + (rect.height - rh) / 2
  return {
    x: Math.min(1, Math.max(0, (clientX - ox) / rw)),
    y: Math.min(1, Math.max(0, (clientY - oy) / rh)),
  }
}
