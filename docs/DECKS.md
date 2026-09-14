# Decks

The preconstructed decks (spec §8) are in `packages/data/src/decks.ts`. Each identity plays exactly one (`deckForIdentity`), so choosing an identity on the home screen chooses its deck. The sim plays the same decks (`docs/AI_STATUS.md`).

Every list is an official Null Signal Games list, reproduced card for card; none are ours. `packages/data/test/decks.test.ts` checks each list's size and runs `validateDeck` (CR §1.4) on it.

## Tutorial: System Gateway starter decks

The default game in the app and the sim.

| Deck id | Identity | Cards | Source |
| --- | --- | --- | --- |
| `tutorial-catalyst` | The Catalyst: Convention Breaker | 30 | [Learn to Play: Runner](https://nullsignal.games/players/learn-to-play/learn-to-play-runner/); NetrunnerDB decklist `d71397b7-af7b-475c-8984-18360a64f6ee` (posted by Null Signal Games) |
| `tutorial-syndicate` | The Syndicate: Profit over Principle | 34 | [Learn to Play: Corp](https://nullsignal.games/players/learn-to-play/learn-to-play-corp/); NetrunnerDB decklist `0665c5c7-f7f1-4674-86b5-ca4e371888f2` (posted by Null Signal Games) |

- The official Corp starter deck is 34 cards, not the 30 spec §8 says.
- CR §1.4.1a makes the starter identities legal only with these decks, so the test exempts them from that one rule. Every other §1.4 rule holds (The Syndicate's 34 cards carry 14 agenda points).
- The Learn to Play guides play the first game to 6 agenda points. The engine always plays to 7.

## Standard: System Gateway-only sample decklists

One per faction identity, each legal under CR §1.4. By Grey "CritHitD20" Tongue, System Gateway's lead designer, from Null Signal Games' [Getting Started: Sample Decklists](https://nullsignal.games/players/getting-started-sample-decklists/) (the System Gateway-only section, not System Gateway + Elevation). The NetrunnerDB lists match the page.

| Deck id | Name | Identity | Cards | Influence | Agenda points | NetrunnerDB decklist |
| --- | --- | --- | --- | --- | --- | --- |
| `party-hard` | Party Hard | René "Loup" Arcemont (Anarch) | 40 | 14 / 15 | — | `4d5bc20d-5ff2-4792-bc79-226d3bb2de8f` |
| `stolen-goods` | Stolen Goods | Zahya Sadeghi (Criminal) | 40 | 14 / 15 | — | `e6cfb890-c28d-453b-a8aa-57cda3a7ebf8` |
| `planning-ahead` | Planning Ahead | Tāo Salonga (Shaper) | 40 | 15 / 15 | — | `d14197a6-74dd-47d0-a6e7-886d75153d8d` |
| `discretion-advised` | Discretion Advised | Haas-Bioroid: Precision Design | 44 | 15 / 15 | 18 | `2e178470-fafa-4dfd-b797-b2413b5cc613` |
| `advanced-yomi` | Advanced Yomi | Jinteki: Restoring Humanity | 44 | 15 / 15 | 18 | `c0122ed3-c9b7-446c-bf2b-01e207f22982` |
| `hyper-velocity` | Hyper Velocity | NBN: Reality Plus | 44 | 15 / 15 | 18 | `c8f08617-26df-4deb-8fab-415c9dddd9e1` |
| `quick-and-dirty` | Quick and Dirty | Weyland Consortium: Built to Last | 44 | 15 / 15 | 18 | `5c7d19c1-ce7b-40ab-811e-e4481078751c` |

- Party Hard runs 3 Carnivore and 3 Cookbook, and Stolen Goods 3 Pennyshaver. They're unique, which limits installed copies, not copies in a deck.
