# Chess Arena component notices

## Stockfish 17.1 Lite WASM

Stockfish by T. Romstad, M. Costalba, J. Kiiski and [contributors](licenses/Stockfish-AUTHORS.txt). Stockfish.js 17.1 © 2025 Chess.com, LLC. Lite NNUE network by Linmiao Xu (linrock). Distributed under [GNU GPL v3](licenses/Stockfish-GPL-3.0.txt).

The portable wrapper embeds the single-threaded WASM module as Base64 and supplies instantiateWasm to Emscripten. The original source package includes build files, the network and the offline packaging script.

- [Corresponding source](vendor/stockfish/stockfish-17.1-lite-source.tar.gz)
- [Stockfish.js revision](https://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f)
- [NNUE network](https://tests.stockfishchess.org/api/nn/nn-9067e33176e8.nnue)

Optional rebuild with Emscripten 3.1.7 from the extracted source tree

1. Verify the SHA-256 digest of src/nn-9067e33176e8.nnue against 9067e33176e8c5edb7aa8db6a3aedd012f84a1f39872e86357c6c2d0993f314d.
2. Run `node build.js --lite --single-threaded --no-split --do-not-verify-nets`.
3. Supply the resulting paths to `python3 pack-offline.py JS WASM stockfish-offline.js`. This step is for source maintainers only.

## chess.js 1.4.0

Copyright (c) 2025 Jeff Hlywa and contributors. The CommonJS distribution is wrapped as a classic browser script without a source map reference. [BSD 2-Clause](licenses/chess.js.txt) · [Source](https://github.com/jhlywa/chess.js/tree/v1.4.0)

## Artwork and audio

Standard chess pieces by Colin M. L. Burnett (Cburnett), supplied as PNGs in Stockfish.js examples. The header composes these pieces in CSS and the sepia setting applies a browser filter. [Pieces](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)

Five original chess sets drawn for the SzachArena project in 2.20.0 are distributed under [GPL-3.0-only](LICENSE). Their editable SVG sources are [Staunton](assets/pieces/staunton.svg), [Club](assets/pieces/club.svg), [Diagram](assets/pieces/diagram.svg), [Wooden](assets/pieces/walnut.svg) and [Bold](assets/pieces/bold.svg). Each file contains twelve named views (for example #wN and #bK). They use original path data and no third-party fonts or images. The separate Cburnett attribution above applies to the classic PNG files and their sepia display.

Interface icons, board decoration and WAV sounds were created for this project.

## Seasonal artwork

The new vector drawings [garden.svg](assets/seasons/garden.svg) and [trim.svg](assets/seasons/trim.svg) were drawn for SzachArena 2.18.0 and are distributed with the project under [GPL-3.0-only](LICENSE). Their views are reused across the masthead, logo, home panel, page margins and settings preview.

The earlier [firs.svg](assets/seasons/firs.svg), [snow.svg](assets/seasons/snow.svg), [hat.svg](assets/seasons/hat.svg) and [garland.svg](assets/seasons/garland.svg) entered the repository in [63bbc497](https://github.com/Diamux/Chess-Arena/commit/63bbc497480292a7f36e88cdac884d1ccd394990). [calendar.svg](assets/seasons/calendar.svg) followed in [26c0aef3](https://github.com/Diamux/Chess-Arena/commit/26c0aef32a5994923485cd38e2756d9e9fa58ab1). These files contain no separate attribution or license notice. Their upstream authorship and terms for standalone reuse are unconfirmed. This inventory does not grant a separate license for those five files or apply the chess piece license to them.
