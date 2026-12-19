import type { FrameSocket } from './stream'

const WIDTH = 320
const HEIGHT = 180
const FRAME_INTERVAL_MS = 100

function paintFrame(pixels: Uint8Array, hue: number, step: number): void {
  const playerX = WIDTH / 2 + Math.round(Math.sin(step / 20) * 90)
  const playerY = HEIGHT / 2 + Math.round(Math.cos(step / 15) * 40)
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const player = Math.abs(x - playerX) < 8 && Math.abs(y - playerY) < 8
      const light = ((x >> 4) + (y >> 4)) % 2 === 0
      const offset = (y * WIDTH + x) * 4
      pixels[offset] = player ? 250 : (light ? 60 : 48) + hue
      pixels[offset + 1] = player ? 220 : light ? 120 : 104
      pixels[offset + 2] = player ? 90 : (light ? 140 : 124) - hue
      pixels[offset + 3] = 255
    }
  }
}

/** Encode one RGBA frame in the account-bound envelope a live runtime sends. */
export function encodeMockFrame(accountId: string, step: number): ArrayBuffer {
  const header = new TextEncoder().encode(JSON.stringify({
    account_id: accountId, session_id: `mock-${accountId}`, frame_id: step, width: WIDTH, height: HEIGHT,
  }))
  const bytes = new Uint8Array(4 + header.length + WIDTH * HEIGHT * 4)
  new DataView(bytes.buffer).setUint32(0, header.length)
  bytes.set(header, 4)
  const hue = [...accountId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 100
  paintFrame(bytes.subarray(4 + header.length), hue, step)
  return bytes.buffer
}

/** An in-browser frame source for demos and tests. Emits RGBA frames without a server. */
export function createMockFrameSocket(accountId: string): FrameSocket {
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  let readyState: number = 0
  let step = 0
  const socket: FrameSocket = {
    binaryType: 'arraybuffer',
    get readyState() { return readyState },
    onopen: null, onmessage: null, onclose: null, onerror: null,
    send() { /* RGBA streams need no acknowledgements. */ },
    close() {
      if (readyState === 3) return
      readyState = 3
      clearInterval(timer)
      socket.onclose?.(new CloseEvent('close'))
    },
  }
  const timer = setInterval(() => {
    if (readyState === 0) {
      readyState = 1
      socket.onopen?.(new Event('open'))
    }
    socket.onmessage?.(new MessageEvent('message', { data: encodeMockFrame(accountId, step) }))
    if (!still) step += 1
  }, FRAME_INTERVAL_MS)
  return socket
}
