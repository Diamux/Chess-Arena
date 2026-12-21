// Confirm bad decisions with deeper Stockfish searches. This is a recall test, not an Elo estimate.
(function (A) {
    A.testLearning = async (fixtures) => {
        const player = A.makePlayer("Ares", "aggressive"),
            opponent = A.makePlayer("Atlas", "positional");
        player.id = "ares";
        const white = A.snapshot(player),
            black = A.snapshot(opponent);
        const settings = { ...A.defaults.settings, bookMemory: false, adapt: false };
        const profile = JSON.stringify(player.personality);
        const engine = new A.Stockfish(false);
        let generation = 0,
            changed = 0,
            confirmed = 0,
            repeated = 0,
            afterLoss = 0,
            beforeLoss = 0,
            comparable = 0;
        const search = async (fen, uci) => {
            engine.send("setoption name Clear Hash");
            const result = await engine.analyze({
                position: "position fen " + fen,
                go: "go depth 10" + (uci ? " searchmoves " + uci : ""),
                expected: 1,
                timeout: 30000,
                generation: ++generation,
            });
            const row = result.rows[0];
            return row?.depth === 10 &&
                !row.score.bound &&
                row.pv[0] === result.bestmove &&
                (!uci || uci === result.bestmove) &&
                row.score.kind === "cp"
                ? row.score.value
                : null;
        };
        const failures = [];
        try {
            await engine.init({ ...A.defaults.engine, multiPV: 1 });
            for (const test of fixtures) {
                const game = new Chess(test.fen),
                    isWhite = game.turn() === "w";
                const m = {
                    white: isWhite ? white : black,
                    black: isWhite ? black : white,
                    initialFen: test.fen,
                    status: "finished",
                    evolution: { version: 2 },
                };
                function choose() {
                    const ctx = A.minds(m.white, m.black, [player], settings)[game.turn()];
                    return A.selectMove(
                        game,
                        test,
                        player.personality,
                        "test",
                        0,
                        new Map([[A.positionKey(game), 1]]),
                        player.engine,
                        ctx
                    );
                }
                const why = choose();
                if (why.uci === test.bestmove) continue;
                changed++;
                const best = await search(test.fen),
                    played = await search(test.fen, why.uci);
                if (best == null || played == null || best - played < 65) continue;
                confirmed++;
                m.moves = [{ uci: why.uci, why }];
                m.review = { rows: [{ lossCp: best - played }] };
                A.learn([player], settings, m, true);
                const next = choose();
                if (next.uci === why.uci) repeated++;
                const other = next.uci === why.uci ? played : await search(test.fen, next.uci);
                if (other != null) {
                    comparable++;
                    beforeLoss += best - played;
                    afterLoss += Math.max(0, best - other);
                }
                failures.push([test.fen, why.uci, next.uci, best, played, other]);
                if (JSON.stringify(player.personality) !== profile) throw Error("Profile changed");
            }
            return { changed, confirmed, repeated, comparable, beforeLoss, afterLoss, failures };
        } finally {
            engine.close();
        }
    };
})(Arena);
