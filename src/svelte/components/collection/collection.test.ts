import { fireEvent, render, screen, within } from '@testing-library/svelte'
import { describe, expect, it, vi } from 'vitest'
import CollectionGallery from './CollectionGallery.svelte'
import CollectionView from './CollectionView.svelte'
import EntityInspector from './EntityInspector.svelte'
import ViewSettings from './ViewSettings.svelte'
import MediaThumb from '../media/MediaThumb.svelte'
import DataTable from '../table/DataTable.svelte'
import {
  bindableFields, formatValue, gridStep, mediaSrcset, mediaUrl,
  type CollectionAsset, type CollectionField, type CollectionRenderer, type CollectionRow, type ViewSettingsDraft,
} from '../../../core/collection'

const field = (id: string, label: string, value_type: CollectionField['value_type'], extra: Partial<CollectionField> = {}): CollectionField => ({
  id, label, value_type, multiplicity: 'one', enum_values: null, ref_target: null, semantic_role: null,
  capabilities: { filter: ['eq'], sort: true, group: false, edit: false }, ...extra,
})

const fields: CollectionField[] = [
  field('g.title', 'Title', 'text', { semantic_role: 'core.title', capabilities: { filter: ['eq', 'contains'], sort: true, group: false, edit: false } }),
  field('g.platforms', 'Platform', 'entity_ref', { multiplicity: 'many', ref_target: 'Platform', capabilities: { filter: ['contains'], sort: false, group: false, edit: false } }),
  field('g.year', 'Year', 'integer', { multiplicity: 'optional', semantic_role: 'time.release', capabilities: { filter: ['eq', 'lt', 'gt'], sort: true, group: false, edit: false } }),
  field('g.status', 'Collection', 'enum', { enum_values: ['owned', 'missing'], capabilities: { filter: ['eq'], sort: true, group: true, edit: false } }),
  field('g.cover', 'Cover', 'asset_ref', { multiplicity: 'optional', semantic_role: 'media.poster', capabilities: { filter: ['is_null', 'is_not_null'], sort: false, group: false, edit: false } }),
  field('g.hero', 'Background', 'asset_ref', { multiplicity: 'optional', semantic_role: 'media.hero', capabilities: { filter: ['is_null', 'is_not_null'], sort: false, group: false, edit: false } }),
]

const asset = (sha: string, width = 640): CollectionAsset => ({
  asset_id: `asset:${sha}`, blob_digest: `sha256:${sha}`, role: 'box_front', width, height: 360, rendition_base: `/media/${sha}`,
})

const row = (id: string, title: string, year: number | null, hero: CollectionAsset | null): CollectionRow => ({
  entity: { entity_type: 'Game', id },
  values: {
    'g.title': title,
    'g.platforms': [{ entity_type: 'Platform', id: 'platform:wii', label: 'Wii' }],
    'g.year': year,
    'g.status': 'owned',
    'g.cover': hero,
    'g.hero': hero,
  },
})

const rows = [
  row('g1', 'Radiant Dawn', 2007, asset('a'.repeat(64))),
  row('g2', 'Awakening', 2012, null),
  row('g3', 'Thracia 776', null, null),
]

const renderers: CollectionRenderer[] = [
  { kind: 'table', leading_media: 'g.cover', columns: [{ field: 'g.title', width: null }, { field: 'g.platforms', width: null }, { field: 'g.status', width: null }] },
  { kind: 'gallery', variant: 'landscape', fit: 'cover', bindings: { title: 'g.title', image: 'g.hero', logo: null, subtitle: ['g.platforms', 'g.year'], badges: ['g.status'] } },
]

describe('collection core', () => {
  it('formats values by type and multiplicity', () => {
    expect(formatValue(fields[1], rows[0].values['g.platforms'])).toBe('Wii')
    expect(formatValue(fields[3], 'owned')).toBe('Owned')
    expect(formatValue(fields[2], null)).toBe('')
  })

  it('builds rendition URLs capped at the asset width', () => {
    expect(mediaUrl(asset('b'.repeat(64)), 320)).toBe(`/media/${'b'.repeat(64)}/w/320`)
    expect(mediaSrcset(asset('c'.repeat(64), 300))).toBe(`/media/${'c'.repeat(64)}/w/160 160w`)
  })

  it('steps through a grid by rows and columns', () => {
    expect(gridStep(0, 10, 4, 'ArrowDown')).toBe(4)
    expect(gridStep(9, 10, 4, 'ArrowDown')).toBe(9)
    expect(gridStep(5, 10, 4, 'ArrowUp')).toBe(1)
    expect(gridStep(3, 10, 4, 'End')).toBe(9)
    expect(gridStep(0, 0, 4, 'ArrowRight')).toBeNull()
    expect(gridStep(2, 10, 4, 'x')).toBeNull()
  })

  it('offers only type-compatible fields for a binding, preferring the role', () => {
    const media = bindableFields(fields, 'asset_ref', 'media.hero')
    expect(media.map((f) => f.id)).toEqual(['g.hero', 'g.cover'])
    expect(bindableFields(fields, 'asset_ref').every((f) => f.value_type === 'asset_ref')).toBe(true)
  })
})

describe('MediaThumb', () => {
  it('renders a placeholder for missing media and switches to it on error', async () => {
    const { container, rerender } = render(MediaThumb, { src: null, aspect: 'landscape', label: 'No art' })
    expect(container.querySelector('[data-state="missing"]')).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
    await rerender({ src: '/broken.png', aspect: 'landscape', label: 'No art' })
    const img = container.querySelector('img')!
    expect(img.getAttribute('loading')).toBe('lazy')
    await fireEvent.error(img)
    expect(container.querySelector('[data-state="error"]')).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('CollectionGallery', () => {
  it('shows each title exactly once, with or without artwork', () => {
    const config = renderers[1] as Extract<CollectionRenderer, { kind: 'gallery' }>
    render(CollectionGallery, { rows, fields, config, label: 'Games' })
    const grid = screen.getByRole('listbox', { name: 'Games' })
    for (const r of rows) {
      const title = String(r.values['g.title'])
      expect(within(grid).getAllByText(title)).toHaveLength(1)
    }
    expect(within(grid).getAllByText('Wii · 2007')).toHaveLength(1)
  })

  it('selects with the keyboard and moves between cards', async () => {
    const onSelect = vi.fn()
    const config = renderers[1] as Extract<CollectionRenderer, { kind: 'gallery' }>
    render(CollectionGallery, { rows, fields, config, selected: rows[0].entity, onSelect, label: 'Games' })
    const cards = screen.getAllByRole('option')
    expect(cards[0]).toHaveAttribute('tabindex', '0')
    expect(cards[0]).toHaveAttribute('aria-selected', 'true')
    await fireEvent.keyDown(cards[0], { key: 'ArrowRight' })
    expect(onSelect).toHaveBeenLastCalledWith(rows[1].entity)
    await fireEvent.keyDown(cards[1], { key: 'Enter' })
    expect(onSelect).toHaveBeenLastCalledWith(rows[1].entity)
  })
})

describe('CollectionGallery justified', () => {
  const config = { ...(renderers[1] as Extract<CollectionRenderer, { kind: 'gallery' }>), variant: 'justified' as const }

  it('sizes each card from its image aspect and keeps the shared card', () => {
    render(CollectionGallery, { rows, fields, config, label: 'Games' })
    const cards = screen.getAllByRole('option')
    expect(cards).toHaveLength(3)
    // 640x360 artwork is wider than the square cards without artwork.
    const widths = cards.map((card) => parseInt(card.style.width, 10))
    expect(widths[0]).toBeGreaterThan(widths[1])
    expect(screen.getAllByText('Wii · 2007')).toHaveLength(1)
  })

  it('falls back to media.width and media.height fields when there is no artwork', () => {
    const sized = [
      ...fields,
      field('g.w', 'Width', 'integer', { semantic_role: 'media.width' }),
      field('g.h', 'Height', 'integer', { semantic_role: 'media.height' }),
    ]
    const wide = { entity: { entity_type: 'Game', id: 'w' }, values: { 'g.title': 'Wide', 'g.hero': null, 'g.w': 2000, 'g.h': 1000 } }
    const tall = { entity: { entity_type: 'Game', id: 't' }, values: { 'g.title': 'Tall', 'g.hero': null, 'g.w': 1000, 'g.h': 2000 } }
    render(CollectionGallery, { rows: [wide, tall], fields: sized, config, label: 'Sized' })
    const [a, b] = screen.getAllByRole('option').map((card) => parseInt(card.style.width, 10))
    expect(a).toBeGreaterThan(b * 3)
  })

  it('navigates justified rows with the keyboard', async () => {
    const onSelect = vi.fn()
    render(CollectionGallery, { rows, fields, config, selected: rows[0].entity, onSelect, label: 'Games' })
    const cards = screen.getAllByRole('option')
    await fireEvent.keyDown(cards[0], { key: 'ArrowRight' })
    expect(onSelect).toHaveBeenLastCalledWith(rows[1].entity)
  })
})

describe('CollectionView', () => {
  it('opens from the title once and moves from the focused row before selection', async () => {
    const onSelect = vi.fn()
    const plain: CollectionRenderer = { kind: 'table', columns: [{ field: 'g.year', width: null }, { field: 'g.title', width: null }], leading_media: null }
    const { container } = render(CollectionView, { fields, rows, renderers: [plain], mode: 'table', onSelect, label: 'Games' })
    const title = screen.getByRole('button', { name: 'Open Radiant Dawn' })
    expect(title).toHaveTextContent(/^Radiant Dawn$/)
    expect(screen.queryByText('Open')).toBeNull()
    const resize = screen.getByRole('button', { name: /^Resize Title/ })
    const original = resize.getAttribute('aria-label')
    await fireEvent.keyDown(resize, { key: 'ArrowRight' })
    expect(resize.getAttribute('aria-label')).not.toBe(original)
    expect(onSelect).not.toHaveBeenCalled()
    expect(screen.getByText('No year')).toBeInTheDocument()
    const row = title.closest('tr')!
    expect(title.closest('th')).toHaveAttribute('scope', 'row')
    expect(row.tabIndex).toBe(0)
    await fireEvent.click(title)
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenLastCalledWith(rows[0].entity)
    row.focus()
    await fireEvent.keyDown(row, { key: 'ArrowDown' })
    expect(onSelect).toHaveBeenLastCalledWith(rows[1].entity)
    const second = container.querySelectorAll('tbody tr')[1]
    expect(second).toHaveFocus()
    await fireEvent.keyDown(second, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledTimes(3)
    expect(onSelect).toHaveBeenLastCalledWith(rows[1].entity)
  })

  it('distinguishes initial loading, empty and read-only rows without phantom actions', async () => {
    const base = { fields, rows: [], renderers, mode: 'table' as const, label: 'Games' }
    const { rerender } = render(CollectionView, { ...base, total: 4, loading: true })
    expect(screen.getByRole('status')).toHaveTextContent('Loading items')
    expect(screen.queryByText('4 items')).toBeNull()
    expect(screen.queryByText('Nothing to show.')).toBeNull()
    await rerender({ ...base, total: 0, loading: false })
    expect(screen.getByText('Nothing matches this view.')).toBeInTheDocument()
    await rerender({ ...base, rows, total: 3, loading: true })
    expect(screen.getByRole('table').closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Loading items')
    await rerender({ ...base, rows, total: 3, loading: false })
    expect(screen.getByRole('table').closest('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
    expect(screen.queryAllByRole('button', { name: /^Open / })).toHaveLength(0)
    expect(screen.getByText('Radiant Dawn').closest('tr')).not.toHaveAttribute('tabindex')
  })

  it('runs the table leading action without selecting the row', async () => {
    const onSelect = vi.fn()
    const onLeadingAction = vi.fn()
    const table = { ...renderers[0], leading_action: 'music.play_album' } as CollectionRenderer
    render(CollectionView, { fields, rows, renderers: [table], mode: 'table', onSelect, onLeadingAction, label: 'Catalog' })
    await fireEvent.click(screen.getByRole('button', { name: 'Play album: Radiant Dawn' }))
    expect(onLeadingAction).toHaveBeenCalledWith('music.play_album', rows[0])
    await fireEvent.click(screen.getByRole('button', { name: 'Play album: Awakening' }))
    expect(onLeadingAction).toHaveBeenLastCalledWith('music.play_album', rows[1])
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('shows plain leading media when the host handles no actions', () => {
    const table = { ...renderers[0], leading_action: 'music.play_album' } as CollectionRenderer
    render(CollectionView, { fields, rows, renderers: [table], mode: 'table', label: 'Catalog' })
    expect(screen.queryByRole('button', { name: /Play album/ })).toBeNull()
  })

  it('keeps one selection across table and gallery', async () => {
    const onSelect = vi.fn()
    const { rerender } = render(CollectionView, { fields, rows, renderers, mode: 'table', selected: rows[1].entity, onSelect, label: 'Catalog' })
    const table = screen.getByRole('table', { name: 'Catalog' })
    const selectedRow = table.querySelector('tr[data-active]')
    expect(selectedRow?.textContent).toContain('Awakening')
    await rerender({ fields, rows, renderers, mode: 'gallery', selected: rows[1].entity, onSelect, label: 'Catalog' })
    const option = screen.getByRole('option', { selected: true })
    expect(option.textContent).toContain('Awakening')
  })

  it('offers batch actions for checked rows and keeps rows that left the page checked', async () => {
    const onSelectionChange = vi.fn()
    const onBatchAction = vi.fn()
    const props = { fields, rows, renderers, mode: 'table' as const, label: 'Catalog', onSelectionChange, onBatchAction, batchActions: [{ id: 'export', label: 'Export' }, { id: 'archive', label: 'Archive', disabled: true, disabledReason: 'Read only' }] }
    const { rerender } = render(CollectionView, props)
    expect(screen.queryByRole('button', { name: 'Export' })).toBeNull()
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Select Awakening' }))
    expect(onSelectionChange).toHaveBeenLastCalledWith([rows[1].entity])

    const offPage = { entity_type: 'Game', id: 'elsewhere' }
    await rerender({ ...props, selection: [offPage] })
    expect(screen.getByText('1 selected')).toBeTruthy()
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Select Radiant Dawn' }))
    expect(onSelectionChange).toHaveBeenLastCalledWith([offPage, rows[0].entity])
    expect((screen.getByRole('button', { name: 'Archive' }) as HTMLButtonElement).disabled).toBe(true)
    await fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(onBatchAction).toHaveBeenCalledWith('export', [offPage])
    await fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onSelectionChange).toHaveBeenLastCalledWith([])
  })

  it('has no checkboxes unless the host handles a selection', () => {
    render(CollectionView, { fields, rows, renderers, mode: 'table', label: 'Catalog' })
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('renders typed cells, leading media and the mode switch', async () => {
    const onModeChange = vi.fn()
    const { container } = render(CollectionView, { fields, rows, renderers, mode: 'table', onModeChange, label: 'Catalog', total: 3 })
    expect(container.querySelectorAll('[data-tint-media-thumb]').length).toBe(1)
    expect(screen.getAllByText('Owned').length).toBe(3)
    expect(screen.getByText('3 items')).toBeInTheDocument()
    await fireEvent.click(screen.getByRole('button', { name: 'Gallery' }))
    expect(onModeChange).toHaveBeenCalledWith('gallery')
  })
})

describe('DataTable row navigation', () => {
  it('moves the active row with arrow keys', async () => {
    type R = { id: string; name: string }
    const data: R[] = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
    const onActiveRowChange = vi.fn()
    const { container } = render(DataTable, { rows: data, columns: [{ id: 'name', header: 'Name' }], rowId: 'id', label: 'Rows', activeRowId: 'a', onActiveRowChange } as never)
    const first = container.querySelector('tr[data-row-id="a"]') as HTMLElement
    expect(first.getAttribute('tabindex')).toBe('0')
    expect(container.querySelector('tr[data-row-id="b"]')?.getAttribute('tabindex')).toBe('-1')
    await fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(onActiveRowChange).toHaveBeenLastCalledWith('b')
    await fireEvent.keyDown(first, { key: 'End' })
    expect(onActiveRowChange).toHaveBeenLastCalledWith('c')
  })
})

describe('EntityInspector', () => {
  it('shows properties, media slots, provenance and actions', async () => {
    const onAction = vi.fn()
    const action = { id: 'request.add_to_wishlist', label: 'Add to wishlist', applies_to: 'Game', command: 'request.add_to_wishlist', capability: 'request.create' }
    render(EntityInspector, {
      entity: rows[0].entity, fields, values: rows[0].values,
      media: { hero: asset('a'.repeat(64)) }, provenance: { projection: 'games.household.catalog' },
      actions: [action], onAction,
    })
    expect(screen.getByRole('heading', { name: 'Radiant Dawn' })).toBeInTheDocument()
    expect(screen.getByText('2007')).toBeInTheDocument()
    expect(screen.getByText('Hero')).toBeInTheDocument()
    expect(screen.getByText('games.household.catalog')).toBeInTheDocument()
    await fireEvent.click(screen.getByRole('button', { name: 'Add to wishlist' }))
    expect(onAction).toHaveBeenCalledWith(action, rows[0].entity)
  })

  it('prompts when nothing is selected', () => {
    render(EntityInspector, { entity: null, fields })
    expect(screen.getByText('Select an item to see its details.')).toBeInTheDocument()
  })
})

describe('ViewSettings', () => {
  const draft: ViewSettingsDraft = { density: 'compact', renderers: [...renderers], filters: [], sort: [] }

  it('limits artwork choices to media fields and filter conditions to each field', async () => {
    const onChange = vi.fn()
    render(ViewSettings, { fields, draft: { ...draft, filters: [{ field: 'g.platforms', op: 'contains', value: 'Wii' }] }, onChange })
    const artwork = screen.getByLabelText('Artwork') as HTMLSelectElement
    expect([...artwork.options].map((o) => o.value)).toEqual(['', 'g.cover', 'g.hero'])
    const condition = screen.getByLabelText('Condition') as HTMLSelectElement
    expect([...condition.options].map((o) => o.value)).toEqual(['contains'])
    const sortBy = screen.getByLabelText('Sort by') as HTMLSelectElement
    expect([...sortBy.options].map((o) => o.value)).not.toContain('g.platforms')
  })

  it('offers save scopes the viewer is allowed to use', async () => {
    const onSave = vi.fn()
    const { rerender } = render(ViewSettings, { fields, draft, onChange: vi.fn(), onSave })
    expect(screen.queryByRole('button', { name: 'Update shared view' })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'Apply for me' }))
    expect(onSave).toHaveBeenCalledWith('personal')
    await rerender({ fields, draft, onChange: vi.fn(), onSave, canEditShared: true, canSaveNew: true })
    await fireEvent.click(screen.getByRole('button', { name: 'Update shared view' }))
    expect(onSave).toHaveBeenLastCalledWith('shared')
  })
})
