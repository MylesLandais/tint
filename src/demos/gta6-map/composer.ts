import { DEMO_ATTACHMENTS, type ObjectiveProgress } from '../../core/presentation'
import type { AttachmentPreset } from '../../svelte/components/attachments'

export const attachmentPresets: AttachmentPreset[] = [
  { id: 'sample-img', label: 'Sample image', attachment: DEMO_ATTACHMENTS['asset.demo.screenshot'] },
  { id: 'sample-clip', label: 'Sample clip', attachment: DEMO_ATTACHMENTS['asset.demo.clip'] },
]

export const crewOwners: ObjectiveProgress['ownerRef'][] = [
  { kind: 'group', id: 'group.crew.alpha', label: 'Crew Alpha (Shared)' },
  { kind: 'individual', id: 'crew.editor', label: 'My progress' },
]
