// Run from tests/index.html after the suite completes with await Arena.benchmark(). Supply cached rows to compare selectors.
(function (A) {
    A.benchmark = async (fixtures, depth = 6, progress = 0) => {
        const styles = [
            "balanced",
            "aggressive",
            "defensive",
            "positional",
            "tactical",
            "gambit",
            "counterattack",
            "materialist",
        ];
        const data = fixtures || [],
            stats = Object.fromEntries(
                styles.map((s) => [
                    s,
                    {
                        changed: 0,
                        loss: 0,
                        checks: 0,
                        takes: 0,
                        pressure: 0,
                        safety: 0,
                        center: 0,
                        offers: 0,
                        counters: 0,
                        gains: 0,
                        moves: [],
                    },
                ])
            );
        if (!fixtures) {
            await A.probeIfNeeded();
            const engine = new A.Stockfish(false),
                seen = new Set();
            try {
                await engine.init({ ...A.defaults.engine, multiPV: 6 });
                for (const [i, row] of A.lines.slice(0, 512).entries()) {
                    const game = new Chess(),
                        moves = A.decodeMoves(row.line);
                    for (const [ply, uci] of moves.entries()) {
                        if ((ply + i * 7) % 23 === 5 && !seen.has(game.fen()) && game.moves().length >= 6) {
                            seen.add(game.fen());
                            const { bestmove, rows } = await engine.analyze({
                                position: "position fen " + game.fen(),
                                go: "go depth " + depth,
                                expected: 6,
                                generation: data.length,
                                timeout: 30000,
                            });
                            if (rows.length >= 2 && rows[0].score.kind === "cp")
                                data.push({ fen: game.fen(), bestmove, rows });
                            if (data.length === 500) break;
                        }
                        A.playUci(game, uci);
                    }
                    if (data.length === 500) break;
                }
            } finally {
                engine.close();
            }
        }
        for (const [i, test] of data.entries()) {
            const game = new Chess(test.fen),
                color = game.turn(),
                before = A.features(game, color);
            for (const s of styles) {
                const result = A.selectMove(game, test, A.presets[s], "test", i, new Map(), A.defaults.engine, {
                    progress,
                    id: s,
                    settings: { bookMemory: false },
                });
                const r = stats[s],
                    move = A.playUci(game, result.uci),
                    after = A.features(game, color);
                r.moves.push(result.uci);
                r.changed += +(result.uci !== test.bestmove);
                r.loss += result.loss || 0;
                r.checks += +game.isCheck();
                r.takes += +!!move.captured;
                r.pressure += after.attack - before.attack;
                r.safety += after.defense - before.defense;
                r.center += after.center - before.center;
                const observed = result.decision?.observed;
                if (observed) {
                    r.offers += observed[4];
                    r.counters += observed[5];
                    r.gains += observed[6];
                }
                game.undo();
                if (game.fen() !== test.fen) throw Error("Position mutated");
            }
        }
        const agreement = Object.fromEntries(
            styles.map((s) => [
                s,
                styles.map((t) => stats[s].moves.filter((move, i) => move === stats[t].moves[i]).length),
            ])
        );
        if (data.length === 500 && depth === 6) {
            if (
                stats.aggressive.pressure <= stats.defensive.pressure ||
                stats.defensive.safety <= stats.aggressive.safety ||
                stats.positional.center <= stats.balanced.center ||
                stats.tactical.checks <= stats.balanced.checks ||
                stats.gambit.offers <= stats.aggressive.offers ||
                stats.counterattack.counters <= stats.balanced.counters ||
                stats.materialist.gains <= stats.balanced.gains ||
                stats.balanced.loss >= stats.tactical.loss
            )
                throw Error("Style regression");
        }
        return { stats, data, agreement };
    };
})(Arena);

// This control only exists on the isolated regression page.
const runLab = document.getElementById("run-lab");
if (runLab)
    runLab.onclick = async () => {
        runLab.disabled = true;
        const output = document.getElementById("lab-results");
        output.textContent = "Analysing 500 positions at depth 6…";
        try {
            const { stats, data, agreement } = await Arena.benchmark();
            const styles = Object.keys(stats);
            const summary = (rows) =>
                styles.map((name) => {
                    const { changed, checks, takes, pressure, safety, center, loss, offers, counters, gains } =
                        rows[name];
                    return [
                        name,
                        changed,
                        checks,
                        takes,
                        pressure,
                        safety,
                        center,
                        loss,
                        offers / 100,
                        counters / 100,
                        gains / 100,
                    ].join("\t");
                });
            output.textContent = "Comparing inexperienced and experienced players…";
            const experienced = await Arena.benchmark(data, 6, 1);
            for (const s of styles)
                if (experienced.stats[s].loss > stats[s].loss) throw Error("Experience regression: " + s);
            output.textContent = [
                "Style / changed / checks / captures / pressure / safety / centre / total cp / offers / counters / gains",
                ...summary(stats),
                "",
                "Simulated full experience",
                ...summary(experienced.stats),
                "",
                "Same move counts in the order above",
                ...styles.map((s) => s + "\t" + agreement[s].join("\t")),
                "",
                "Checking decisions at depth 10…",
            ].join("\n");
            const r = await Arena.testLearning(data);
            output.textContent +=
                "\nConfirmed errors: " +
                r.confirmed +
                " · repeated: " +
                r.repeated +
                "\nComparable: " +
                r.comparable +
                " · total loss: " +
                r.beforeLoss +
                " → " +
                r.afterLoss +
                " cp";
        } catch (error) {
            output.textContent += "\nFAIL " + error.message;
        } finally {
            runLab.disabled = false;
        }
    };
