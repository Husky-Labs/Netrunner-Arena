# Rules Questions

Open ambiguities in the Comprehensive Rules encountered during implementation, each
implemented with the most conservative reading per spec §0.5 until resolved.

Format per entry:

```
## <short title>
- **Where:** file/module
- **Question:** the ambiguity
- **Conservative reading implemented:** what we did
- **Status:** open | resolved (<resolution + date>)
```

## Paid-ability windows outside the action phase (M3 scoping)

- **Where:** `packages/engine/src/phases/turn.ts` (`advance`), `packages/engine/src/actions/rezScore.ts`
- **Rule:** CR §5.6.1b, §5.6.2a, and §5.6.3b each grant the Corp a paid-ability
  window — in which they may rez non-ice cards and score agendas — in the
  draw phase (before the mandatory draw), every iteration of the action
  phase, and the discard phase (after discarding), respectively.
- **What we implemented:** `rez`/`score` are legal any time it's the Corp's
  turn and no prompt is pending (see `legalActions`), which covers the action
  phase correctly. However, `advance()` runs the draw phase (gain clicks →
  mandatory draw) and the no-discard-needed path of the discard phase
  straight through without stopping, so a bot/UI never actually gets offered
  those two specific windows — only the ever-present action-phase window.
- **Why this is the conservative reading:** those two extra windows only
  matter if state changed since the moment they'd open in a way that newly
  enables a rez or a score (e.g., an end-of-turn/start-of-turn trigger adds
  credits or advancement) — nothing that exists before M5's card scripts can
  do that, so no card in System Gateway is affected yet. Not stopping there
  is strictly more conservative than incorrectly *allowing* an action; it
  only under-offers a window, never over-offers one.
- **Status:** open — revisit when scripting M5 cards with turn-begin/end
  triggers that could make a rez or score newly available in one of these
  windows (e.g. anything that grants credits or advancement "when your turn
  begins"). At that point, `advance()` needs to actually pause in
  `corp-draw` (before the mandatory draw) and at the end of `corp-discard`,
  the same way it already pauses for `corp-action`.
