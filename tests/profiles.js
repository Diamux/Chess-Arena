(function (A) {
    "use strict";
    const { test, check, expectError, position, moves } = A.tests;
    test("Personality changes a legal choice and respects the evaluation cap", () => {
        const game = new Chess(),
            candidate = (move, value) => ({ pv: [move], score: { kind: "cp", value, bound: null } });
        const analysis = { bestmove: "a2a3", rows: [candidate("a2a3", 5), candidate("e2e4", 5)] };
        const preset = {
            preset: "custom",
            ...Object.fromEntries(A.traits.map((key) => [key, 50])),
            centerControl: 100,
            randomness: 0,
            maxEvaluationLossCp: 20,
        };
        check(A.selectMove(game, analysis, A.presets.perfect, "a", 0, position(game)).uci === "a2a3");
        const selected = A.selectMove(game, analysis, preset, "a", 0, position(game));
        check(selected.uci === "e2e4" && selected.traits.centerControl > 0);
        analysis.rows[1].score.value = -30;
        check(A.selectMove(game, analysis, preset, "a", 0, position(game)).uci === "a2a3");
        check(game.fen() === A.startFen && A.seeded("abc", "1:e2e4") === A.seeded("abc", "1:e2e4"));
    });
    test("A personality cannot upgrade the move returned by a weaker Stockfish setting", () => {
        const game = new Chess(),
            row = (move, value) => ({ pv: [move], score: { kind: "cp", value, bound: null } });
        const handicap = { bestmove: "a2a3", rows: [row("e2e4", 90), row("a2a3", 25), row("d2d4", 24)] };
        const style = { ...A.presets.center_strategist, randomness: 0, maxEvaluationLossCp: 150 };
        const choose = (engine, reply = handicap) => A.selectMove(game, reply, style, "a", 0, position(game), engine);
        for (const engine of [
            { strengthMode: "skill", skillLevel: 1 },
            { strengthMode: "elo", targetElo: 1800 },
        ]) {
            const result = choose(engine);
            check(
                result.uci !== "e2e4" &&
                    result.candidates.some((row) => row.uci === "e2e4" && row.reason === "strengthGuard")
            );
            check(choose(engine, { ...handicap, rows: [handicap.rows[0], handicap.rows[2]] }).uci === "a2a3");
        }
        check(choose({ strengthMode: "skill", skillLevel: 20 }).uci === "e2e4");
        check(game.fen() === A.startFen);
    });
    test("An exchange-oriented profile distinguishes a trade from winning a free pawn", () => {
        const game = new Chess("4k3/8/2p5/3p4/4P1p1/5P2/8/4K3 w - - 0 1");
        const row = (pv) => ({ pv, score: { kind: "cp", value: 0, bound: null } });
        const reply = { bestmove: "f3g4", rows: [row(["f3g4"]), row(["e4d5", "c6d5"])] };
        const base = {
            preset: "custom",
            ...Object.fromEntries(A.traits.map((trait) => [trait, 50])),
            randomness: 0,
            riskTolerance: 100,
            maxEvaluationLossCp: 10,
        };
        const pick = (tradePreference) =>
            A.selectMove(game, reply, { ...base, tradePreference }, "seed", 0, position(game));
        check(pick(100).uci === "e4d5" && pick(0).uci === "f3g4");
        check(A.materialChange({ color: "w", captured: "r", promotion: "q" }, "w") === 1300);
    });
    test("Custom styles preserve the original plan, specialties and all temperament settings", () => {
        const original = A.presets.king_hunter;
        const copy = A.checkedPersonality({ ...original, ...A.identity(original), preset: "custom" });
        check(A.same(A.identity(original), A.identity(copy)));
        expectError(() => A.checkedPersonality({ ...copy, focus: ["bad"] }), "error.data");
        const game = new Chess(),
            analysis = {
                bestmove: "e2e4",
                rows: ["e2e4", "d2d4", "b1c3"].map((uci) => ({
                    pv: [uci],
                    score: { kind: "cp", value: 20, bound: null },
                })),
            };
        const choose = (p) => A.selectMove(game, analysis, p, "test", 0, position(game), A.defaults.engine);
        check(A.same(choose(copy), choose(original)));
        check(choose(copy).decision.plan === "attack");
        check(A.searchWidth(A.defaults.engine, { mode: "quality" }, game, 20) === 8);
        check(A.searchWidth(A.defaults.engine, { mode: "quality", fast: true }, game, 20) === 4);
        check(A.searchWidth({ ...A.defaults.engine, multiPV: 1 }, { mode: "quality" }, game, 20) === 1);
        for (let i = 0; i < 100; i++)
            check(
                A.selectMove(game, analysis, A.presets.perfect, String(i), 0, position(game), {
                    strengthMode: "rookie",
                }).uci === "e2e4"
            );
    });
    test("Learning requires a finished real game and reviews change decisions without modifying DNA", () => {
        const player = A.makePlayer("Ares", "aggressive"),
            rival = A.makePlayer("Kai", "defensive");
        const players = [player, rival],
            white = A.snapshot(player),
            black = A.snapshot(rival),
            game = new Chess();
        const settings = { ...A.defaults.settings, bookMemory: false };
        const analysis = {
            bestmove: "a2a3",
            rows: ["a2a3", "h2h3"].map((uci) => ({ pv: [uci], score: { kind: "cp", value: 0, bound: null } })),
        };
        const choose = () =>
            A.selectMove(
                game,
                analysis,
                player.personality,
                "seed",
                0,
                position(game),
                player.engine,
                A.minds(white, black, players, settings).w
            );
        const first = choose(),
            record = {
                white,
                black,
                rated: true,
                initialFen: A.startFen,
                status: "finished",
                control: {},
                moves: [{ uci: first.uci, why: first }],
                evolution: { version: 2 },
                review: { rows: [{ lossCp: 180 }] },
            };
        for (const patch of [
            { sample: 0 },
            { imported: true },
            { status: "interrupted" },
            { status: "in_progress" },
            { evolution: null },
        ])
            A.learn(players, settings, { ...record, ...patch });
        A.learn(players, { freeze: true }, record);
        check(!player.career);
        A.learn(players, settings, record);
        check(player.career.xp === 100 && choose().uci === first.uci);
        A.learn(players, settings, record, true);
        check(player.career.games === 1 && player.career.errors.length === 1 && choose().uci !== first.uci);
        check(A.same(white, A.snapshot(player)) && A.same(A.checkedPlayer(player).career, player.career));
        const corrupted = A.clone(player);
        corrupted.career.queue = [["invalid", "e2e4", 0]];
        expectError(() => A.checkedPlayer(corrupted), "error.fen");
        settings.errorMemory = false;
        check(choose().uci === first.uci);
        player.growth = "off";
        A.learn(players, settings, record);
        check(player.career.games === 1);
    });
    test("Five thousand training updates preserve personality, bound progress and retain a reproducible snapshot", () => {
        const p = A.makePlayer("Atlas", "positional"),
            q = A.makePlayer("B", "perfect");
        const white = A.snapshot(p),
            black = A.snapshot(q),
            players = [p, q],
            settings = A.defaults.settings;
        const m = {
            white,
            black,
            rated: true,
            status: "finished",
            initialFen: A.startFen,
            control: {},
            result: "1-0",
            evolution: { version: 2 },
            moves: [{ uci: "e2e4", why: { loss: 2 } }],
        };
        for (let n = 0; n < 5000; n++) A.learn(players, settings, m);
        const ctx = A.minds(white, black, players, settings);
        check(
            ctx.w.progress === 1 && p.career.xp === 500000 && p.career.book.length === 1 && p.career.book[0][2] === 5000
        );
        check(!q.career && A.same(A.snapshot(p), white) && A.checkedPlayer(p).career.rivals.length === 1);
    });
    test("A shallow line cannot spend a deep-search risk budget", () => {
        const game = new Chess(),
            reply = {
                bestmove: "a2a3",
                rows: ["a2a3", "e2e4"].map((uci, i) => ({
                    depth: 3,
                    pv: [uci],
                    score: { kind: "cp", value: 20 - 19 * i, bound: null },
                })),
            };
        const why = A.selectMove(
            game,
            reply,
            A.presets.center_strategist,
            "shallow",
            0,
            position(game),
            A.defaults.engine
        );
        check(why.uci === "a2a3" && why.candidates.some((r) => r.reason === "loss"));
    });
    test("Tactical safety overrides preferences, including mating lines", () => {
        const game = new Chess(),
            analysis = {
                bestmove: "d2d4",
                rows: [
                    { pv: ["d2d4"], score: { kind: "mate", value: 2, bound: null } },
                    { pv: ["e2e4"], score: { kind: "cp", value: 500, bound: null } },
                ],
            };
        for (const preset of Object.values(A.presets))
            check(
                A.selectMove(game, analysis, preset, "mate", 0, position(game), A.defaults.engine).uci ===
                    analysis.bestmove
            );
    });
    test("Versioned player data validation", () => {
        const player = A.makePlayer("Sample");
        check(A.checkedPlayer(player).name === "Sample");
        expectError(() => A.checkedPlayer({ ...player, schemaVersion: 99 }), "error.version");
        expectError(() => A.checkedPlayer({ ...player, engine: { ...player.engine, hashMB: 999999 } }), "error.data");
        expectError(() => A.checkedPlayer({ ...player, avatar: "http://example.invalid/a.png" }), "error.data");
    });
    test("Legacy presets and saved styles retain traits and separate their base from focus", () => {
        const original = A.presets.very_aggressive;
        check(A.identity(original).base === "aggressive");
        check(A.same(A.identity(original).focus, ["king_hunter", "initiative"]));
        const custom = A.checkedPersonality({ ...original, ...A.identity(original), preset: "custom" });
        const edited = A.withFocus(custom, ["open"]);
        check(
            A.identity(edited).base === "aggressive" &&
                edited.intensity === 100 &&
                edited.riskTolerance === original.riskTolerance
        );
        check(A.identity(custom).focus.length === 2 && !original.base);
        check(A.same(A.withFocus(original, A.identity(original).focus), original));
    });
    test("All 20 presets remain readable and the new profiles pass validation", () => {
        const grouped = Object.keys(A.presets);
        check(grouped.length === 20 && new Set(grouped).size === grouped.length);
        for (const id of grouped) {
            check(A.checkedPersonality(A.presets[id]).preset === id);
            check(A.i18n.has("style." + id) && A.i18n.has("style.desc." + id));
        }
        check(A.presets.materialist.riskTolerance < A.presets.king_hunter.riskTolerance);
        check(A.presets.counterattack.defense > A.presets.initiative.defense);
    });
    test("Review distinguishes ordinary loss, lost mates, and candidate sacrifices", () => {
        const cp = (value) => ({ kind: "cp", value, bound: null });
        const mate = (value) => ({ kind: "mate", value, bound: null });
        check(A.judgeReviewMove(cp(50), cp(40)).grade === "best");
        check(A.judgeReviewMove(cp(50), cp(0)).grade === "good");
        check(A.judgeReviewMove(cp(50), cp(-50)).grade === "inaccuracy");
        check(A.judgeReviewMove(cp(50), cp(-150)).grade === "mistake");
        check(A.judgeReviewMove(cp(50), cp(-151)).grade === "blunder");
        check(A.judgeReviewMove(mate(2), cp(890)).reason === "missesMate");
        check(A.judgeReviewMove(cp(22), mate(-4)).reason === "allowsMate");
        check(A.judgeReviewMove(mate(-7), mate(-3)).reason === "shortensMate");
        check(A.judgeReviewMove(cp(22), { ...cp(22), bound: "lowerbound" }) === null);
        check(A.reviewSacrifice("4k3/5p2/8/8/2B5/8/P7/4K3 w - - 0 1", ["c4f7", "e8f7", "a2a3"]) === 230);
        check(A.reviewLine(A.startFen, ["e2e4", "e7e2"]) === null);
    });
    test("Parallel PL and EN dictionaries and plural forms", () => {
        const old = A.i18n.language;
        try {
            check(A.same(A.i18n.keys("pl").sort(), A.i18n.keys("en").sort()));
            A.i18n.setLanguage("pl");
            check(A.t("notice.imported", { count: 2, number: 2 }).includes("rekordy"));
            A.i18n.setLanguage("en");
            check(A.t("notice.imported", { count: 1, number: 1 }) === "Imported 1 record.");
        } finally {
            A.i18n.setLanguage(old);
        }
    });
    test("Legacy reviews survive upgrades and modern reviews validate at each depth", () => {
        const record = { status: "finished", initialFen: A.startFen, moves: [{ uci: "e2e4" }] };
        const bestScore = { kind: "cp", value: 12, bound: null };
        const row = {
            grade: "best",
            best: "e2e4",
            bestScore,
            playedScore: bestScore,
            depth: 12,
            line: ["e2e4"],
            lossCp: 0,
            reason: "loss",
        };
        const old = { methodVersion: 1, depth: 12, engineVersion: A.engineBuild, rows: [row] };
        check(A.same(A.checkedReview(old, record), old));
        for (const depth of [8, 12, 16]) {
            const review = {
                ...old,
                methodVersion: 2,
                depth,
                rows: [{ ...row, depth, expected: 1100, playedExpected: 1100, alternative: 600, grade: "great" }],
            };
            check(A.same(A.checkedReview(review, record), review));
            review.rows[0].depth = 18;
            check(A.same(A.checkedReview(review, record), review));
            review.rows[0].expected = 2001;
            expectError(() => A.checkedReview(review, record), "error.data");
        }
    });
    test("WDL changes the grade only with comparable scores and respects forced moves", () => {
        const loss = { grade: "blunder", reason: "loss", lossCp: 250 };
        check(A.contextGrade(loss, { expected: 1990, playedExpected: 1980 }, false) === "good");
        check(A.contextGrade(loss, { expected: 1800, playedExpected: 1000 }, false) === "missed");
        check(A.contextGrade(loss, {}, false) === "blunder");
        check(A.contextGrade(loss, {}, true) === "forced");
        check(A.contextGrade(loss, { expected: 1000, playedExpected: 100 }, false) === "blunder");
    });
    test("Review fills a hole, deepens one move and keeps the original review unchanged", async () => {
        const game = new Chess(),
            record = {
                status: "finished",
                initialFen: A.startFen,
                moves: moves(game, "e2e4 e7e5").map((m) => ({ uci: A.uciMove(m), fen: m.after })),
            };
        const original = A.Stockfish,
            status = A.engineStatus,
            probe = A.probeIfNeeded,
            calls = [];
        try {
            A.engineStatus = "ready";
            A.probeIfNeeded = async () => {};
            A.Stockfish = class {
                options = {};
                async init() {
                    return { name: A.engineBuild };
                }
                async analyze({ position, go }) {
                    calls.push(go);
                    const bestmove = position.includes(" moves ") ? "e7e5" : "e2e4";
                    return {
                        bestmove,
                        rows: [
                            {
                                depth: Number(go.split(" ")[2]),
                                pv: [bestmove],
                                score: { kind: "cp", value: 5, bound: null },
                                wdl: [200, 650, 150],
                            },
                        ],
                    };
                }
                close() {}
            };
            const run = (r, o) => A.runGameReview(record, r, () => {}, new AbortController(), o);
            const first = await run(null, { depth: 8 });
            check(first.rows.length === 2 && first.rows[0].expected === 1050);
            first.rows[0] = null;
            const filled = await run(first, {});
            check(calls.length === 3 && first.rows[0] === null && filled.rows[0].grade === "best");
            const deep = await run(filled, { only: 1 });
            check(calls.length === 4 && deep.rows[1].depth === 18 && filled.rows[1].depth === 8);
            check(A.same(A.checkedReview(deep, record), deep));
            check((await run(deep, { restart: true, depth: 16 })).rows.every((r) => r.depth === 16));
        } finally {
            A.Stockfish = original;
            A.engineStatus = status;
            A.probeIfNeeded = probe;
        }
    });
    test("The principal variation never supplies a score for a different move", () => {
        const score = { kind: "cp", value: 80, bound: null };
        const move = { uci: "e2e4", why: { selectedScore: null }, info: { pv: ["d2d4"], score } };
        check(A.playedScore(move) === null);
        move.info.pv[0] = move.uci;
        check(A.playedScore(move) === score);
        score.bound = "upperbound";
        check(A.playedScore(move) === null);
    });
})(Arena);
