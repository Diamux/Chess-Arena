// Run on a disposable app page. The league never writes to the club.
(function (A) {
    A.testLeague = async (pairs = 50, depth = 3, workers = 3, shard = 0, total = 1, start = 0) => {
        await A.probeIfNeeded();
        const styles = A.archetypes,
            games = [],
            jobs = [];
        for (let i = 0; i < styles.length; i++)
            for (let j = 0; j < i; j++)
                for (let n = start; n < pairs; n++) {
                    if (n % total !== shard) continue;
                    jobs.push([i, j, n], [j, i, n]);
                }
        async function run() {
            const engine = new A.Stockfish(false);
            try {
                await engine.init(A.defaults.engine);
                while (jobs.length) {
                    const [i, j, n] = jobs.shift(),
                        game = new Chess(),
                        positions = new Map(),
                        history = [];
                    const minds = [
                        { settings: {}, id: styles[i] },
                        { settings: {}, id: styles[j] },
                    ];
                    await engine.configure(A.defaults.engine, 1, true);
                    const start = n ? A.decodeMoves(A.lines[(n * 71) % 512].line).slice(0, 4) : [];
                    for (let ply = 0; ply <= A.maxPlies; ply++) {
                        const key = A.positionKey(game),
                            count = (positions.get(key) || 0) + 1;
                        positions.set(key, count);
                        const end = A.endedPosition(game, count);
                        if (end) {
                            games.push([styles[i], styles[j], n, end.result, history.length]);
                            console.log(JSON.stringify(games.at(-1)));
                            break;
                        }
                        if (ply === A.maxPlies) throw Error("Move limit");
                        let uci = start[ply];
                        if (!uci) {
                            const reply = await engine.analyze({
                                position: "position startpos" + (ply ? " moves " + history.join(" ") : ""),
                                go: "go depth " + depth,
                                expected: Math.min(4, game.moves().length),
                                generation: ply,
                                timeout: 30000,
                            });
                            const mind = minds[ply % 2];
                            uci = A.selectMove(
                                game,
                                reply,
                                A.presets[mind.id],
                                "pair" + n,
                                ply,
                                positions,
                                A.defaults.engine,
                                mind
                            ).uci;
                        }
                        if (!A.playUci(game, uci)) throw Error("Illegal move");
                        history.push(uci);
                    }
                }
            } finally {
                engine.close();
            }
        }
        await Promise.all(Array.from({ length: workers }, run));
        return games;
    };
})(Arena);
