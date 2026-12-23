# Chess Arena · SzachArena 3.2.0

Run a chess club in your browser. Watch Stockfish play both sides, organize tournaments or play against the engine. The interface supports Polish and English.

[Open Chess Arena](https://diamux.github.io/Chess-Arena/)

## Start offline

1. Extract the entire ZIP into a writable folder and keep the folder structure intact.
2. Open **index.html** directly in a modern browser with WebAssembly and Web Workers. No installation, server, database service or account is required.
3. Choose PL or EN. Start a quick match or open Players to create a group of bots.
4. To play as White, select **Play the computer**. Set a local display name in Settings or play as a guest. Practice uses Stockfish skill 6. Leaving the page ends this unrated, unsaved game.

## Follow a tournament

Choose **Show from** to keep a round and every later round visible. Select **Follow** beside a player to highlight their path. Dashed lines show possible advances. Use **Find in bracket** to return to the current or last series. The selection lasts until the page reloads.

Open a live game and choose **Followed player** or **Same series** under **After the game**. Each result names the winner and links to a replay. Scores keep the same player order as colors switch. Select **Stay on result** to stop automatic switching.

## What you can do

In Quick match, choose a style and up to two different specialities for each side. Expand Temperament to tune risk, intensity and other preferences. Perfect always uses Stockfish’s choice. For a rated game, create two players and open New match.

Save a combination in Player Creator to reuse it in a match or in Bulk add players. The player list, rankings and statistics group players by their base style. Old presets keep their original settings.

## Find your way around the code

| Folder | Contents |
| --- | --- |
| js/pages and js/ui | Screens and shared controls |
| js/players and js/engine | Profiles, learning and move selection |
| js/game and js/tournaments | Game rules, queues, pairings and prizes |
| js/storage and schemas | Saves, imports, backups and data formats |
| js/ratings and js/data | Ratings, reports, game library and release notes |
| js/core and js/i18n | Shared utilities and translations |
| css and assets | Layout, controls, pieces and sounds |
| tests and tools | Browser tests, data checks and documentation tools |
| vendor and licenses | Bundled dependencies and their notices |

## How a game runs

The form takes a snapshot of both players. Stockfish supplies candidates, the style selects a move and the game controller updates the board and clocks. The club saves the result for rankings and reports. Follow the files in the [architecture guide](docs/ARCHITECTURE.md).

## Verification

Open tests/index.html to run the regression suite. In a separate browser profile, open tests/layout.html over HTTP to check both languages at 320, 390, 768 and 1366 pixels. To replay all 126,359 library plies and check results, openings and move counts, run `node tests/verify-library.cjs` from the repository root with Node 22 or newer. It exercises clocks, rules, queues, ratings, tournament formats, review and the bundled engine. Check the home page and practice mode manually after browser updates. The bundled dependencies are listed in [LICENSES.md](LICENSES.md). Run `sha256sum -c SHA256SUMS` from the extracted directory to check vendor file integrity. No package manager, CDN or remote analytics is used.

## Club guide

## Run a club

Create up to 1,024 cards in one batch using a prefix or one name per line. A selected queue supports 1,024 cards. The all-players option includes all eligible active bots. Use mixed rotation to spread play across arenas and time controls. Matchmaking considers rest time, recent opponents, ratings and color balance.

Automatic clock management is the default for new bots. The engine receives both clocks and increments. The first eight plies have short search ceilings scaled to the time control. The first search in 30+0 has a 525 ms ceiling. Later ceilings depend on remaining time, increment, move number and the number of legal choices. Each ceiling limits analysis time, not total wall time. Manual limits and untimed play remain available. Playback speed affects the viewer only.

The automatic setting allows up to eight tables. Manual settings allow up to 32 depending on reported CPU and memory. One table is reserved for manual games when possible. Each table uses a single-threaded worker. Keep the tab active and prevent sleep during long games. Clock disruptions may interrupt games. Closing the browser stops play.

## Club generator

Open **Settings → Data and tools**. The first panel adds games, queues, players and events directly to the current club, including its Elo standings. Back up the club before a large batch. The legacy simulation link below the form opens the original separate save. Old data is never merged automatically.

- **Fresh Stockfish games** is the default. Start with 32 players, 32 games, four four-player round robins and four queues. Each game starts from the initial position. The default search ceiling is depth 4 in Unlimited. The normal candidate selector applies the current side's personality and engine limits. Use this mode to measure a bot's play. You can create or import your own profiles in the current club before starting.
- **Style library** contains 1,024 templates across 64 ordered style pairs, with 1,016 distinct move sequences. IDs 0–511 are the original Stockfish 17.1 Lite depth 4, MultiPV 4 games. IDs 512–1023 swap two same-side opening moves that lead back to the same position. Their continuations and results are reused and their original decision statistics are omitted. Use fresh games to measure strength. Both library profiles must match the stock settings.
- The generator sets the roster size (up to 1,024), games, days, tournaments (up to 100 per batch), entrants (2–32) and queues (up to 32 total). Tournament games count toward the batch total. The scheduler partitions the roster among queues, pauses their schedule during tournaments and updates Elo after every result. The optional switch starts ordinary live queues after saving. Their concurrency depends on the device.
- Both modes assign historical dates. Later batches use active players and the available time since the last game. You can browse other views during generation. Pause before closing the tab. Large fresh batches can take hours and use substantial memory. Try smaller batches first.
- In History and Statistics, filter by origin to separate library games, fresh games and regular play. The game export includes origin and library ID. Simulated dates are excluded from duration measurements. Both methods affect the current club’s ratings.

## Matchmaking and personalities

By default, a queue looks for opponents within 50 Elo. After 10, 30 and 60 seconds of waiting, the window widens by 50 points per step. After two minutes it reaches the configured ceiling (250 by default). A player without a suitable opponent waits while others can play. Random selection still respects the ceiling when rating matching is enabled.

Use MultiPV of at least two to give a personality several candidate moves. Stockfish may still return only one line. Profiles score available moves within a loss limit, so an aggressive player can decline an unsound attack. Compare the move statistics on player cards.

## Optional 50% score target

Enable **50% Winrate — Losers’ Queue** in a queue's pairing settings. The name refers to a player theory about League of Legends and Marvel Rivals. It is off by default. It requires Elo matching and switches off random selection. The scheduler adjusts opponent preferences automatically as games finish. It leaves the engine, openings, clocks, results and rating formula unchanged. Tournament and manual pairings are unaffected.

With the target enabled, the active window has an absolute ceiling of 100 Elo, even if the configured maximum is higher. Lower user limits still apply. In queues of three or more players, the upper and lower quarters of the eligible roster cannot meet. Each band contains at least one player and includes ties at its boundary. If the boundaries coincide, only the distinct highest and lowest ratings are separated. Busy players count towards these boundaries. When no eligible opponent is available the bot waits. Two-player queues still enforce the Elo ceiling.

Each bot revision uses up to 20 recent completed local queue games on the same arena, including games from other queues. At least five games are needed for that bot to contribute a preference. A win scores 1, a draw 0.5 and a loss 0. The offset in Elo points is 80 times the sum of scores above or below 0.5, divided by the number of games plus four. For each candidate, subtract their offset from the waiting player's and clamp the desired gap to ±30 Elo. The queue still respects the active rating window, recent opponents and provisional ratings. A limited field can leave no alternative. There is no guaranteed win rate.

In the [Stockfish comparison](tests/matchmaking/README.md), the switch changed pairings but did not consistently bring scores closer to 50%. Leave it off for standard competitive play.

The queue card shows its current setting. History, live games, replays and exports use the setting at game start. Older queue records are marked unknown. Manual games and tournaments are grouped outside queues.

## Statistics and export

Use **Statistics → Compare and export**. All formats use the current filters and finished games only. The game table includes both opponents. Player summaries count only sides matching the filters.

- Excel (.xlsx) includes a comparison, player summaries, openings, play styles and 32 columns of game data plus two origin columns. Each sheet has a frozen header and filters. Import the workbook into Google Sheets if desired.
- CSV exports a single game or player table in UTF-8. Polish uses semicolons and decimal commas. English uses commas and decimal points.
- HTML produces a printable summary with the selected filters. Open it locally to print to PDF or copy the tables into Google Docs.

The app never uploads reports. Files contain names and identifiers. Keep them private. Exporting large workbooks temporarily uses additional memory.

Win percentage counts wins only. Score percentage includes half a point per draw. To compare target settings, check the mean absolute distance from 50% in percentage points. Each player revision and arena with at least five filtered games in that group has equal weight. Lower values mean scores are closer to half. Compare similar schedules and sample sizes. The mean pre-game Elo gap only covers games in the rating history. Blank rating cells indicate missing data.

## Tournaments

Swiss, Swiss with playoffs, single elimination and double elimination accept up to 1,024 entrants. Round-robin and cycle events are capped at 128. Enable qualification to screen the roster before starting. Check the selected rating category, thresholds and rejection reasons. The event keeps the qualifying values recorded at entry.

With 16 paid places, Professional awards 40%, 20%, 12% and 8% to the first four, then 3% each to places 5–8 and 1% each to places 9–16. Major pays 50%, 22%, 12%, 8% and four shares of 2%. Weights are normalized for the paid field. Custom percentages must total 100.

The entry limit does not guarantee enough browser storage for a complete season. Export regularly. A tournament export includes the event, its players, their categories and event games. Importing it preserves your settings. Use a full backup to transfer the whole club.

## Local data

When a read/write probe succeeds, the app uses the browser’s Origin Private File System (OPFS). It stores up to 64 games per block with a separate index for history and stats. It loads moves on demand. New files are written before switching a localStorage pointer. The first migration verifies the written files before switching. Without OPFS the app uses a smaller localStorage save with gzip when available. If an existing archive is inaccessible, return to the original browser and location.

Storage varies by browser, especially on file URLs and in private browsing. Settings shows estimates and can request protection against automatic removal. If the browser declines, ordinary storage remains available while space permits. Keep regular backups. Export before clearing data, changing domain, moving the folder or switching browsers. The app cannot transfer data across origins. Avoid simultaneous editing in multiple tabs. A failed save can leave changes in memory. Export and retry before closing. Compact archives store moves as two-byte codes and share repeated player snapshots. JSON backups support two million explicit plies. Compressed .sza backups store up to eight million explicit plies in gzip blocks of 256 games, with a 32 MiB expanded limit per block. Both formats support up to 50,000 games and 256 MiB of data. Library games use references to the bundled games. Restore a pre-2.18 simulation backup using the legacy club link. For larger clubs, export individual tournaments regularly.

The app runs Stockfish locally and uses no analytics. GitHub Pages logs visitor IP addresses for security. See [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).

## Upgrade from 2.9–2.17

Export a full JSON backup in the old version **before** moving folders. Open the new version and restore it from Settings. Check your counts before deleting any old installation. Versions 2.10 through 2.19 share a storage key. Close older tabs before upgrading. After migration, older versions cannot read the archive directly. The app uses a separate key from 2.9 and never opens an old IndexedDB archive. Restored queues start paused. Imported engine profiles retain their previous limits. Choose automatic clock management for each old bot that still has depth 9. Editing the engine creates a new rated revision.

## Release history

## New in 3.1.0 · Club styles

Quick match, full setup and player creation share the same specialities. Balanced starts with both fields empty. The club groups older profiles by base style. Open Help → Updates for individual changes and implementation links.

## New in 3.0.0 · Playing styles and learning

The club still runs offline. Open **Players → Player Creator** to choose a style and up to two specialities. Expand Temperament for intensity, risk, complexity, randomness and fighting spirit. The old sliders remain under Advanced. Saved custom presets retain the base style and its specialities. Perfect always accepts the engine move, including at a reduced engine strength.

**Why this move? → Advanced** shows the current plan, how many moves qualified, the engine shortlist and legal move counts, and the influence of style and memory. Stockfish supplies the candidates. MultiPV 1 leaves no choice. A fixed MultiPV is the default. Optional search policies vary the width according to phase, check and search budget. Fast searches of depth 3 or less limit deviations to 18 cp. The ceiling applies to the reported search, so a deeper search can still disagree. Experimental strength adjustment permits small improvements over a limited engine choice. It has no Elo calibration.

**Player → Learning and experience** shows game equivalents, practice counts and recent memories. Style signal counts eligible decisions that increased pressure, improved safety, gained centre control or expressed the corresponding profile trait. It is a frequency, not a quality grade. The statistics page compares points by base style in games played on this device. The default club Elo still includes rated library games. The source selector on the leaderboard can recompute standings from just the games calculated by Stockfish.

Experience affects the cost of choosing weaker moves. The opening book learns from the first fourteen plies. After five games against an opponent, recorded pressure and exchange tendencies can influence future decisions. Manual post-game review and optional idle review can teach a player to avoid a specific move after a loss of at least 65 cp. A later review below 25 cp clears the warning. The engine weights and the player's base style remain unchanged. No points are added directly to the rating.

Live tournaments retry a game after a clock disruption or engine error. The first retry waits 5 seconds and the second waits 10 seconds. Other available boards keep playing. If both retries fail or a result cannot be saved, check the tournament warning before resuming. Keep the tab active when playing timed games.

**Settings → General → Learning and experience** controls the memory budget, global freeze, repertoire, review and opponent memory. Automatic study is off by default. When enabled it considers selected deviations in a bounded queue and uses one local engine while the club is idle. Turn it off to pause. In live tournaments the default settles a round in fixture order. Frozen tournaments skip learning. AutoArena applies results in schedule order between sets of disjoint pairings. Fresh games can vary temperament and start with simulated experience, without invented game history.

A rated game contributes one game equivalent, casual play half, fast mode 0.35. Imports, interrupted games and library templates give none. The three growth rates scale the experience effect, which saturates at 5,000 equivalents. New playing revisions and copies start fresh. The reset action clears only the player's memory and experience. Keep a backup before editing a playing profile.

**Compatibility.** Keep a full .sza backup before upgrading. Existing v2 data stays in place. When possible the app prepares a temporary pre-upgrade .sza copy. Download it from Settings → Data before reloading or closing the tab. Old profiles resolve their style lazily and old games keep their original moves. Existing players can start fresh or reconstruct experience from current-revision games on their player page. Compact games without decision logs cannot restore missing observations. Only use one version of the app at a time. Older clients may discard the new fields.

## New in 2.20.0 · Night at the club

Use Appearance in the header for the theme, contrast and text size. Settings → Appearance previews a checking move with your board and pieces. Save to apply the draft. Restore defaults affects appearance only. See [artwork sources and licenses](LICENSES.md).

In practice, Tab enters or leaves the board. Arrow keys move between squares, Home and End go to the ends of a rank, Enter or Space selects and moves, and Escape cancels. Focus mode in the viewer hides the sidebar.

## New in 2.19.1

- Game options appear together below the settings fields. The help button sits next to its label. Bulk Creator uses a compact quantity field and aligned profile controls.
- GitHub Actions publishes scripts and styles under a commit-specific directory. The source files work offline without a build. The workflow waits for any default branch deployment. Selecting GitHub Actions in Settings → Pages avoids deploying twice. Push to main or run Publish Chess Arena manually.

## New in 2.19.0

- Open **AutoArena** on the home page. Choose a scenario, check the batch summary and start. Expand the schedule for roster, nickname, group and strength options. Bulk Creator shares the nickname presets. New games affect the current club’s ratings.
- **Fast Stockfish** caps searches at depth 3. Fresh and fast games use separate arena ratings, real clocks and increments for timed controls. Choose an even mix, a popular mix, custom weights or Unlimited only. The style library stays in Unlimited. The game count includes round robins, double round robins or Swiss events (up to five rounds). The form checks the remaining history capacity and offers to adjust the game count.
- **Live** schedules tournaments and queues. Queues split the remaining games, or run until stopped if unlimited play is selected. Keep the tab active. Restarting a completed queue removes its goal. General settings can cap live queue and tournament searches at depth 3. Faster searches may reduce playing strength.
- In the viewer, choose **Same series** to follow a knockout match through color swaps. General settings offer immediate switching or a delay of 1, 3, 5 or 10 seconds. A trophy marks the winning side.
- In Statistics, expand Export and choose Summary, Full or Custom HTML. Charts work offline. The player table combines matchmaking settings within each arena and profile revision. A separate comparison appears only if both settings occur.

## New in 2.18.0

- Watch a table and switch with Shift + Left or Right. Space pauses the viewer while the engines play. L or End returns to live play, F flips the board and Escape closes a variation. Pin a move to read the explanation. The table picker follows lobby filters, or the current tournament or queue when opened directly. Automatic switching is optional.
- Click the evaluation chart or a key moment to inspect the move. A gap means there is no verified score for that move. Dashed lines show remaining game data during review. Board arrows are optional.
- Review at depth 8, 12 or 16. Fill missing grades, run again or deepen one reviewed move to 18. A sacrifice must involve the moved piece and survive another search at least two plies deeper (minimum 14). Previous version 1 reviews remain readable.
- WDL accuracy is 100% minus the mean positive loss in engine expected score (win probability plus half draw probability), excluding forced moves and missing WDL. Mean centipawn loss excludes mates and forced moves. These are local heuristics. For cp scores, a drop of up to two percentage points in positions starting at 95% or above or 5% or below is graded at least good. A best move with expected score at least 47.5% and a 20 point gap to the second line can be great. A fall from 85% or more to 35–55% is a missed opportunity.
- Tournaments show the bracket, scheduled games, standings, results, awards and statistics on one page. Follow connecting lines or use a source link. Use the round picker for large brackets.
- Seasonal borders, landscapes and logo decorations respect the appearance and reduced motion controls.

## New in 2.17.0

- Settings now groups General, Appearance, Engine and Data and tools. Both clubs share language, board and portal preferences in this browser. Preview themes, disable decorations or turn off snowfall. Reduced motion stops snow.
- In 2.17 the generator used a separate simulation club. Choose active players, new players only, copies from the main club or active players plus new ones. The count in mixed mode is the number to add. Copies start with new identities and ratings. Names receive a suffix on collision. The main club is read only during copying.
- Use fresh Stockfish games for custom strength ranges, weights and UCI Elo. Style library requires stock profiles. Check batch totals before starting. Resuming uses the saved roster. Discarding a partial batch also removes its new players.
- See Help for privacy, local storage, backup and dated release notes.

## New in 2.16.0

- In **Settings → Data and tools**, choose Fresh Stockfish for new games or Style library for storage tests. Under Advanced, set peak hours, pairing rules, worker usage and a search ceiling. The Economy profile runs one worker. Balanced and Performance use up to four and eight respectively, subject to device, roster and table limits. Independent games can run concurrently. Elo updates follow the schedule.
- Watch the saved count. Pause finishes the active group and checkpoints it. Stop interrupts the workers and keeps the last successful save. Return to Data and tools on the same origin to resume. End and keep results releases the club for edits and leaves partial tournaments paused. Discard removes only the new batch. Use one tab. Browsers can suspend background work.
- The generator saves after groups of up to roughly 960 library games, 20 regular searches or six deep games, or after about 15 seconds at a group boundary. Long searches can exceed this interval. Time and size estimates use measured progress. Keep a backup. Restored backups contain committed results and exclude the active resume cursor.
- New rosters support uniform and weighted skill levels, center-weighted ranges and native UCI Elo ranges. A style determines how moves are selected. Skill and UCI Elo control engine strength. The first active search limit ends calculation. UCI Elo 1320–3190 is a Stockfish setting, distinct from a club rating. Experimental Novice uses Skill 0, depth up to 3 and seeded oversights without a calibrated Elo value.
- Check **Why this move?** below the moves. Standard saves retain short reasons for new games. Existing compact games and library templates have no original per-move explanations. The statistics screen labels immediate material losses as a proxy that can also include mistakes.
- Set Appearance to Classic to disable automatic seasonal colors. Holiday dates use the local calendar. The sidebar links to favorites, categories and active tables.

## New in 2.14.0

- Store games in a local file archive. Choose compact, standard or detailed recording in Settings. All modes preserve moves, results and clock readings for validation. Standard retains style summaries and brief explanations. Detailed retains engine search lines. Post-game reviews are optional in all modes.
- Choose a queue preset or expand pairing rules. The Competitive preset limits the gap to 100 Elo. The 50% preset keeps its existing 100 Elo guard. Presets do not change game results.
- Open Help for Privacy, project source and version history. Statistics groups extra filters and export formats under separate controls.
- Run the [isolated archive test](tests/archive.html) to check 10,000 copies of a 70-ply game, including reload, Elo, backup and sampled replays. The test uses its own key and directory. It requires writable OPFS.

## New in 2.13.0

- Choose a profile color or assign a palette, avatar and manual group in bulk. Appearance and favorite status do not change Elo. History keeps the colors recorded at game time.
- Use the left sidebar to filter active players by style, favorites, live status or current revision Elo. Choose the arena in the Elo folder. Manual categories remain separate. Group commands apply to the entire filtered list, including other pages. A queue or tournament starts with a snapshot of eligible IDs.
- The small question marks explain engine and pairing settings. Hover, focus or tap. Press Escape to close. Use the footer for the bilingual changelog.
- Open a tournament and select Statistics for an Excel workbook with nine sheets, game CSV or printable HTML. Only the first valid completed game per fixture counts. Awards use official placements. Dark horse compares seed and finish only for ordered seeded fields. The fastest mate counts plies. Honors have no effect on payouts.
- Activity uses local calendar dates. Opening recognition uses a small move-order dictionary. Unknown lines show up to four plies. Player form uses points including half a point for draws. Opponent comparisons require at least three meetings. Ratings, pairing waits and engine samples may be unavailable in older or imported games.
- The documentation links open static HTML in new tabs. Downloads are separate. Maintainers can refresh these pages with `node tools/docs.cjs` after editing documentation. Running the site needs no build or server.

## License

The original Chess Arena code is licensed under the [GNU General Public License, version 3 only](LICENSE) (GPL-3.0-only). The application is provided without warranty. Bundled Stockfish, chess.js and the chess piece images retain their own licenses. See [component notices and corresponding source](LICENSES.md) for attribution and redistribution details.

See the [personality lab and release measurements](tests/EVOLUTION.md) for the comparison protocol and limitations.
