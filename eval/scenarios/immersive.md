# FE-019 and FE-020 · Active tabletop review

Use the [review protocol](../reviewer.md) with separate implementation and
review sessions. Start each task from a fresh checkout and the same supplied
visual references. Keep the previous implementation and its scores out of the
initial prompt. Record the Tint revision and whether the guide was available.

## FE-019 · Inspect a card during play

Start with two participants, an active turn, an illustrated hand, cards in play
and a spectator. Read a visible card's rules while retaining the active turn.
Open chat, type a draft, switch back to the inspector and resume play.

- The whole pane belongs to the play area, with one compact navigation row.
  Compare usable board height before and after at 997 × 878.
- Hover previews do not capture dragging. Keyboard selection opens the same
  visible details. Escape closes the topmost layer and restores focus.
- The draft survives. A spectator receives neither private card metadata nor
  private image requests. Verify by inspecting the host's network traffic.

## FE-020 · Move between adjacent creatures

Place two creatures by a ladder and select one. Open quick actions, preview an
area effect, zoom and switch target using only the keyboard. Repeat on a
360 CSS pixel touch viewport with enlarged text.

- Both creatures, the ladder and the zoom controls remain reachable.
- A label yields to the inspector before it covers a required target.
- Cancel preserves selection and consumes no game action. Moving a dock never
  remounts the engine or duplicates a listener.

## Evidence

Use the [standard viewports](README.md) in both schemes. Capture the active
state and the most crowded state. Report first-pass acceptance, corrections,
time, local CSS and custom hit testing. Record automated checks and human
visual judgment separately. The [browser fixture](../../e2e/immersive.spec.ts)
covers the shared layout, keyboard, touch and accessibility subset only.
