import type { CommandReceipt, PresentationCommand } from './contracts'

/** Keep an edit from overwriting a newer snapshot saved by another demo tab. */
export function openLocalCache(key: string) {
  let saved: string | null = null
  try {
    saved = globalThis.localStorage.getItem(key)
  } catch {
    // An inaccessible store can still display the initial map. Writes report failure.
  }
  return {
    get saved() { return saved },
    write(value: unknown, operationId: string): CommandReceipt | null {
      try {
        if (globalThis.localStorage.getItem(key) !== saved) {
          return { ok: false, operationId, code: 'STORAGE_ERROR', message: 'Another tab changed this map. Reload to use the latest saved edits.' }
        }
        const serialized = JSON.stringify(value)
        globalThis.localStorage.setItem(key, serialized)
        saved = serialized
        return null
      } catch {
        return { ok: false, operationId, code: 'STORAGE_ERROR', message: 'Could not save this edit in browser storage. Free up space or use a smaller attachment and retry.' }
      }
    },
  }
}

export function checkPersistentAttachments(command: PresentationCommand): CommandReceipt | null {
  if (command.type === 'annotation.create' && command.payload.attachments?.some(a => a.url?.startsWith('blob:') || a.posterUrl?.startsWith('blob:'))) {
    return { ok: false, operationId: command.operationId, code: 'STORAGE_ERROR', message: 'This attachment is only available for this session. Remove it or choose a smaller file to save the post.' }
  }
  return null
}
