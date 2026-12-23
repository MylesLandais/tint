import { describe, expect, it } from 'vitest'
import { filterTree, toTreeSet, toggleTreeId, visibleTreeEntries } from './model'

const nodes = [
  { id: 'album', children: [{ id: 'track-a' }, { id: 'track-b' }] },
  { id: 'other' },
]

describe('tree model', () => {
  it('flattens only expanded branches with parent and first-child links', () => {
    expect(visibleTreeEntries(nodes, [])).toMatchObject([
      { id: 'album', parentId: null, depth: 0, hasChildren: true },
      { id: 'other', parentId: null, depth: 0, hasChildren: false },
    ])
    expect(visibleTreeEntries(nodes, new Set(['album']))).toMatchObject([
      { id: 'album', firstChildId: 'track-a' },
      { id: 'track-a', parentId: 'album', depth: 1 },
      { id: 'track-b', parentId: 'album', depth: 1 },
      { id: 'other', parentId: null },
    ])
  })

  it('toggles controlled id collections without mutating them', () => {
    const selected = new Set(['track-a'])
    expect(toggleTreeId(selected, 'track-b')).toEqual(['track-a', 'track-b'])
    expect(toggleTreeId(selected, 'track-a')).toEqual([])
    expect(toTreeSet(selected)).not.toBe(selected)
    expect([...selected]).toEqual(['track-a'])
  })
})

describe('filterTree', () => {
  type Entry = { id: string; children?: Entry[] }
  const nodes: Entry[] = [
    { id: 'quests', children: [{ id: 'current', children: [{ id: 'v1' }, { id: 'v2' }] }, { id: 'board' }] },
    { id: 'battle', children: [{ id: 'flee' }] },
  ]
  it('keeps and opens the parents of a match', () => {
    const { nodes: left, expandedIds } = filterTree(nodes, ({ id }) => id === 'v2')
    expect(left).toEqual([{ id: 'quests', children: [{ id: 'current', children: [{ id: 'v2' }] }] }])
    expect(expandedIds).toEqual(['current', 'quests'])
  })
  it('keeps the children of a matching parent without opening it', () => {
    expect(filterTree(nodes, ({ id }) => id === 'battle')).toEqual({ nodes: [nodes[1]], expandedIds: [] })
    expect(filterTree(nodes, () => false).nodes).toEqual([])
  })
})
