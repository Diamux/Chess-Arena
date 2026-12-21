(function (A) {
    "use strict";
    const { test, check, expectError, moves } = A.tests;
    test("Binary moves round-trip including underpromotions and castling", () => {
        const line = ["e2e4", "f7f8q", "a7b8n", "e1g1", "a2a1r", "a2a1b"];
        check(A.same(A.decodeMoves(A.encodeMoves(line.map((uci) => ({ uci })))), line));
        expectError(() => A.decodeMoves(btoa("x")), "error.move");
        expectError(() => A.decodeMoves(btoa("xx")), "error.move");
    });
    test("Profile sharing preserves historical colors and revisions", () => {
        const white = A.snapshot(A.makePlayer("A")),
            black = A.snapshot(A.makePlayer("B"));
        const rows = [
            { white, black },
            { white, black: { ...black, color: "#ffffff", revision: 2 } },
        ];
        const packed = A.shareProfiles(rows);
        check(packed.profiles.length === 3 && A.same(A.expandProfiles(packed), rows));
        packed.rows[0].black = 90;
        expectError(() => A.expandProfiles(packed), "error.data");
    });
    test("Every style pairing has sixteen indexed lines, with no cross-style substitution", () => {
        const counts = new Map();
        for (const [i, row] of A.lines.entries()) {
            const key = row.w + "/" + row.b;
            counts.set(key, (counts.get(key) || 0) + 1);
            check(A.decodeMoves(row.line).length === row.length);
            check(row.totals.w.samples + row.totals.b.samples === (i >= 512 ? 0 : row.length - (i < 64 ? 0 : 2)));
        }
        check(counts.size === 64 && [...counts.values()].every((n) => n === 16));
        const p = A.makePlayer("Attack", "aggressive");
        check(A.librarySide(p, "aggressive") && !A.librarySide(p, "defensive"));
        p.personality.aggression--;
        check(!A.librarySide(p, "aggressive"));
    });
    test("Appearance defaults, legacy pieces and validation", () => {
        const old = A.checkedSettings({ pieceStyle: "sepia" });
        check(old.scheme === "light" && old.pieceStyle === "sepia");
        for (const [key, choices] of Object.entries(A.looks)) {
            for (const option of choices) check(A.checkedSettings({ [key]: option })[key] === option);
            expectError(() => A.checkedSettings({ [key]: "unknown" }), "error.data");
        }
        expectError(() => A.checkedSettings({ darkField: "url(test)" }), "error.data");
        check(A.checkedSettings({ lightField: "#abc123", outside: true }).outside);
    });
    test("Calendar overrides, Easter and the classic theme", () => {
        for (const [month, day, name] of [
            [1, 6, "christmas"],
            [1, 7, "winter"],
            [4, 5, "easter"],
            [4, 9, "spring"],
            [7, 1, "summer"],
            [10, 24, "autumn"],
            [10, 31, "halloween"],
            [12, 15, "christmas"],
        ]) {
            const date = new Date(2026, month - 1, day);
            check(A.seasonAt(date) === name && A.seasonAt(date, "classic") === "classic");
        }
        check(A.seasonAt(new Date(2027, 2, 28)) === "easter");
        check(A.checkedSettings({}).season === "auto");
    });
    test("Strength distributions stay in range without changing the search limit", () => {
        const engine = { ...A.defaults.engine, searchMode: "nodes", nodeLimit: 1122 };
        for (const mode of ["skill", "elo", "bell", "weighted"]) {
            const [low, high] = mode === "elo" ? [1320, 2200] : [1, 20];
            const spec = { mode, engine, low, high, weights: [0, 0, 0, 1, 0, 0, 0] };
            const values = new Set();
            for (let i = 0; i < 1024; i++) {
                const bot = A.drawEngine(spec, "test", i);
                check(A.same(bot, A.drawEngine(spec, "test", i)) && bot.nodeLimit === 1122);
                const n = mode === "elo" ? bot.targetElo : bot.skillLevel;
                check(n >= low && n <= high);
                values.add(n);
            }
            check(mode === "weighted" ? values.size === 1 && values.has(12) : values.size > 10);
        }
    });
    test("Standard explanations survive compact storage", () => {
        const why = A.shortWhy({
            single: true,
            reason: "kept",
            uci: "e2e4",
            best: "e2e4",
            bestScore: null,
            selectedScore: null,
            loss: 0,
            bonus: 3,
            risk: 0,
            noise: 0,
            traits: { aggression: 8, kingSafety: -5, defense: 0 },
            candidates: [{}],
        });
        const m = { id: "x", compact: true, control: {}, moves: [{ uci: "e2e4", why, clocks: { w: null, b: null } }] };
        const row = A.unpackBlock(m, A.moveBlock(m)).moves[0];
        check(A.same(row.why, why) && Object.keys(row.why.traits).length === 2 && !row.why.candidates.length);
    });
    test("Checkpoints resume a tournament and rollback preserves prior history", async () => {
        const previous = A.store,
            mode = A.simulation;
        const db = { players: [], queues: [], tournaments: [], matches: [] };
        const cfg = {
            players: 32,
            games: 150,
            days: 2,
            cups: 1,
            size: 16,
            queues: 2,
            calendar: "weekend",
            matchmaking: { target50: true, initial: 100, maximum: 100 },
        };
        const signal = new AbortController().signal;
        try {
            A.simulation = true;
            A.store = {
                data: db,
                saved: null,
                transact: async (reason, fn) => {
                    const draft = A.clone(A.store.data);
                    await fn(draft);
                    A.store.data = A.clone(draft);
                    A.store.saved = A.id();
                },
            };
            A.pauseRequested = false;
            await A.generateCommunity(
                cfg,
                (n) => {
                    if (n >= 1) A.pauseRequested = true;
                },
                signal
            );
            const first = A.store.data.matches.map((m) => m.id);
            check(first.length > 0 && A.store.data.pending.done === first.length);
            A.pauseRequested = false;
            await A.generateCommunity(null, () => {}, signal);
            const result = A.store.data;
            check(
                !result.pending && result.matches.length === 150 && first.every((id, i) => result.matches[i].id === id)
            );
            check(A.tournamentProgress(result.tournaments[0], result.matches).complete);
            const ratings = A.getRatingIndex(result.matches);
            for (const m of result.matches.filter((m) => m.source)) {
                const { w, b } = ratings.changes.get(m.id);
                check(m.target50 && Math.abs(w.before - b.before) <= 100);
            }
            await new Promise((resolve) => setTimeout(resolve, 100));
            await A.generateCommunity(
                { ...cfg, games: 8, cups: 0, useRoster: true },
                () => {
                    A.pauseRequested = true;
                },
                signal
            );
            await A.finishCommunity(true);
            check(A.same(result, A.store.data));
        } finally {
            A.pauseRequested = false;
            A.store = previous;
            A.simulation = mode;
        }
    });
    test("Adding, copying and mixing rosters never changes original players", async () => {
        const prior = A.store,
            mode = A.simulation;
        const players = [A.makePlayer("One"), A.makePlayer("Two")];
        const original = A.clone(players);
        const cfg = { games: 4, days: 2, cups: 0, queues: 1, size: 2, players: 2 };
        const signal = new AbortController().signal;
        try {
            A.simulation = true;
            A.store = { data: { players, queues: [], matches: [], tournaments: [] } };
            for (const source of ["active", "new", "mix", "copy"]) {
                const total = source === "mix" ? 4 : 2;
                const batch = await A.buildCommunity(
                    { ...cfg, source, players: total, copies: players },
                    () => {},
                    signal
                );
                const ids = batch.queues[0].playerIds;
                check(ids.length === total);
                check(players.every((p) => ids.includes(p.id) === (source === "active" || source === "mix")));
                check(batch.players.length === (source === "active" ? 0 : 2));
                check(batch.players.every((p) => !players.some((old) => old.id === p.id || old.name === p.name)));
                if (source === "copy")
                    check(
                        batch.players.every(
                            (p, i) =>
                                A.same(p.engine, players[i].engine) && A.same(p.personality, players[i].personality)
                        )
                    );
                check(A.same(original, players));
            }
        } finally {
            A.store = prior;
            A.simulation = mode;
        }
    });
    test("A paused copy batch resumes with its own players and can be discarded", async () => {
        const prior = A.store,
            mode = A.simulation;
        const cfg = {
            source: "copy",
            players: 2,
            games: 4,
            cups: 0,
            size: 2,
            queues: 1,
            days: 1,
            copies: [A.makePlayer("One"), A.makePlayer("Two")],
        };
        const signal = new AbortController().signal;
        try {
            A.simulation = true;
            const db = { players: [A.makePlayer("Local")], matches: [], queues: [], tournaments: [] };
            A.store = { data: A.clone(db), transact: async (reason, fn) => fn(A.store.data) };
            A.pauseRequested = true;
            await A.generateCommunity(cfg, () => {}, signal);
            check(!A.store.data.pending.options.copies && A.store.data.players.length === 3);
            await A.finishCommunity(true);
            check(A.store.data.players.length === 1 && !A.store.data.queues.length);
            await A.generateCommunity(cfg, () => {}, signal);
            const ids = A.store.data.players.slice(1).map((p) => p.id);
            cfg.copies.length = 0;
            A.pauseRequested = false;
            await A.generateCommunity(null, () => {}, signal);
            check(
                A.store.data.matches.length === 4 &&
                    A.store.data.matches.every((m) => ids.includes(m.white.playerId) && ids.includes(m.black.playerId))
            );
        } finally {
            A.pauseRequested = false;
            A.store = prior;
            A.simulation = mode;
        }
    });
    test("Generator defaults to fresh games and renders both locales", () => {
        const players = A.players,
            mode = A.simulation,
            lang = A.i18n.language;
        try {
            A.players = () => [];
            for (const language of ["en", "pl"]) {
                A.i18n.setLanguage(language);
                A.simulation = false;
                check(A.communityPanel().includes('id="community"'));
                A.simulation = true;
                const form = A.communityPanel();
                check(form.includes('data-t="sim.fresh" selected') && form.includes('data-t="sim.start" selected'));
                for (const [, key] of form.matchAll(/data-t="([^"]+)"/g)) check(A.i18n.has(key), key);
            }
        } finally {
            A.players = players;
            A.simulation = mode;
            A.i18n.setLanguage(lang);
        }
    });
    test("AutoArena nicknames, clocks and viewer preferences", () => {
        for (const key of ["random", "classic", "chess", "cosmic", "forest"]) {
            const names = Array.from({ length: 1024 }, (_, i) => A.nickName(key, "test", i));
            check(new Set(names).size === 1024 && names.every((name) => name.length <= 48));
        }
        check(A.checkedSettings({}).switchDelay === 5);
        check(A.checkedSettings({ switchDelay: 0, fastMoves: true }).switchDelay === 0);
        const control = A.arenas.blitz.controls[0],
            clock = new A.ChessClock(control);
        const fast = A.goCommand(control, clock, clock.snapshot(), A.defaults.engine, "w", 0, 20, true);
        check(fast.go.includes("depth 3") && fast.go.includes("wtime"));
    });
    test("AutoArena batch formats and live targets", async () => {
        const previous = A.store;
        try {
            A.store = {
                data: { settings: A.defaults.settings, players: [], queues: [], tournaments: [], matches: [] },
            };
            const cfg = { players: 8, games: 40, days: 2, cups: 2, size: 4, queues: 2 };
            const build = (options) => A.buildCommunity({ ...cfg, ...options }, () => {}, new AbortController().signal);
            for (const format of ["return", "swiss"]) {
                const b = await build({ format });
                check(
                    b.matches.length === 40 && b.tournaments.every((t) => A.tournamentProgress(t, b.matches).complete)
                );
            }
            const live = await build({
                fresh: true,
                liveOnly: true,
                live: true,
                rotation: ["rapid", "blitz"],
                weights: { rapid: 1, blitz: 3 },
            });
            check(
                live.matches.length === 0 &&
                    live.queues.every((q) => q.goal === 14 && q.enabled && q.weights.blitz === 3)
            );
            check(live.tournaments.every((t) => t.phase === "running"));
        } finally {
            A.store = previous;
        }
    });
    test("Simulation scheduling, disjoint queues, results, cancellation and profile guards", async () => {
        const previous = A.store,
            mode = A.simulation;
        const db = { players: [], queues: [], tournaments: [], matches: [] };
        const cfg = { players: 32, games: 500, days: 7, cups: 4, size: 8, queues: 4, live: true };
        const build = (signal) => A.buildCommunity(cfg, () => {}, signal);
        const ctrl = new AbortController();
        const fails = async (key) => {
            try {
                await build(ctrl.signal);
            } catch (error) {
                check(error.message === key || error.name === key);
                return;
            }
            check(false);
        };
        try {
            A.simulation = false;
            A.store = { data: db };
            check(!A.simulation);
            const batch = await build(ctrl.signal);
            check(batch.matches.length === 500 && batch.queues.length === 4 && batch.tournaments.length === 4);
            check(new Set(batch.queues.flatMap((q) => q.playerIds)).size === 32);
            const ids = new Map(batch.queues.map((q) => [q.id, new Set(q.playerIds)]));
            let last = "";
            for (const m of batch.matches) {
                check(m.startedAt > last && m.white.playerId !== m.black.playerId);
                last = m.endedAt;
                if (!m.event)
                    check(ids.get(m.queueId).has(m.white.playerId) && ids.get(m.queueId).has(m.black.playerId));
                check(A.checkedMatch(m, true).result === m.result);
            }
            check(A.getRatingIndex(batch.matches).changes.size === 500);
            for (const event of batch.tournaments) {
                const state = A.tournamentProgress(event, batch.matches);
                check(state.complete && state.results.size === 28);
                check(A.tournamentPlacements(event, state).reduce((sum, r) => sum + r.earnings, 0) === 10000);
            }
            const m = batch.matches[0];
            check(A.checkedMatch(m).moves.length === m.moves.length);
            const [header, row] = A.gameRows([m], new Map());
            check(header.length === row.length && row.at(-1) === m.sample && row[13] === null);
            check(A.checkedMatch(m).pgn.includes("SIM #" + m.sample));
            expectError(() => A.checkedMatch({ ...m, termination: "flag" }, true), "sim.invalid");
            db.players = batch.players;
            cfg.useRoster = true;
            db.players[0].personality.defense++;
            await fails("sim.custom");
            db.queues = batch.queues;
            await fails("sim.busy");
            ctrl.abort();
            await fails("AbortError");
        } finally {
            A.store = previous;
            A.simulation = mode;
        }
    });
    test("Compressed frames round-trip and reject a truncated archive", async () => {
        if (!window.CompressionStream || !window.DecompressionStream) return;
        const m = {
            white: { name: "W" },
            black: { name: "B" },
            id: "a",
            compact: true,
            control: { whiteMs: 30 },
            moves: [{ uci: "e2e4", clocks: { w: 29, b: 30 }, analysisMs: 1 }],
        };
        const raw = { kind: "szacharena-backup", matches: Array(257).fill(m) };
        const file = await A.compressBackup(raw);
        const restored = await A.readCompressed(file);
        check(restored.matches.length === 257 && A.same(restored.matches[256], m));
        let rejected = false;
        try {
            await A.readCompressed(file.slice(0, -1));
        } catch {
            rejected = true;
        }
        check(rejected);
    });
    test("Fresh simulation uses the active custom profile on every Stockfish turn", async () => {
        const prior = A.store,
            mode = A.simulation,
            select = A.selectMove,
            decisions = [];
        const players = [A.makePlayer("A", "custom"), A.makePlayer("B", "defensive")];
        players[0].personality.aggression = 99;
        try {
            A.simulation = true;
            A.store = { data: { queues: [], tournaments: [], matches: [], players } };
            A.selectMove = (...args) => {
                decisions.push(args[2]);
                return select(...args);
            };
            const cfg = { players: 2, games: 1, days: 1, cups: 0, queues: 1, size: 2, useRoster: true, fresh: true };
            const {
                matches: [game],
            } = await A.buildCommunity(cfg, () => {}, new AbortController().signal);
            check(game.batch && game.sample == null && decisions.length === game.moves.length);
            check(decisions.every((p, i) => A.same(p, (i % 2 ? game.black : game.white).personality)));
            check(decisions.some((p) => p.aggression === 99));
            const checked = A.checkedMatch(game);
            check(checked.pgn.includes("SF batch") && checked.moves.at(-1).fen);
            check(game.styleTotals.w.samples + game.styleTotals.b.samples === decisions.length);
            A.simulation = false;
            check(A.checkedMatch(game).batch);
        } finally {
            A.selectMove = select;
            A.store = prior;
            A.simulation = mode;
        }
    });
    test("Real offline Stockfish workers, alternating positions, and cancellation", async () => {
        const engines = [new A.Stockfish(false), new A.Stockfish(false)];
        try {
            const info = await Promise.all(engines.map((engine) => engine.init(A.defaults.engine)));
            check(engines[0].worker !== engines[1].worker && info.every((row) => row.name.includes("Stockfish 17.1")));
            check(info[0].options.Threads.max === 1 && info[0].options.UCI_Elo.max > info[0].options.UCI_Elo.min);
            const after = new Chess();
            A.playUci(after, "e2e4");
            const replies = await Promise.all(
                engines.map((engine, i) =>
                    engine.analyze({
                        position: i ? "position startpos moves e2e4" : "position startpos",
                        go: "go depth 5",
                        expected: A.defaults.engine.multiPV,
                        generation: i,
                        timeout: 10000,
                    })
                )
            );
            check(A.findMove(new Chess(), replies[0].bestmove) && A.findMove(after, replies[1].bestmove));
            check(replies.every((reply, i) => reply.generation === i && reply.info.nodes > 0 && reply.rows.length > 1));
            const canceled = engines[0]
                .analyze({
                    position: "position startpos",
                    go: "go depth 28",
                    expected: 4,
                    generation: 3,
                    timeout: 10000,
                })
                .then(
                    () => false,
                    (error) => error.message === "error.engineCancelled"
                );
            engines[0].close();
            check(await canceled);
        } finally {
            engines.forEach((engine) => engine.close());
        }
    });
    test("One Stockfish worker can change playing strength and MultiPV between turns", async () => {
        const engine = new A.Stockfish(false),
            sent = [];
        const send = engine.send.bind(engine);
        engine.send = (command) => {
            sent.push(command);
            send(command);
        };
        const weak = { ...A.defaults.engine, skillLevel: 1, strengthMode: "skill", multiPV: 4 };
        const strong = { ...weak, strengthMode: "full", multiPV: 1 };
        try {
            await engine.init(weak);
            const worker = engine.worker;
            const start = await engine.analyze({
                position: "position startpos",
                go: "go depth 5",
                expected: 4,
                generation: 1,
                timeout: 8000,
            });
            await engine.configure(strong, 1, true);
            const answer = await engine.analyze({
                position: "position startpos moves " + start.bestmove,
                go: "go depth 5",
                expected: 1,
                generation: 2,
                timeout: 8000,
            });
            const game = new Chess();
            check(A.playUci(game, start.bestmove) && A.playUci(game, answer.bestmove));
            check(engine.worker === worker && answer.rows.length === 1);
            check(
                sent.includes("setoption name Skill Level value 1") &&
                    sent.includes("setoption name Skill Level value 20")
            );
            const before = sent.length;
            check(engine.configure(strong, 1) === undefined && sent.length === before);
        } finally {
            engine.close();
        }
    });
    test("The bundled Stockfish accepts real UCI Elo limits and turns them off for full strength", async () => {
        const engine = new A.Stockfish(false),
            sent = [];
        const send = engine.send.bind(engine);
        engine.send = (command) => {
            sent.push(command);
            send(command);
        };
        const config = { ...A.defaults.engine, strengthMode: "elo", targetElo: 1320 };
        try {
            const { options } = await engine.init(config);
            check(options.UCI_Elo.min === 1320 && options.UCI_Elo.max === 3190);
            await engine.configure({ ...config, targetElo: 3190 }, 1, true);
            await engine.configure({ ...config, strengthMode: "full" }, 1, true);
            check(
                sent.includes("setoption name UCI_Elo value 1320") && sent.includes("setoption name UCI_Elo value 3190")
            );
            check(
                sent.includes("setoption name UCI_LimitStrength value true") &&
                    sent.includes("setoption name UCI_LimitStrength value false")
            );
            const result = await engine.analyze({
                position: "position startpos",
                go: "go depth 4",
                expected: 4,
                generation: 1,
                timeout: 8000,
            });
            check(A.findMove(new Chess(), result.bestmove));
        } finally {
            engine.close();
        }
    });
    test("Real post-game review can cancel, resume, and reanalyze moves outside MultiPV", async () => {
        const chess = new Chess();
        const record = {
            status: "finished",
            initialFen: A.startFen,
            moves: moves(chess, "f2f3 e7e5 g2g4 d8h4").map((move) => ({ uci: A.uciMove(move), fen: move.after })),
        };
        const queries = [];
        const original = A.Stockfish.prototype.analyze;
        A.Stockfish.prototype.analyze = function (request) {
            queries.push(request.go);
            return original.call(this, request);
        };
        try {
            const abort = new AbortController();
            const partial = await A.runGameReview(record, null, () => abort.abort(), abort);
            check(partial.rows.length === 1);
            const full = await A.runGameReview(record, partial, () => {}, new AbortController());
            check(full.rows.length === 4 && A.same(partial.rows[0], full.rows[0]));
            check(queries.some((command) => command.includes("searchmoves")));
            check(full.rows[2]?.reason === "allowsMate" && full.rows[3]?.reason === "keepsMate");
            check(A.same(A.checkedReview(full, record), full));
            const corrupted = A.clone(full);
            corrupted.rows[3].line = ["d8h4", "a1a8"];
            expectError(() => A.checkedReview(corrupted, record), "error.move");
        } finally {
            A.Stockfish.prototype.analyze = original;
        }
    });
})(Arena);
