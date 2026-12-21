(function (A) {
    "use strict";
    const tests = [];
    const test = (name, run) => tests.push({ name, run });
    const check = (condition, details = "Assertion failed") => {
        if (!condition) throw new Error(details);
    };
    function expectError(work, key) {
        try {
            work();
        } catch (error) {
            check(error.message === key, error.message);
            return;
        }
        throw new Error("Expected " + key);
    }
    const moves = (game, list) =>
        list.split(" ").map((uci) => {
            const move = A.playUci(game, uci);
            check(move, uci);
            return move;
        });
    const position = (game) => new Map([[A.positionKey(game), 1]]);
    function testEvent(format, players, rounds = 3) {
        return {
            id: "league",
            format,
            legs: 1,
            rounds,
            rated: true,
            arenaId: "rapid",
            control: A.arenas.rapid.controls[0],
            roster: Array.from({ length: players }, (_, seed) => ({
                playerId: "bot" + seed,
                name: "Bot " + seed,
                revision: 1,
            })),
        };
    }
    function resultFor(event, fixture, result) {
        return {
            id: "game-" + fixture.index,
            event: { tournamentId: event.id, fixture: fixture.index },
            rated: event.rated,
            status: "finished",
            result,
            termination: result === "1/2-1/2" ? "repeat3" : "checkmate",
            arenaId: event.arenaId,
            control: event.control,
            initialFen: A.startFen,
            white: fixture.white,
            black: fixture.black,
            startedAt: "2026-01-01T00:00:00.000Z",
            endedAt: "2026-01-01T00:01:00.000Z",
        };
    }
    function runEvent(event, outcome = () => "1-0") {
        const results = [];
        for (let wave = 0; wave < 60; wave++) {
            const progress = A.tournamentProgress(event, results);
            if (progress.complete) return { progress, results };
            check(progress.waiting.length, "No playable fixture");
            const ids = progress.waiting.flatMap((row) => [row.white.playerId, row.black.playerId]);
            check(ids.length === new Set(ids).size, "A player was assigned two simultaneous games");
            for (const fixture of progress.waiting) results.push(resultFor(event, fixture, outcome(fixture, progress)));
        }
        throw new Error("Tournament did not finish");
    }
    A.tests = { test, check, expectError, position, moves, testEvent, resultFor, runEvent, tests };
})(Arena);
