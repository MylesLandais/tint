import { diff, type Change } from '@codemirror/merge'
import { ChangeSet, Text } from '@codemirror/state'

/** CodeMirror stores LF internally; normalize CRLF so diffs and merges agree with the buffer. */
export const normalizeLineEndings = (text: string): string => text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text

function toChangeSet(changes: readonly Change[], fromLen: number, to: string): ChangeSet {
  return ChangeSet.of(changes.map(({ fromA, toA, fromB, toB }) => ({ from: fromA, to: toA, insert: Text.of(to.slice(fromB, toB).split('\n')) })), fromLen)
}

/** The smallest useful set of changes from one text to another. */
export function textChanges(from: string, to: string): ChangeSet {
  const a = normalizeLineEndings(from), b = normalizeLineEndings(to)
  return toChangeSet(diff(a, b, { scanLimit: 2000 }), a.length, b)
}

export type TextMerge = { text: string; conflict: false } | { text: null; conflict: true }

/** Combine two edits of one base. Edits that touch the same lines are a
 * conflict, unless both made the same edit. Neither side is dropped. */
export function mergeText(base: string, mine: string, theirs: string): TextMerge {
  const b = normalizeLineEndings(base), m = normalizeLineEndings(mine), t = normalizeLineEndings(theirs)
  if (m === t || t === b) return { text: m, conflict: false }
  if (m === b) return { text: t, conflict: false }
  const document = Text.of(b.split('\n'))
  const ownDiff = diff(b, m, { scanLimit: 2000 }), otherDiff = diff(b, t, { scanLimit: 2000 })
  const same = (x: Change, y: Change) => x.fromA === y.fromA && x.toA === y.toA && m.slice(x.fromB, x.toB) === t.slice(y.fromB, y.toB)
  // Skip identical hunks on both sides so a per-change revert or shared edit is not a conflict.
  const ownUnique = ownDiff.filter((x) => !otherDiff.some((y) => same(x, y)))
  const otherUnique = otherDiff.filter((y) => !ownDiff.some((x) => same(x, y)))
  const own = toChangeSet(ownDiff, b.length, m)
  const ownCheck = toChangeSet(ownUnique, b.length, m)
  const other = toChangeSet(otherUnique, b.length, t)
  const lines = (changes: ChangeSet) => {
    const ranges: [first: number, last: number][] = []
    changes.iterChangedRanges((from, to) => ranges.push([document.lineAt(from).number, document.lineAt(to).number]))
    return ranges
  }
  const changed = lines(other)
  if (lines(ownCheck).some(([first, last]) => changed.some(([from, to]) => first <= to && from <= last))) return { text: null, conflict: true }
  return { text: other.map(own).apply(own.apply(document)).toString(), conflict: false }
}
