(function (A) {
    "use strict";
    const { test, check, expectError, moves } = A.tests;
    test("Castling, en passant, promotion, and illegal moves", () => {
        const game = new Chess();
        moves(game, "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6");
        check(A.playUci(game, "e1g1").san === "O-O");
        check(game.get("f1").type === "r");
        const ep = new Chess();
        moves(ep, "e2e4 a7a5 e4e5 d7d5");
        check(A.playUci(ep, "e5d6").flags.includes("e"));
        check(!ep.get("d5"));
        const promotion = new Chess("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
        check(A.playUci(promotion, "a7a8n").promotion === "n");
        check(A.playUci(new Chess(), "e2e5") === null);
    });
    test("Result detection and automatic draw claims", () => {
        check(A.endedPosition(new Chess("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1"), 1).result === "1-0");
        check(A.endedPosition(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), 1).termination === "stalemate");
        check(A.endedPosition(new Chess("7k/8/6K1/8/8/8/1N6/8 w - - 0 1"), 1).termination === "deadPosition");
        const game = new Chess(),
            start = A.positionKey(game);
        moves(game, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
        check(A.positionKey(game) === start && game.isThreefoldRepetition());
        check(A.endedPosition(game, 3).termination === "repeat3");
        check(A.endedPosition(game, 5).termination === "repeat5");
        check(A.endedPosition(new Chess("4k3/8/8/8/8/8/R7/4K3 w - - 100 51"), 1).termination === "rule50");
        check(A.endedPosition(new Chess("4k3/8/8/8/8/8/R7/4K3 w - - 150 76"), 1).termination === "rule75");
    });
    test("Monotonic clocks subtract elapsed time and add legal-move increments", () => {
        let now = 0;
        const clock = new A.ChessClock({ whiteMs: 3000, blackMs: 5000, incrementMs: 1000 }, () => now);
        clock.start("w");
        now = 420;
        check(clock.read("w") === 2580 && clock.read("b") === 5000);
        check(!clock.stop(now, true).flagged && clock.read("w") === 3580);
        clock.start("b");
        now += 1000;
        clock.stop();
        now += 500;
        check(clock.read("b") === 4000);
        clock.start("b");
        now += 4000;
        check(clock.stop(now, true).flagged && clock.read("b") === 0);
    });
    test("Increment applies once after completion and never restores a flagged clock", () => {
        const clock = new A.ChessClock({ whiteMs: 2000, blackMs: 3000, incrementMs: 2000 });
        clock.start("w", 0);
        check(clock.snapshot(350).w === 1650 && clock.snapshot(350).b === 3000);
        clock.stop(350);
        clock.start("w", 1000);
        check(!clock.stop(1320, true).flagged && clock.snapshot(1320).w === 3330);
        clock.stop(1350, true);
        clock.start("b", 1400);
        check(clock.stop(4400, true).flagged && clock.snapshot(4400).b === 0 && clock.snapshot(4400).w === 3330);
        check(A.clockLabel(599997, true) !== A.clockLabel(599801, true));
        check(A.clockLabel(59997, true).startsWith("1:00") && A.clockLabel(59900, true).startsWith("0:59"));
    });
    test("Time forfeits with clear mating material and with a bare king", () => {
        const position = new Chess("4k3/8/8/8/8/8/8/R3K3 b - - 0 1");
        check(A.flagResult(position, "b").result === "1-0");
        check(A.flagResult(position, "w").termination === "flagDraw");
    });
    test("UCI timed and untimed search commands", () => {
        const clock = new A.ChessClock({ whiteMs: 3000, blackMs: 5000, incrementMs: 150 });
        const engine = { ...A.defaults.engine, searchMode: "depth", depth: 7 };
        check(
            A.goCommand({}, clock, clock.snapshot(), engine).go ===
                "go wtime 3000 btime 5000 winc 150 binc 150 depth 7 movetime 110"
        );
        const unlimited = new A.ChessClock({});
        check(
            A.goCommand({ search: { mode: "depth", value: 5 } }, unlimited, unlimited.snapshot(), engine).go ===
                "go depth 5"
        );
    });
    test("Rapid opening budget and clock reserve cap high-depth searches", () => {
        const control = A.arenas.rapid.controls[0],
            clock = new A.ChessClock(control);
        const engine = { ...A.defaults.engine, searchMode: "depth", depth: 80 };
        const opening = A.goCommand(control, clock, clock.snapshot(), engine, "b", 15);
        check(opening.go.includes("depth 80 movetime 1200") && opening.softStop === 1300);
        check(A.timedSearchBudget(600000, 600000, 0, 16) === 8500);
        check(A.timedSearchBudget(600000, 28, 0, 16) === 12);
        check(A.timedSearchBudget(600000, 4, 0, 16) === 1);
        const shorter = A.goCommand(control, clock, clock.snapshot(), {
            ...engine,
            searchMode: "movetime",
            moveTimeMs: 180,
        });
        check(shorter.go.endsWith("movetime 180"));
    });
    test("FEN and opening validation", () => {
        check(A.validFen(A.startFen) === A.startFen);
        expectError(() => A.validFen("4k3/8/8/8/8/8/8/4K3 w K - 0 1"), "error.fen");
        expectError(() => A.validFen("8/8/8/8/8/8/4k3/4K3 w - - 0 1"), "error.fen");
        expectError(() => A.loadOpening(A.startFen, "e4 e5 Qd6"), "error.opening");
        check(A.loadOpening(A.startFen, "e4 e7e5 Nf3").join(" ") === "e2e4 e7e5 g1f3");
    });
    test("Elo isolates arenas, player revisions, and repeated IDs", () => {
        const entry = (id, arenaId, result, whiteRev = 1) => ({
            id,
            arenaId,
            result,
            rated: true,
            status: "finished",
            termination: "checkmate",
            initialFen: A.startFen,
            startedAt: "2026-01-01T00:00:00.000Z",
            control: A.arenas[arenaId].controls[0],
            white: { playerId: "a", revision: whiteRev },
            black: { playerId: "b", revision: 1 },
        });
        const rapid = entry("a", "rapid", "1-0"),
            bullet = entry("b", "bullet", "0-1");
        const mixed = A.getRatingIndex([
            rapid,
            bullet,
            rapid,
            entry("c", "blitz", "1-0", 2),
            { ...entry("d", "unlimited", "1-0"), rated: false },
            { ...entry("e", "blitz", "1-0"), status: "interrupted" },
        ]);
        check(mixed.pools.rapid.get("a/1").current === 1516 && mixed.pools.rapid.get("b/1").current === 1484);
        check(mixed.pools.bullet.get("a/1").current === 1484 && mixed.pools.bullet.get("b/1").current === 1516);
        check(mixed.pools.rapid.get("a/1").provisional && mixed.pools.rapid.get("a/1").ratedGames === 1);
        check(mixed.pools.blitz.has("a/2") && !mixed.pools.blitz.has("a/1") && !mixed.pools.unlimited.size);
        check(mixed.changes.size === 3);
    });
    test("Playback reveals one queued ply per second and can switch to live", () => {
        const queued = [{ uci: "e2e4" }, { uci: "e7e5" }, { uci: "g1f3" }];
        const state = { mode: "watch", cursor: 0, speed: 1 };
        let task, delay, automatic;
        const clock = {
            setTimeout(run, ms) {
                task = run;
                delay = ms;
                return 0;
            },
            clearTimeout() {
                task = null;
            },
        };
        const view = new A.MatchPlayback(
            queued,
            state,
            (advancing) => {
                automatic = advancing;
            },
            clock
        );
        view.sync();
        check(view.cursor === 0 && delay === 1000);
        task();
        check(view.cursor === 1 && automatic && queued.length === 3);
        view.setSpeed(2);
        check(delay === 500);
        view.show("live");
        check(!task && view.cursor === 3 && !automatic);
        queued.push({ uci: "b8c6" });
        view.sync();
        check(view.cursor === 4 && automatic);
        view.show("manual", 2);
        check(!task && view.cursor === 2);
    });
    test("Playback keyboard commands step and jump in both directions", () => {
        check(A.playbackKey("ArrowLeft") === -1 && A.playbackKey("ArrowRight") === 1);
        check(A.playbackKey("Home") === -Infinity && A.playbackKey("End") === Infinity);
        check(A.playbackKey("ArrowUp") === -Infinity && A.playbackKey("ArrowDown") === Infinity);
        check(A.playbackKey("Tab") === null && A.playbackKey("constructor") === null);
    });
    test("Player identity ignores name and revision when checking self-play", () => {
        const first = { playerId: "a", name: "Knight", revision: 1 };
        check(A.isSelfPlay(first, { ...first, name: "Rook", revision: 2 }));
        check(!A.isSelfPlay(first, { ...first, playerId: "b" }));
        check(!A.isSelfPlay({ playerId: null }, { playerId: null }));
    });
})(Arena);
