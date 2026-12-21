// Isolated real games, no library, persistence or changes to the current club.
(function (A) {
    A.testCareer = async (count = 100) => {
        if (A.store?.ready) throw Error("Run on tests/index.html after the suite finishes");
        const prior = A.store,
            players = [A.makePlayer("Ares", "aggressive"), A.makePlayer("Atlas", "positional")];
        players[0].id = "ares";
        players[1].id = "atlas";
        const profiles = players.map((p) => A.clone(p.personality));
        const settings = { ...A.defaults.settings, detail: "standard" };
        const db = {
            players,
            settings,
            presets: [],
            categories: A.defaults.categories,
            queues: [],
            tournaments: [],
            matches: [],
        };
        A.store = { data: db };
        try {
            const options = {
                matchmaking: { byElo: false, avoid: false },
                players: 2,
                games: count,
                days: 2,
                cups: 0,
                queues: 1,
                size: 2,
                useRoster: true,
                fresh: true,
                tempo: "depth3",
            };
            await A.buildCommunity(
                options,
                () => {},
                new AbortController().signal,
                async (state, batch) => {
                    for (const m of batch.matches) {
                        const record = A.checkedMatch(m);
                        if (!A.same(record.evolution, m.evolution)) throw Error("Bad snapshot");
                        db.matches.push(record);
                    }
                    for (const [i, p] of batch.training.entries()) {
                        if (!state.done) continue;
                        if (!A.same(p.personality, profiles[i]) || p.career?.games !== state.done)
                            throw Error("Training drift");
                        A.checkedPlayer(p);
                        console.log(
                            JSON.stringify([
                                state.done,
                                p.name,
                                p.career?.xp,
                                p.career?.book.length,
                                p.career?.choices,
                                p.career?.aligned,
                            ])
                        );
                    }
                }
            );
            return db.matches.length;
        } finally {
            A.store = prior;
        }
    };
})(Arena);
