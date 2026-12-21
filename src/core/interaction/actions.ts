/** One thing a person can do with a record, message part or selection. Tint
 * draws it and reports the ID; the host decides what it does and who may. */
export type ActionDescriptor = {
  id: string
  label: string
  /** At most one primary action in a group. */
  emphasis?: 'primary' | 'secondary'
  disabled?: boolean
  /** Why the action is unavailable. Shown when `disabled`. */
  disabledReason?: string
}
