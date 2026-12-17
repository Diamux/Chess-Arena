# Chess Arena · SzachArena 2.11.0

A local chess club for autonomous Stockfish matches, tournaments and casual practice. The interface supports Polish and English.

## Start offline

1. Extract the entire ZIP into a writable folder and keep the folder structure intact.
2. Open **index.html** directly in a modern browser with WebAssembly and Web Workers. No installation, server, database service or account is required.
3. Choose PL or EN. Start a quick match or open Players to create a group of bots.
4. To play as White, select **Play the computer**. Set a local display name in Settings or play as a guest. Practice uses Stockfish skill 6. Leaving the page ends this unrated, unsaved game.

## Upgrade from 2.9 or 2.10

Export a full JSON backup in the old version **before** moving folders. Open the new version and restore it from Settings. Check your counts before deleting any old installation. The 2.10 and 2.11 releases share a storage key. The app uses a separate key from 2.9 and never opens an old IndexedDB archive. Restored queues start paused. Imported engine profiles retain their previous limits. Choose automatic clock management for each old bot that still has depth 9. Editing the engine creates a new rated revision.

## Run a club

Create up to 1,024 cards in one batch using a prefix or one name per line. A selected queue supports 1,024 cards. The all-players option includes all eligible active bots. Use mixed rotation to spread play across arenas and time controls. Matchmaking considers rest time, recent opponents, ratings and color balance.

Automatic clock management is the default for new bots. The engine receives both clocks and increments. The first eight plies have short search ceilings scaled to the time control. The first search in 30+0 has a 525 ms ceiling. Later ceilings depend on remaining time, increment, move number and the number of legal choices. Each ceiling limits analysis time, not total wall time. Manual limits and untimed play remain available. Playback speed affects the viewer only.

The automatic setting allows up to eight tables. Manual settings allow up to 24 depending on reported CPU and memory. One table is reserved for manual games when possible. Each table uses a single-threaded worker. Keep the tab active and prevent sleep during long games. Clock disruptions may interrupt games. Closing the browser stops play.

## Matchmaking and personalities

By default, a queue looks for opponents within 50 Elo. After 10, 30 and 60 seconds of waiting, the window widens by 50 points per step. After two minutes it reaches the configured ceiling (250 by default). A player without a suitable opponent waits while others can play. Random selection still respects the ceiling when rating matching is enabled.

Use MultiPV of at least two to give a personality several candidate moves. Stockfish may still return only one line. Profiles score available moves within a loss limit, so an aggressive player can decline an unsound attack. Compare the move statistics on player cards.

## Tournaments

Swiss, Swiss with playoffs, single elimination and double elimination accept up to 1,024 entrants. Round-robin and cycle events are capped at 128. Enable qualification to screen the roster before starting. Check the selected rating category, thresholds and rejection reasons. The event keeps the qualifying values recorded at entry.

With 16 paid places, Professional awards 40%, 20%, 12% and 8% to the first four, then 3% each to places 5–8 and 1% each to places 9–16. Major pays 50%, 22%, 12%, 8% and four shares of 2%. Weights are normalized for the paid field. Custom percentages must total 100.

Events above 32 entries save moves and clocks without detailed engine lines. The entry limit does not guarantee enough browser storage for a complete season. Export regularly. A tournament export includes the event, its players, their categories and event games. Importing it preserves your settings. Use a full backup to transfer the whole club.

## Local data

The application uses localStorage with a single save per installation. Large saves use browser-native gzip and Base64 when available. Settings estimates each category from uncompressed JSON and shows the last stored payload size in UTF-8. Browser quota accounting may differ. If storage fills up, export a backup immediately. Unsaved changes can be lost when closing the tab. Use one tab and export regularly, especially before changing browsers, moving files or clearing browser data. Backups are plain JSON. Keep them private.

## Verification

Open tests/index.html to run the regression suite. It exercises clocks, rules, queues, ratings, tournament formats, review and the bundled engine. Check the home page and practice mode manually after browser updates. The bundled dependencies are listed in [LICENSES.md](LICENSES.md). Run `sha256sum -c SHA256SUMS` from the extracted directory to check vendor file integrity. No package manager, CDN or remote analytics is used.
