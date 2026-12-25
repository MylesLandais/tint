import { diff } from '@codemirror/merge'
import { ChangeSet, Text } from '@codemirror/state'

/** The smallest useful set of changes from one text to another. */
export function textChanges(from: string, to: string): ChangeSet {
  return ChangeSet.of(diff(from, to, { scanLimit: 2000 }).map(({ fromA, toA, fromB, toB }) => ({ from: fromA, to: toA, insert: Text.of(to.slice(fromB, toB).split('\n')) })), from.length)
}

export type TextMerge = { text: string; conflict: false } | { text: null; conflict: true }

/** Combine two edits of one base. Edits that touch the same lines are a
 * conflict, unless both made the same edit. Neither side is dropped. */
export function mergeText(base: string, mine: string, theirs: string): TextMerge {
  if (mine === theirs || theirs === base) return { text: mine, conflict: false }
  if (mine === base) return { text: theirs, conflict: false }
  const document = Text.of(base.split('\n'))
  const own = textChanges(base, mine), other = textChanges(base, theirs)
  const lines = (changes: ChangeSet) => {
    const ranges: [first: number, last: number][] = []
    changes.iterChangedRanges((from, to) => ranges.push([document.lineAt(from).number, document.lineAt(to).number]))
    return ranges
  }
  const changed = lines(other)
  if (lines(own).some(([first, last]) => changed.some(([from, to]) => first <= to && from <= last))) return { text: null, conflict: true }
  return { text: other.map(own).apply(own.apply(document)).toString(), conflict: false }
}
