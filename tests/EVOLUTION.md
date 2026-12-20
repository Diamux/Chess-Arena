# Personality and learning checks for 3.0.0

Serve the repository root over HTTP and open tests/index.html. Wait for the regression suite, then expand Personality lab. The lab runs without the live club. Allow several minutes on a laptop. The selectors depend on the exact Stockfish build and the candidate list.

## Identical positions

The lab samples 500 distinct positions from the first 512 bundled games, with at least six legal moves. Stockfish 17.1 Lite supplies six candidates at depth 6 once per position. All eight selectors see those same rows. The move comparison counts agreement on each position. Agreement includes positions with only one acceptable candidate. The sample comes from historical games and is not a curated set of equally frequent motifs.

The following figures come from the release run. The first two columns count changes from the engine’s move. The remaining columns summarize V2. Pressure, own safety and centre count cumulative changes in the corresponding board features. They are separate units. Loss uses the candidate search and is summed across all 500 positions.

| Style | V1 changes | V2 changes | Checks | Captures | Pressure | Safety | Centre | Loss (cp) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Balanced | 100 | 67 | 38 | 93 | 132.25 | 48.75 | 122.5 | 194 |
| Aggressive | 167 | 186 | 50 | 86 | 330 | -16.75 | 135.5 | 2171 |
| Defensive | 126 | 112 | 36 | 93 | 69 | 76.25 | 92.5 | 860 |
| Positional | 153 | 168 | 40 | 96 | 159 | 45.5 | 258.5 | 1849 |
| Tactical | 174 | 152 | 55 | 100 | 218.75 | 10.75 | 127 | 1521 |
| Gambit | 193 | 182 | 43 | 86 | 239.75 | -4.75 | 177.5 | 2539 |
| Counterattack | 177 | 98 | 41 | 95 | 177.25 | 55 | 148.5 | 649 |
| Materialist | 101 | 89 | 42 | 100 | 114.5 | 60.75 | 113 | 435 |

The aggressive profile gains more pressure at the expense of safety. The positional profile gains the most centre control. Tactical gives the most checks. Captures alone cannot identify a sound gambit, a favourable trade or a successful counterattack. Tactical and Aggressive agreed on 457 of 500 moves before tuning. Giving Tactical more weight on concrete targets and continuations reduced agreement to 367 and its total loss from 1735 to 1521 cp. Aggressive and Defensive agreed on 289 moves. Counterattack and Balanced still agreed on 446.

The lab repeats the selection with full standard experience in isolation, using no opening, error or rival memory. The following totals use the same positions and candidate lists. Offers measure material risk with compensation. Counters measure combined defence and threats. Gains measure the projected material change. These three quantities come from the selector itself and only check its internal preferences. They do not independently establish a correct sacrifice or counterattack.

| Profile and signal | New | Full experience | Loss before → after (cp) |
| --- | ---: | ---: | ---: |
| Balanced, deviations | 67 | 59 | 194 → 120 |
| Aggressive, pressure | 330 | 292.75 | 2171 → 1470 |
| Defensive, safety | 76.25 | 53.75 | 860 → 540 |
| Positional, centre | 258.5 | 233 | 1849 → 1182 |
| Tactical, checks plus captures | 155 | 154 | 1521 → 970 |
| Gambit, offers | 44.10 | 38.41 | 2539 → 1366 |
| Counterattack, counters | 28.29 | 27.31 | 649 → 424 |
| Materialist, gains | 69.46 | 62.17 | 435 → 311 |

Full experience still favoured pressure for Aggressive, safety for Defensive and centre control for Positional. Counterattack exceeded Balanced on its own signal (27.31 vs 24.27), though Tactical scored higher still (29.75). No test guarantees a distinct move when only one candidate is safe.

## What was learned

The second pass plays the aggressive selector with a player context, opening memory and rival adaptation disabled. It compares each deviation with a depth 10 search and a forced search for the played move. It then records losses of at least 65 cp and repeats the same decision. The test asserts the original personality is unchanged.

Of 189 deviations, 29 met the threshold. Six repeated after review. Of the 28 positions with comparable numeric evaluations for both choices, total loss dropped from 3351 to 1675 cp. This measures exact recall on positions just reviewed. It cannot establish transfer to unfamiliar positions or an Elo gain. The context includes a strategic plan, so its counts need not equal the first pass.

The console command `await Arena.testCareer(100)` plays 100 fresh games between two fixed profiles with the rating-gap filter disabled. The test checks snapshots, player validation, the number of completed games and immutable profile settings at each checkpoint. The separate 5000-update regression exercises saturation on a repeated synthetic decision. It does not play 5000 games.

A sensitivity check on the same 500 positions varied only the experience input for the aggressive player. At 0, 100, 1000 and 5000 game equivalents, summed shallow loss was 2217, 1949, 1690 and 1487 cp. The number of checks was 49, 47, 46 and 46. Some style intensity is lost as the quality penalty increases. These are simulated experience levels.

## Colour-reversed league

Run `await Arena.testLeague(50,3,1)` from the test page console. The run takes 28 unordered pairings times 50 opening indices times two colours. Index zero starts from the initial position. Other indices use the first four half-moves of library row `(index * 71) % 512`. Opening lines can recur. All subsequent moves are calculated afresh, with four candidates, no learning and the same seed per opening index. Each game logs both players, index, result and length. For parallel runs, use separate pages and the optional zero-based shard number and shard count.

The first run revealed a large spread in scores between styles. The second uses a shared 18 cp maximum loss at depths 1–3. The paired results are in [league-results.csv](league-results.csv). Neither run calibrates playing strength at normal tournament depths. Repeated openings and deterministic continuations make these observations correlated.

Each style played 700 games per run. Scores count draws as half a point.

| Style | Before limit | With 18 cp limit |
| --- | ---: | ---: |
| Balanced | 51.86% | 54.36% |
| Aggressive | 43.50% | 43.36% |
| Defensive | 52.71% | 54.50% |
| Positional | 45.14% | 48.57% |
| Tactical | 43.36% | 41.71% |
| Gambit | 44.43% | 46.71% |
| Counterattack | 56.79% | 54.43% |
| Materialist | 62.21% | 56.36% |

The spread fell from 18.85 to 14.65 percentage points using the rounded scores. Tactical remained the weakest at depth 3. The later change to Tactical requires depth 4 or higher and does not apply to either league run.

## Storage and interface

The isolated tests/archive.html accepts ?25000 and ?50000 as alternatives to 10000 games. Runs at all three sizes verified reloading, rating changes, backup move lists and selected replays. They reuse one 70-ply game, so disk usage is not representative of a detailed archive. Separate browser checks exercised compressed round trips with 100, 500 and 1000 player profiles, a four-player 2.20.0 upgrade and a fresh club with review tasks. Use tests/layout.html for both languages at four widths.
