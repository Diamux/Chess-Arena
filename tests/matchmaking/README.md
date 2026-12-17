# Stockfish pairing test, 2.12.1

**Finding.** The switch changes pairing decisions. It did not consistently reduce the distance from a 50% score. Keep it optional. The previous synthetic experiment assumed a probabilistic relation between Elo and results. The engine games below do not use that assumption.

| Series | Off games | On games | Off distance (pp) | On distance (pp) |
| --- | ---: | ---: | ---: | ---: |
| 0 | 167 | 169 | 6.020 | 5.816 |
| 1 | 165 | 167 | 6.556 | 6.485 |
| 2 | 170 | 169 | 5.458 | 5.481 |
| 3 | 169 | 171 | 5.756 | 6.639 |
| Combined | 671 | 676 | 5.947 | 6.106 |

The distance is the mean of the absolute deviations of 48 individual bot-series scores from 50%, weighted equally. Score is (wins + half the draws) divided by games. The [player table](results.csv) also gives outright win rates. A separate 170-game pilot with the 2.12.0 target enabled in series 0 yielded 6.250 pp. It is excluded from both combined rows.

| Measure | Off | On |
| --- | ---: | ---: |
| Draws | 138 | 126 |
| Mean absolute pre-game rating gap | 26.57 | 26.25 |
| Maximum absolute gap | 99.51 | 99.43 |
| Highest vs lowest | 0 | 0 |
| Distinct move sequences | 275 | 282 |

## Protocol

- Each series ran twice from identical starting conditions with the bundled single-threaded Stockfish 17.1 Lite WASM, six tables, 16 MiB hash per worker, one principal variation and a new-game reset. The engine chose every move after the first two plies. No time forfeits, personality adjustments or synthetic results. All games ended under the app's board rules.
- Each arm used 12 bots (B01 to B12) and 30 pairing rounds. Each successive pair of bot IDs used search depths 1 through 6 in series 0 and 2 through 7 in the others. For zero-based bot index i and series s, starting Elo was 1500 + 12 × (i − 5.5) + 4 × s for even i and the same base minus 4 × s for odd i. All bots started as established players with empty recent form. Elo updated after every round with K = 32.
- One opening per round, starting at index 3 × s and cycling through e4 e5, d4 d5, c4 e5, Nf3 d5, e4 c5, d4 Nf6, e4 e6, c4 c5, Nf3 Nf6, e4 c6, d4 e6 and e4 d6. The same colors and opponents in the same round of paired series produced identical moves in all 240 matching fixtures.
- Used the app's queue selection and history functions with default settings, zero rest and a simulated ten seconds between rounds. Unmatched bots waited. Replaying all 1,347 pairings with the final code reproduced the schedules. Recomputing each on-arm round after round five with the switch off and other state held constant changed the ordered pairing list in 36 of 100 rounds.
- Games repeat because depth and openings are fixed. These are short searches and overlapping schedules. They do not establish a general effect at longer time controls. Zero extreme pairings also occurred in the control. Dedicated tests cover the safety limits when intermediate players are busy and after long waits.
