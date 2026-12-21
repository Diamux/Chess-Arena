(function (A) {
    "use strict";
    const { test, check, expectError, testEvent, resultFor } = A.tests;
    test("Open matchmaking rotates opponents and colors, then respects rest time", () => {
        const players = ["a", "b", "c", "d"].map((id) => ({ id, revision: 1 }));
        const match = {
            id: "open",
            arenaId: "rapid",
            startedAt: "2026-01-01T00:00:00.000Z",
            endedAt: "2026-01-01T00:00:05.000Z",
            status: "finished",
            white: { playerId: "a" },
            black: { playerId: "b" },
        };
        const history = A.autoplayHistory([match], "rapid");
        const now = Date.parse(match.endedAt),
            ratings = new Map([
                ["a/1", { current: 1500 }],
                ["c/1", { current: 1545 }],
            ]);
        const keys = (result) => result.pair.map((player) => player.id).join("");
        check(keys(A.autoplayPair(players, new Set(), history, ratings, 5000, now)) === "cd");
        const remaining = new Set(["c", "d"]);
        const resting = A.autoplayPair(players, remaining, history, ratings, 5000, now);
        check(!resting.pair && resting.waitUntil === now + 5000);
        check(keys(A.autoplayPair(players, remaining, history, ratings, 5000, now + 5000)) === "ba");
        const open = A.autoplayPair(players, new Set(["a"]), history, ratings, 0, now);
        check(new Set(open.pair.map((player) => player.id)).size === 2);
        const near = A.autoplayPair(players, new Set(), A.autoplayHistory([], "rapid"), ratings, 0, now);
        check(keys(near) === "ab");
        const starting = A.autoplayPair(players, new Set(), A.autoplayHistory([], "rapid"), ratings, 0, now, true);
        check(
            new Set(starting.pair.map((player) => player.id)).has("d") &&
                starting.pair.every((player) => !ratings.has(player.id + "/1"))
        );
    });
    test("A mixed queue spreads work across arenas and rotates their official tempi", () => {
        const config = { ...A.defaults.queue, id: "club", rotation: ["bullet", "rapid"] };
        const stats = [
            { arenaId: "bullet", games: 0, players: new Set(), controls: new Map() },
            { arenaId: "rapid", games: 0, players: new Set(), controls: new Map() },
        ];
        const first = A.nextQueueMode(config, [], stats);
        const next = A.nextQueueMode(config, [{ ...first, queueId: "club", source: "autoplay" }], stats);
        check(first.arenaId === "bullet" && next.arenaId === "rapid");
        stats[0].games = stats[1].games = 1;
        stats[0].controls.set("1+0", 1);
        const secondBullet = A.nextQueueMode(config, [], stats);
        check(
            secondBullet.arenaId === "bullet" &&
                secondBullet.control.id === "1+1" &&
                A.isOfficialControl("bullet", secondBullet.control)
        );
    });
    test("Workload limits account for CPU, memory, and existing settings", () => {
        check(A.hardwareCapacity(4, 2).tables === 2);
        check(A.hardwareCapacity(16, 8).tables === 16);
        check(A.hardwareCapacity(16, 8).automatic === 8);
        const settings = A.checkedSettings({ ...A.defaults.settings, tables: 1, searchThreads: 8, contrast: "high" });
        check(A.tableLimit(settings) === 1 && A.autoTableLimit(settings) === 1 && settings.contrast === "high");
        check(A.checkedSettings({}).searchThreads === 1 && A.sharedHashLimit(settings) === A.hardware.hashBudget);
    });
    test("Legacy autoplay becomes one queue, while saved queues keep separate controls", () => {
        const { parallel, ...legacy } = A.defaults.queue;
        const [migrated] = A.checkedQueues(undefined, { ...legacy, enabled: true });
        check(migrated.id === A.legacyQueueId && migrated.enabled && migrated.parallel === parallel);
        check(migrated.playerIds === null && A.queueIdFor({ source: "autoplay" }) === A.legacyQueueId);
        const lounge = { ...migrated, id: "lounge", name: "Lounge", arenaId: "rapid", tempo: "10+0", enabled: false };
        const restored = A.checkedQueues([migrated, lounge]);
        check(restored.length === 2 && restored[1].tempo !== restored[0].tempo && !restored[1].enabled);
        expectError(() => A.checkedQueues([migrated, migrated]), "error.conflict");
        expectError(() => A.checkedQueue({ ...lounge, playerIds: ["a", "a"] }), "error.data");
    });
    test("Player game breakdown keeps source, perspective, opening, and reviewed moves", () => {
        const mock = {
            id: "one",
            status: "finished",
            result: "1-0",
            source: "autoplay",
            termination: "checkmate",
            initialFen: A.startFen,
            startedAt: "2026-01-01T00:00:00.000Z",
            endedAt: "2026-01-01T00:00:10.000Z",
            moves: ["e4", "e5", "Nf3", "Nc6"].map((san, i) => ({ san, color: i % 2 ? "b" : "w" })),
            review: { rows: [{ grade: "best" }, { grade: "good" }, null, { grade: "mistake" }] },
        };
        const report = A.gameInsights([mock], () => "b");
        check(report.recent[0].outcome === "losses" && report.sources.get("autoplay").losses === 1);
        check(report.endings.get("checkmate").games === 1 && report.openings.has("1. e4 e5 2. Nf3 Nc6"));
        check(report.averageSeconds === 10 && report.reviewed === 2 && !report.grades.has("best"));
    });
    test("Automatic pacing protects opening moves and responds to time pressure", () => {
        const c = A.arenas.classical.controls[0],
            k = new A.ChessClock(c);
        const first = A.goCommand(c, k, k.snapshot(), A.defaults.engine);
        check(!first.go.includes("depth") && first.softStop < 1000);
        const budget = (left, legal) => A.clockBudget(c.whiteMs, left, 0, 32, legal);
        check(budget(1000000, 35) > budget(60000, 35));
        check(budget(60000, 1) < budget(60000, 35));
        check(budget(50, 20) < 50);
    });
    test("Large bot queues retain 1024 unique cards", () => {
        const playerIds = Array.from({ length: 1024 }, (_, n) => "bot" + n);
        const queue = { ...A.defaults.queue, id: "club", name: "Club", playerIds };
        check(A.checkedQueue(queue).playerIds.length === 1024);
        expectError(() => A.checkedQueue({ ...queue, playerIds: [...playerIds, "overflow"] }), "error.data");
        check(A.hardwareCapacity(32, 8).tables === 32 && A.hardwareCapacity(32, 4).tables === 8);
    });
    test("Target 50 prefers stronger or weaker rivals without crossing the Elo window", () => {
        const players = ["a", "b", "c", "d", "e"].map((id) => ({ id, revision: 1 }));
        const ratings = new Map(players.map((p, i) => [p.id + "/1", { current: [1500, 1500, 1545, 1455, 1565][i] }]));
        const history = A.autoplayHistory([], "rapid");
        function rival(score, count, target50 = true) {
            history.recent.set("a/1", Array(count).fill(score));
            return A.queuePairs(players, new Set(), history, ratings, 0, 500, { ...A.matchDefaults, target50 }).pair[1]
                .id;
        }
        check(rival(1, 20) === "c" && rival(0, 20) === "d");
        check(rival(1, 4) === "b" && rival(0.5, 20) === "b" && rival(1, 20, false) === "b");
    });
    test("Target form counts only the last 20 local queue games per revision and arena", () => {
        const games = Array.from({ length: 25 }, (_, i) => ({
            id: String(i),
            endedAt: new Date(1000 + i).toISOString(),
            status: "finished",
            source: "autoplay",
            arenaId: "rapid",
            control: { id: "10+0" },
            result: i < 5 ? "0-1" : "1-0",
            white: { playerId: "a", revision: 2 },
            black: { playerId: "b", revision: 1 },
        }));
        const last = games.at(-1);
        const history = A.autoplayHistory(
            [
                ...games,
                { ...last, imported: true, result: "0-1" },
                { ...last, source: undefined, result: "0-1" },
                { ...last, arenaId: "blitz", result: "0-1" },
            ],
            "rapid"
        );
        check(!history.recent.has("a/1") && history.recent.get("a/2").length === 20);
        check(history.recent.get("a/2").every((s) => s === 1) && history.recent.get("b/1").every((s) => s === 0));
    });
    test("Queue settings keep old games distinct and reject conflicting selection modes", () => {
        const q = { ...A.defaults.queue, id: "club", name: "Club" };
        check(!A.checkedQueue(q).matchmaking.target50);
        const mode = A.checkedQueue({ ...q, matchmaking: { target50: true, random: true, byElo: false } }).matchmaking;
        check(mode.target50 && mode.byElo && !mode.random);
        check(A.targetState({}) === "na" && A.targetState({ source: "autoplay" }) === "unknown");
        check(A.targetState({ source: "autoplay", target50: false }) === "off");
    });
    test("Report separates win rate, draw-adjusted score and profile deviation", () => {
        const white = { playerId: "a", name: "<b>", revision: 1, personality: { preset: "balanced" } };
        const black = { ...white, playerId: "b", name: "=2+2" };
        const games = Array.from({ length: 5 }, (_, i) => ({
            id: String(i),
            arenaId: "rapid",
            source: "autoplay",
            target50: true,
            white,
            black,
            control: { label: "10+0" },
            moves: [],
            termination: "checkmate",
            result: i === 4 ? "1/2-1/2" : "1-0",
        }));
        const sides = new Map(
            games.map((m) => [
                m.id,
                [
                    ["w", white],
                    ["b", black],
                ],
            ])
        );
        const groups = A.reportGroups(games, sides, new Map());
        check(groups.comparison[0].slice(1).join() === "5,20,,2,40");
        const rows = A.playerRows(groups.players);
        check(rows[1][10] === 80 && rows[1][11] === 90 && rows[2][11] === 10);
        check(!A.reportHTML(groups, ["<script>"]).includes("<script>"));
        games[0].target50 = false;
        const split = A.reportGroups(games, sides, new Map());
        const html = A.reportHTML(split, [], null, ["players"]);
        check(split.players.length === 4 && html.split("<tr>").length === 4 && !html.includes(A.t("club.target50")));
        const data = A.gameRows(games, new Map());
        check(data[0].length === data[1].length && data.length === 6);
    });
    test("Spreadsheet exports preserve text, numeric cells, local delimiters and ZIP structure", async () => {
        const old = A.i18n.language;
        try {
            for (const lang of ["pl", "en"]) {
                A.i18n.setLanguage(lang);
                const rows = [
                    ["A", "B", "C"],
                    ["=1+1", 'Łódź "A"', -3.5],
                ];
                const csv = A.csv(rows);
                check(
                    csv.includes("'=1+1") &&
                        csv.includes('Łódź ""A""') &&
                        csv.includes(lang === "pl" ? ";-3,5" : ",-3.5")
                );
                const bytes = new Uint8Array(await A.workbook([["Test", rows]]).arrayBuffer());
                const text = new TextDecoder().decode(bytes);
                check(
                    text.startsWith("PK") &&
                        text.includes("<v>-3.5</v>") &&
                        !text.includes("<f>") &&
                        text.includes("=1+1")
                );
            }
        } finally {
            A.i18n.setLanguage(old);
        }
    });
    test("Target rejects opposite rating bands even with only two available players", () => {
        for (const values of [
            [1500, 1510, 1520],
            [1499, 1500, 1500, 1500, 1500, 1500, 1500, 1501],
            Array.from({ length: 1024 }, (_, i) => 1500 + i / 100),
        ]) {
            const players = values.map((v, i) => ({ id: "p" + i, revision: 1 }));
            const busy = new Set(players.slice(1, -1).map((p) => p.id));
            const ratings = new Map(players.map((p, i) => [p.id + "/1", { current: values[i] }]));
            const pair = (target50) =>
                A.queuePairs(players, busy, A.autoplayHistory([], "rapid"), ratings, 0, 500, {
                    ...A.matchDefaults,
                    target50,
                }).pair;
            check(pair(false) && !pair(true));
        }
    });
    test("Target ceiling survives long waits and loose settings, tied players remain eligible", () => {
        const players = ["a", "b"].map((id) => ({ id, revision: 1 }));
        for (const gap of [0, 100, 101]) {
            const ratings = new Map([
                ["a/1", { current: 1500 }],
                ["b/1", { current: 1500 + gap }],
            ]);
            const pair = (now) =>
                A.queuePairs(
                    players,
                    new Set(),
                    A.autoplayHistory([], "rapid"),
                    ratings,
                    0,
                    now,
                    { ...A.matchDefaults, target50: true, maximum: 3000 },
                    "hard" + gap
                ).pair;
            check(Boolean(pair(1)) === (gap === 0));
            check(Boolean(pair(150001)) === gap <= 100);
        }
    });
    test("Windows expand on schedule without ever crossing the cap", () => {
        const players = ["a", "b"].map((id) => ({ id, revision: 1 }));
        const history = A.autoplayHistory([], "rapid");
        for (const [gap, delay] of [
            [51, 10000],
            [101, 30000],
            [151, 60000],
            [205, 120000],
            [251, Infinity],
        ]) {
            const ratings = new Map([
                ["a/1", { current: 2000 }],
                ["b/1", { current: 2000 - gap }],
            ]);
            const pair = (t) =>
                A.queuePairs(players, new Set(), history, ratings, 0, t, A.matchDefaults, "test" + gap).pair;
            check(!pair(1));
            if (isFinite(delay)) {
                check(!pair(delay));
                check(pair(delay + 1));
            } else check(!pair(9999999));
        }
    });
    test("An isolated leader does not block two other pairs", () => {
        const players = ["a", "b", "c", "d", "e"].map((id) => ({ id, revision: 1 }));
        const ratings = new Map(players.map((p, i) => [p.id + "/1", { current: [2800, 1400, 1410, 2000, 1990][i] }]));
        const { pairs } = A.queuePairs(
            players,
            new Set(),
            A.autoplayHistory([], "rapid"),
            ratings,
            0,
            500,
            A.matchDefaults,
            "batch",
            2
        );
        check(pairs.length === 2 && !pairs.flat().some((p) => p.id === "a") && new Set(pairs.flat()).size === 4);
    });
    test("Eligibility uses the requested arena, current revision and ten rated games", () => {
        const players = ["a", "b", "c", "d"].map((id) => ({ id, name: id, revision: 1, engine: A.defaults.engine }));
        const pool = new Map([
            ["a/1", { current: 2300, ratedGames: 10 }],
            ["b/1", { current: 2400, ratedGames: 9 }],
            ["c/1", { current: 1800, ratedGames: 30 }],
            ["d/2", { current: 2500, ratedGames: 100 }],
        ]);
        const rows = A.screenRoster(
            players,
            { min: 2200, games: 0, established: true, arena: "rapid" },
            { rapid: pool },
            "bullet"
        );
        check(rows.map((r) => r.reason).join("/") === "games//elo/unrated");
    });
    test("Incremental Elo matches a rebuild and settles at ten games", () => {
        const event = testEvent("cycle", 2),
            list = [];
        const index = A.getRatingIndex([]);
        for (let i = 0; i < 10; i++) {
            const game = resultFor(event, A.tournamentFixture(event, i), "1-0");
            list.push(game);
            A.getRatingIndex([game], index);
        }
        check(!index.pools.rapid.get("bot0/1").provisional);
        check(A.same([...index.changes], [...A.getRatingIndex(list).changes]));
    });
    test("Profile accents and favorites survive validation without changing the engine revision", () => {
        const p = A.makePlayer("Club");
        check(A.profileColors.length === 12 && !A.checkedPlayer(p).favorite);
        for (const color of A.profileColors) {
            const saved = A.checkedPlayer({ ...p, avatar: null, color, favorite: true });
            check(saved.favorite && saved.revision === 1 && A.avatar(null, 28, saved.color).includes(color));
        }
        check(!A.avatar("bN", 24, "red;display:none").includes("display:none"));
        expectError(() => A.checkedPlayer({ ...p, color: "red" }), "error.data");
    });
    test("Opening recognition distinguishes lines after the fourth ply", () => {
        const classify = (line) =>
            A.opening({ initialFen: A.startFen, moves: line.split(" ").map((san) => ({ san })) });
        check(classify("e4 e5 Nf3 Nc6 Bb5") == A.t("book.ruy"));
        check(classify("e4 e5 Nf3 Nc6 Bc4") == A.t("book.italian"));
        check(classify("d4 Nf6 Nf3 d5 Bf4") == A.t("book.london"));
        check(classify("e4 c5") == A.t("book.sicilian"));
    });
    test("Compact games keep scored move choices and SAN-derived details", () => {
        const m = {
            status: "finished",
            moves: [
                { color: "w", san: "exd8=Q+", uci: "e7d8q", why: { best: "e7e8q", loss: 20 } },
                { color: "b", san: "O-O", analysisMs: 21 },
            ],
        };
        const styleTotals = A.compactStyles(m);
        const t = A.moveTotals({ ...m, styleTotals, moves: m.moves.map(({ why, ...move }) => move) });
        check(t.w.promotions === 1 && t.w.takes === 1 && t.w.checks === 1 && t.b.castle === 1);
        check(t.w.changes === 1 && t.w.loss === 20 && t.b.ms === 21);
    });
    test("Queue metadata captures the actual window and the waiting time", () => {
        const players = ["a", "b"].map((id) => ({ id, revision: 1 }));
        const pool = new Map([
            ["a/1", { current: 1400 }],
            ["b/1", { current: 1460 }],
        ]);
        const pair = (t) =>
            A.queuePairs(players, new Set(), A.autoplayHistory([], "rapid"), pool, 0, t, A.matchDefaults, "meta").pair;
        check(!pair(1));
        const meta = A.pairingInfo.get(pair(10001));
        check(meta.range === 100 && meta.waitMs === 10000);
    });
    test("Style matrix, upset and time data respect the selected sides", () => {
        const event = testEvent("round-robin", 2);
        event.roster.forEach((s, i) => (s.personality = A.presets[i ? "defensive" : "aggressive"]));
        const m = {
            ...resultFor(event, A.tournamentFixture(event, 0), "1-0"),
            moves: [],
            pairing: { waitMs: 3000, range: 100 },
        };
        const changes = new Map([[m.id, { w: { before: 1200, delta: 20 }, b: { before: 1400, delta: -20 } }]]);
        const data = A.clubNumbers([m], changes, new Map([[m.id, [["w", m.white]]]]));
        check(data.records.upset.n === 200 && data.totals.waits === 3000);
        check(
            data.styles.size === 1 &&
                data.matrix.get(m.white.personality.preset).get(m.black.personality.preset).wins === 1
        );
        check(A.clubNumbers([{ ...m, pairing: undefined }], changes).totals.waitSamples === 0);
    });
})(Arena);
