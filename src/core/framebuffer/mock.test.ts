import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockFrameSocket, encodeMockFrame } from './mock'
import { parseFrameEnvelope } from './protocol'
import { FramebufferStream } from './stream'

const presenter = vi.hoisted(() => ({ draw: vi.fn(), destroy: vi.fn(), backend: 'test' }))
vi.mock('./rgbaPresenter', () => ({ rgbaPresenter: vi.fn().mockResolvedValue(presenter) }))

afterEach(() => vi.unstubAllGlobals())

describe('mock frame source', () => {
  it('encodes frames the real envelope parser accepts only for their account', () => {
    const frame = encodeMockFrame('alpha', 7)
    expect(parseFrameEnvelope(frame, 'alpha', '', 'rgba')).toMatchObject({ width: 320, height: 180, frameId: '7' })
    expect(() => parseFrameEnvelope(frame, 'beta', '', 'rgba')).toThrow('Frame session mismatch')
  })

  it('drives a stream to Live without opening a WebSocket, and stops when disposed', async () => {
    const WebSocketStub = Object.assign(vi.fn(), { OPEN: 1 })
    vi.stubGlobal('WebSocket', WebSocketStub)
    const onStatus = vi.fn()
    const socket = createMockFrameSocket('alpha')
    const connect = vi.fn(() => socket)
    const stream = new FramebufferStream(document.createElement('canvas'), {
      url: 'mock:alpha', accountId: 'alpha', encoding: 'rgba', mode: 'frame', onContextLost: vi.fn(), connect,
    }, onStatus)
    stream.start()
    await vi.waitFor(() => expect(onStatus).toHaveBeenLastCalledWith('Live'))
    expect(connect).toHaveBeenCalledWith('mock:alpha')
    expect(WebSocketStub).not.toHaveBeenCalled()
    stream.dispose()
    expect(socket.readyState).toBe(3)
  })
})
