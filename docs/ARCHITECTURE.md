# How Chess Arena works

Start with `index.html`. The app uses ordinary scripts with `defer`. The browser runs them in document order after parsing the page. This also works when opening a local copy. Keep script paths relative and add shared dependencies before the files that use them.

## Follow one game

1. `js/config.js` creates the shared `Arena` object. The argument named `A` in each file is that same object. Helpers without the A prefix stay local to their file.
2. `js/app.js` waits for storage, chooses the language and turns the URL fragment into a page. For example, `#home` opens `js/pages/home.js`.
3. Home and New match both use `js/ui/match-setup.js`. The form builds a plan, copies each player's current configuration into a snapshot and calls `A.startMatch`.
4. `js/game/game-controller.js` coordinates clocks, legal moves and the result. In `js/engine/`, the Stockfish adapter requests candidates, the UCI parser reads the answers and the personality engine chooses a move.
5. In `js/pages/battle/`, battle.js keeps track of playback and events, controls.js builds the board controls and move list, and analysis.js explains moves and engine evaluations.
6. `js/storage/store.js` coordinates saves. The archive and codec store game details. Ratings and statistics use the saved player revision so editing a player leaves past games intact.

## Where to make a change

| Task | Start here | Check |
| --- | --- | --- |
| Change a style default | js/players/personality-presets.js | tests/profiles.js |
| Change the style picker | js/ui/player-style.js and css/forms.css | tests/layout.html |
| Change a translated label | js/i18n/locales/en.js and pl.js | tests/index.html |
| Change a tournament rule | js/tournaments/ | tests/events.js |
| Change a filter or report | js/pages/statistics.js and js/ratings/ | tests/results.js |
| Change a save format | js/storage/validators.js and schemas/ | tests/archive.html |
| Change a release note | js/data/releases.js and both dictionaries | node tools/check-releases.cjs |

To follow a tournament, start with `js/pages/tournaments/create.js` for the setup form. The lobby and event dashboard live in `js/pages/tournaments/tournaments.js`. Pairings and awards are calculated in `js/tournaments/`. The view in `js/ui/tournament-prizes.js` displays the award breakdown.

## Why a preset can differ from a style

For an old Very Aggressive player, `A.identity` returns the Aggressive base with King attack and Initiative. Use the base for grouping and `A.styleLabel` for display. A saved custom preset can have the same base with different specialities. Keep the original preset and numeric traits in the snapshot. The library indexes its original pairings by preset and its rows by position. Reordering those rows changes which game a saved ID loads.

## Before publishing

Open the browser tests in a separate profile. The test pages have their own script lists. When moving a file, check those lists, the lazy library URL in store.js and the verification script. GitHub Pages serves scripts from versioned paths. Run `node tools/docs.cjs` after editing documentation. Record the implementation commit in the release entry, then run `node tools/check-releases.cjs` before publishing.
