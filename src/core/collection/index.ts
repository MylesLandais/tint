// Portable collection presentation contracts.
//
// These types describe what a collection renderer receives: typed field
// descriptors, rows keyed by a canonical entity reference, renderer bindings
// and media references. They deliberately use the same field names as the
// host's wire format (snake_case) so a host can adapt its generated contract
// with a compile-time assignability check instead of a hand-written mirror.
// Execution, authorization, cursors and media resolution stay with the host.

import type { GraphDocument } from '../graph/document'

export { aspectOf, justify, justifiedStep, type JustifiedBox, type JustifiedRow, type JustifyOptions } from './justify'

export type CollectionValueType =
  | 'text' | 'number' | 'integer' | 'boolean' | 'date' | 'date_time'
  | 'interval' | 'enum' | 'entity_ref' | 'asset_ref' | 'json'

export type CollectionMultiplicity = 'one' | 'optional' | 'many'

export type CollectionFilterOp =
  | 'eq' | 'ne' | 'lt' | 'lte' | 'gt' | 'gte' | 'contains' | 'in' | 'is_null' | 'is_not_null'

export type CollectionField = {
  id: string
  label: string
  value_type: CollectionValueType
  multiplicity: CollectionMultiplicity
  enum_values: readonly string[] | null
  ref_target: string | null
  semantic_role: string | null
  capabilities: { filter: readonly CollectionFilterOp[]; sort: boolean; group: boolean; edit: boolean }
}

export type CollectionEntityRef = { entity_type: string; id: string }

/** A related entity as carried in a row value. */
export type CollectionRefValue = CollectionEntityRef & { label?: string | null }

/** A resolved media slot. `rendition_base` is a host URL; see `mediaUrl`. */
export type CollectionAsset = {
  asset_id: string
  blob_digest: string
  role: string
  width: number | null
  height: number | null
  rendition_base: string
}

export type CollectionRow = {
  entity: CollectionEntityRef
  values: Readonly<Record<string, unknown>>
}

export type GalleryVariant = 'poster' | 'landscape' | 'square' | 'compact' | 'justified'
export type MediaFit = 'cover' | 'contain'
export type CollectionDensity = 'compact' | 'comfortable' | 'spacious'

export type CollectionRenderer =
  | {
      kind: 'table'
      leading_media: string | null
      columns: readonly { field: string; width: number | null }[]
      /** Action run on a row when its leading media is activated. */
      leading_action?: string
    }
  | {
      kind: 'gallery'
      variant: GalleryVariant
      fit: MediaFit
      bindings: { title: string; image: string | null; logo: string | null; subtitle: readonly string[]; badges: readonly string[] }
    }
  | { kind: 'graph'; node_label: string; relationships: readonly string[]; max_nodes: number }

export type CollectionRendererKind = CollectionRenderer['kind']

export type CollectionAction = { id: string; label: string; applies_to: string; command: string; capability: string }

export type CollectionGraph = {
  nodes: readonly { entity: CollectionEntityRef; label?: unknown }[]
  edges: readonly { from: string; to: string; field: string }[]
}

export type ViewFilterDraft = { field: string; op: CollectionFilterOp; value: unknown }
export type ViewSortDraft = { field: string; direction: 'asc' | 'desc'; nulls: 'first' | 'last' }
/** The editable parts of a saved view. */
export type ViewSettingsDraft = {
  density: CollectionDensity
  renderers: CollectionRenderer[]
  filters: ViewFilterDraft[]
  sort: ViewSortDraft[]
}
/** Where a settings change goes: the shared view, a new view, or only this viewer. */
export type ViewSaveScope = 'shared' | 'new' | 'personal'

/** Media states a thumbnail can be in. */
export type MediaState = 'loading' | 'loaded' | 'missing' | 'error'

export const entityKey = (ref: CollectionEntityRef): string => `${ref.entity_type}:${ref.id}`

export const sameEntity = (a: CollectionEntityRef | null | undefined, b: CollectionEntityRef | null | undefined): boolean =>
  Boolean(a && b && a.entity_type === b.entity_type && a.id === b.id)

export function isAsset(value: unknown): value is CollectionAsset {
  return Boolean(value && typeof value === 'object' && typeof (value as CollectionAsset).rendition_base === 'string')
}

export function isRef(value: unknown): value is CollectionRefValue {
  return Boolean(value && typeof value === 'object' && typeof (value as CollectionRefValue).id === 'string'
    && typeof (value as CollectionRefValue).entity_type === 'string')
}

/** Rendition widths a host serves, smallest first. */
export const RENDITION_WIDTHS = [160, 320, 640] as const

/** URL for an asset at a rendition width (`<base>/w/<width>`). */
export const mediaUrl = (asset: CollectionAsset, width: number): string => `${asset.rendition_base}/w/${width}`

/** `srcset` across the rendition widths, capped at the asset's own width. */
export function mediaSrcset(asset: CollectionAsset): string {
  const widths = RENDITION_WIDTHS.filter((w, i) => i === 0 || asset.width == null || w <= asset.width)
  return widths.map((w) => `${mediaUrl(asset, w)} ${w}w`).join(', ')
}

/** Text for one scalar value, by value type. */
export function formatScalar(field: CollectionField, value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (isRef(value)) return String(value.label ?? value.id)
  switch (field.value_type) {
    case 'boolean': return value ? 'Yes' : 'No'
    case 'integer':
      if (field.semantic_role === 'time.duration_ms' && typeof value === 'number') return formatDuration(value)
      return typeof value === 'number' ? (field.semantic_role?.startsWith('time.') ? String(value) : value.toLocaleString()) : String(value)
    case 'number': return typeof value === 'number' ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(value)
    case 'enum': return humanize(String(value))
    default: return String(value)
  }
}

export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

export const humanize = (s: string): string => {
  const spaced = s.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** Values of a field as a list (empty for null). */
export function valuesOf(value: unknown): unknown[] {
  if (value === null || value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

/** Text for a field value of any multiplicity, joined. */
export function formatValue(field: CollectionField, value: unknown): string {
  return valuesOf(value).map((v) => formatScalar(field, v)).filter(Boolean).join(', ')
}

/** Next index for arrow-key navigation in a grid with `columns` columns. */
export function gridStep(index: number, count: number, columns: number, key: string): number | null {
  if (count === 0) return null
  const cols = Math.max(1, columns)
  const at = Math.min(Math.max(index, 0), count - 1)
  switch (key) {
    case 'ArrowRight': return Math.min(count - 1, at + 1)
    case 'ArrowLeft': return Math.max(0, at - 1)
    case 'ArrowDown': return Math.min(count - 1, at + cols)
    case 'ArrowUp': return Math.max(0, at - cols)
    case 'Home': return 0
    case 'End': return count - 1
    default: return null
  }
}

/** Fields a binding slot accepts: by value type, then semantic role prefix. */
export function bindableFields(fields: readonly CollectionField[], valueType: CollectionValueType, rolePrefix?: string): CollectionField[] {
  return fields
    .filter((f) => f.value_type === valueType)
    .sort((a, b) => Number(Boolean(rolePrefix && b.semantic_role?.startsWith(rolePrefix))) - Number(Boolean(rolePrefix && a.semantic_role?.startsWith(rolePrefix))))
}

/**
 * A collection neighborhood as a graph document for the Tint graph views.
 * Node ids are entity ids, so graph selection maps back to an entity.
 */
export function toGraphDocument(graph: CollectionGraph, roots: ReadonlySet<string>): GraphDocument {
  const port = [{ id: 'link', key: 'link', direction: 'bidirectional', cardinality: 'multiple' }] as const
  return {
    schemaVersion: '1',
    id: 'collection-neighborhood',
    revision: String(graph.nodes.length),
    nodes: graph.nodes.map((n, i) => ({
      id: n.entity.id,
      kind: roots.has(n.entity.id) ? 'collection.root' : `collection.${n.entity.entity_type.toLowerCase()}`,
      position: { x: (i % 12) * 80, y: Math.floor(i / 12) * 80 },
      presentation: { label: typeof n.label === 'string' ? n.label : n.entity.id, description: n.entity.entity_type },
      configuration: { entity: n.entity },
      ports: port,
    })),
    edges: graph.edges.map((e, i) => ({
      id: `${e.from}->${e.to}#${i}`,
      source: { nodeId: e.from, portId: 'link' },
      target: { nodeId: e.to, portId: 'link' },
      kind: e.field,
    })),
    groups: [],
    metadata: {},
  }
}
