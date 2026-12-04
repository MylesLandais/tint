import { describe, expect, it, vi } from 'vitest'
import { createMockPresentationClient, type PresentationCommand } from '../../core/presentation'
import { createSatisfactoryClient } from './satisfactoryClient'

const frame = { id: 'frame.satisfactory.massage2ab', revision: '1' }

const backends = [
  {
    name: 'Satisfactory',
    viewId: 'satisfactory.map',
    frame,
    create(key: string) {
      const client = createSatisfactoryClient({ source: 'test', build: '1', frame_ref: frame, units: 'm', count: 0, nodes: [] }, key)
      return { dispatch: client.dispatchCommand, snapshot: () => client.buildSnapshot({ items: [] }, false) }
    },
  },
  {
    name: 'GTA',
    viewId: 'gta6.map',
    frame: { id: 'frame.gta6.gtadb', revision: '1' },
    create(key: string) {
      const client = createMockPresentationClient({ storageKey: key })
      return { dispatch: client.dispatchCommand, snapshot: () => client.queryView({ viewId: 'gta6.map' }) }
    },
  },
]

describe.each(backends)('$name map storage', backend => {
  const command: Extract<PresentationCommand, { type: 'annotation.create' }> = {
    type: 'annotation.create',
    operationId: 'qc-storage',
    payload: {
      viewId: backend.viewId, frameRef: backend.frame, partitionId: 'overworld', kind: 'post',
      title: 'Retryable post', body: '', geometry: { kind: 'point', position: [0, 0] },
    },
  }

  it('rolls back an unwritable edit and accepts the same operation once on retry', async () => {
    const key = 'test.quota.' + backend.name
    localStorage.removeItem(key)
    const client = backend.create(key)
    const before = await client.snapshot()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('quota') })
    expect(await client.dispatch(command)).toMatchObject({ ok: false, code: 'STORAGE_ERROR' })
    expect(await client.snapshot()).toMatchObject({ items: before.items, snapshot: { eventCursor: before.snapshot.eventCursor } })
    expect(localStorage.getItem(key)).toBeNull()
    setItem.mockRestore()
    expect(await client.dispatch(command)).toMatchObject({ ok: true })
    expect((await backend.create(key).snapshot()).items).toHaveLength(before.items.length + 1)
  })

  it('does not save session-only attachments or overwrite newer edits from a second tab', async () => {
    const key = 'test.concurrent.' + backend.name
    localStorage.removeItem(key)
    const a = backend.create(key)
    const b = backend.create(key)
    expect(await a.dispatch({
      ...command,
      payload: { ...command.payload, attachments: [{ kind: 'image', id: 'local', title: 'photo', status: 'ready', url: 'blob:session-only' }] },
    })).toMatchObject({ ok: false, code: 'STORAGE_ERROR' })
    expect(await a.dispatch(command)).toMatchObject({ ok: true })
    const saved = localStorage.getItem(key)
    expect(await b.dispatch(command)).toMatchObject({ ok: false, code: 'STORAGE_ERROR' })
    expect(localStorage.getItem(key)).toBe(saved)
  })
})
