(function (A) {
    "use strict";
    const { test, check, expectError, testEvent, resultFor, runEvent } = A.tests;
    test("Chronology and queue form agree with a full rebuild after append and late results", () => {
        const original = A.store,
            event = testEvent("single-elimination", 2);
        const first = resultFor(event, A.tournamentProgress(event, []).waiting[0], "0-1");
        try {
            const rows = [first];
            A.store = { data: { matches: rows } };
            A.openPlayHistory(event.arenaId);
            for (const [id, result] of [
                ["next", "1-0"],
                ["earlier", "1/2-1/2"],
            ]) {
                const before = A.store.data.matches;
                const after = [...before, { ...first, id, result }];
                A.extendChronology(before, after);
                A.extendAutoplayHistory(before, after);
                A.store.data.matches = after;
                const form = A.openPlayHistory(event.arenaId).form;
                check(form.get(first.white.playerId).games === after.length);
                check(A.same([...form], [...A.autoplayHistory(after, event.arenaId).form]));
                check(A.same(A.chronological(after), [...after].sort(A.byFinish)));
            }
        } finally {
            A.store = original;
        }
    });
    test("Series points keep seat order across color swaps and a drawn tiebreak", () => {
        const event = { ...testEvent("single-elimination", 2), series: { opening: 3, later: 3, final: 3 } };
        const { progress } = runEvent(event, (f) => (f.game < 3 ? "0-1" : "1/2-1/2"));
        const node = progress.bracket.nodes[0];
        const rows = A.seriesScores(node);
        check(rows[0].winner === node.games[0].black && rows[0].points.join() === "0,1");
        check(rows[1].winner.playerId !== rows[0].winner.playerId && rows[1].points.join() === "1,1");
        check(!rows[2].winner && rows[2].points.join() === "1.5,1.5");
        check(rows[3].points.join() === node.points.join() && node.tie && node.winner === event.roster[0]);
    });
    test("Follow a player into the lower bracket, bronze match and Swiss playoffs", () => {
        for (const format of ["single-elimination", "double-elimination", "swiss-playoff"]) {
            const event = { ...testEvent(format, 8), thirdPlace: format === "single-elimination" };
            const { progress, results } = runEvent(event);
            const target = progress.bracket.nodes.find(
                (n) => n.group === (event.thirdPlace ? "bronze" : "losers") && n.games.length
            );
            const id = target.slots[0].side.playerId;
            const prior = A.tournamentProgress(event, results.slice(0, results.indexOf(target.games[0])));
            const path = A.playerPath(prior, id);
            check(
                path.active && path.pending.index === target.index && path.waiting.index === target.fixtures[0].index
            );
            check(!A.playerPath(progress, id).active);
        }
    });
    test("Appending preserves other events and refreshes rewritten archive rows", () => {
        const event = testEvent("single-elimination", 4);
        const original = A.store;
        try {
            const first = resultFor(event, A.tournamentProgress(event, []).waiting[0], "1-0");
            const before = { matches: [first], tournaments: [event] };
            A.store = { data: before };
            const progress = A.tournamentProgress(event);
            const after = { matches: [first, { ...first, id: "manual", event: null }], tournaments: [{ ...event }] };
            A.extendTournamentIndex(before, after);
            A.store.data = after;
            check(A.tournamentProgress(after.tournaments[0]) === progress);
            const current = {
                matches: [
                    { ...first, archive: { block: "new" } },
                    { ...after.matches[1] },
                    resultFor(event, progress.waiting[0], "0-1"),
                ],
                tournaments: [event],
            };
            A.extendTournamentIndex(after, current);
            A.store.data = current;
            const next = A.tournamentProgress(event);
            check(next.results.size === 2 && next.results.get(0) === current.matches[0]);
        } finally {
            A.store = original;
        }
    });
    test("Round-robin schedules every pair, with a bye and reversed colors", () => {
        const roster = ["a", "b", "c", "d", "e"].map((playerId) => ({ playerId }));
        const event = { roster, legs: 2, format: "round-robin" },
            pairs = new Set();
        const initial = A.roundRobin(roster);
        for (const [index, fixture] of initial.entries()) {
            pairs.add([fixture.white.playerId, fixture.black.playerId].sort().join("/"));
            const reverse = A.tournamentFixture(event, index + initial.length);
            check(
                reverse.white === fixture.black &&
                    reverse.black === fixture.white &&
                    reverse.round === fixture.round + 5
            );
        }
        check(initial.length === 10 && pairs.size === 10);
        for (let round = 1; round <= 5; round++) {
            const sides = initial.filter((row) => row.round === round).flatMap((row) => [row.white, row.black]);
            check(sides.length === 4 && new Set(sides).size === 4);
        }
        check(A.totalFixtures(event) === 20 && A.tournamentFixture(event, 20) === null);
        check(A.tournamentFixture({ ...event, format: "cycle" }, 20).white === initial[0].white);
    });
    test("Swiss pairs by score, awards one bye per odd round, and resolves in deterministic order", () => {
        const event = testEvent("swiss", 7, 5);
        const { progress, results } = runEvent(event, (fixture) => (fixture.index % 3 ? "1-0" : "1/2-1/2"));
        check(progress.swiss.rounds.length === 5 && results.length === 15 && progress.champion);
        const played = results.map((row) => [row.white.playerId, row.black.playerId].sort().join("/"));
        check(new Set(played).size === played.length);
        check(new Set(progress.swiss.rounds.map((round) => round.bye.playerId)).size === 5);
        check(progress.swiss.standings.reduce((sum, row) => sum + row.points, 0) === 20);
        check(A.tournamentProgress(event, [...results].reverse()).champion === progress.champion);
        check(A.getRatingIndex(results).changes.size === 15);
    });
    test("Single elimination advances byes and uses the seed only after two drawn games", () => {
        const event = testEvent("single-elimination", 5);
        let tie = null;
        const { progress, results } = runEvent(event, (fixture) => {
            tie ??= fixture.index;
            return fixture.index === tie || fixture.index === tie + 1 ? "1/2-1/2" : "1-0";
        });
        const settled = progress.bracket.nodes.find((node) => node.tie);
        check(progress.champion && results.length === 5 && settled.games.length === 2);
        check(settled.games[0].white.playerId === settled.games[1].black.playerId);
        check(settled.winner === event.roster.find((side) => settled.slots.some((slot) => slot.side === side)));
        check(progress.bracket.nodes.some((node) => node.winner && !node.games.length));
    });
    test("Double elimination requires two losses and resets a final won by the lower bracket", () => {
        for (const count of [2, 4, 5, 8, 13, 16, 32, 128]) {
            const event = testEvent("double-elimination", count);
            const { progress, results } = runEvent(event, (fixture, snapshot) => {
                if (fixture.bracket !== "final" || fixture.round !== 1) return fixture.index % 3 ? "1-0" : "0-1";
                const lower = snapshot.bracket.nodes.find((node) => node.group === "final" && node.stage === 1).slots[1]
                    .side;
                return fixture.white === lower ? "1-0" : "0-1";
            });
            check(progress.bracket.nodes.at(-1).done && results.length === 2 * count - 1);
            check(
                progress.bracket.nodes.at(-1).games[0].white.playerId ===
                    progress.bracket.nodes.at(-2).games.at(-1).black.playerId
            );
            const losses = new Map(event.roster.map((side) => [side.playerId, 0]));
            for (const match of results) {
                const loser = match.result === "1-0" ? match.black : match.white;
                losses.set(loser.playerId, losses.get(loser.playerId) + 1);
            }
            for (const [id, count] of losses) check(count === (id === progress.champion.playerId ? 1 : 2));
        }
    });
    test("Swiss playoffs use the top four and reject an unearned round result", () => {
        const event = testEvent("swiss-playoff", 6, 3);
        const { progress, results } = runEvent(event);
        const top = new Set(progress.swiss.standings.slice(0, 4).map((row) => row.side.playerId));
        const last = results.at(-1);
        check(progress.swiss.rounds.length === 3 && progress.bracket.nodes.some((node) => node.group === "losers"));
        check(results.slice(9).every((match) => top.has(match.white.playerId) && top.has(match.black.playerId)));
        check(!A.tournamentProgress(event, [last]).accepted.has(last.id));
        const changed = { ...last, white: event.roster.find((side) => !top.has(side.playerId)) };
        check(!A.tournamentProgress(event, [...results.slice(0, -1), changed]).accepted.has(changed.id));
    });
    test("Bracket series use BO1, BO3 and BO5 and stop on an uncatchable lead", () => {
        const event = { ...testEvent("single-elimination", 8), series: A.defaults.series };
        const { progress, results } = runEvent(event, (fixture, snapshot) => {
            const node = snapshot.bracket.nodes.find((row) => row.fixtures.includes(fixture));
            const winner = node.slots[0].side;
            return fixture.white === winner ? "1-0" : "0-1";
        });
        const length = (stage) =>
            progress.bracket.nodes
                .filter((node) => node.stage === stage)
                .every(
                    (node) =>
                        node.length === [1, 3, 5][stage - 1] && node.games.length === stage && node.points[0] === stage
                );
        check(length(1) && length(2) && length(3) && results.length === 11);
        const final = progress.bracket.nodes.at(-1);
        check(final.games[0].white.playerId === final.games[1].black.playerId);
        check(new Set(results.map((match) => match.event.fixture)).size === results.length);
        const extra = resultFor(event, { ...final.fixtures.at(-1), index: final.fixtures.at(-1).index + 1 }, "1-0");
        check(!A.tournamentProgress(event, [...results, extra]).accepted.has(extra.id));
    });
    test("A tied series schedules a color-swapped tiebreak and keeps every draw", () => {
        const event = { ...testEvent("single-elimination", 2), series: { ...A.defaults.series, final: 3 } };
        const { progress, results } = runEvent(event, (fixture) => (fixture.game <= 2 ? "1-0" : "1/2-1/2"));
        const final = progress.bracket.nodes[0];
        check(final.tie && final.points[0] === 2 && final.points[1] === 2);
        check(final.fixtures[3].tiebreak && final.games[2].white.playerId === final.games[3].black.playerId);
        check(final.winner === event.roster[0] && results.length === 4 && results[3].result === "1/2-1/2");
    });
    test("Podium prizes follow final placement, split shared places, and conserve the pool", () => {
        const event = { ...testEvent("single-elimination", 4), prize: { pool: 1001, split: "podium" } };
        const running = A.tournamentProgress(event, []);
        check(A.tournamentPlacements(event, running).length === 0);
        const { progress } = runEvent(event);
        const rows = A.tournamentPlacements(event, progress);
        check(rows[0].side === progress.champion && rows[1].side === progress.bracket.runnerUp);
        check(rows.map((row) => row.place).join(",") === "1,2,3,3");
        check(rows[2].lastPlace === 4 && rows[3].lastPlace === 4);
        check(rows.map((row) => row.earnings).join(",") === "601,300,50,50");
        const swiss = { ...testEvent("swiss", 2, 1), prize: { pool: 1000, split: "podium" } };
        check(
            A.tournamentPlacements(swiss, runEvent(swiss).progress)
                .map((row) => row.earnings)
                .join(",") === "700,300"
        );
        const cycle = { ...testEvent("round-robin", 3), prize: { pool: 600, split: "winner" } };
        const roundRobin = runEvent(cycle).progress;
        check(roundRobin.champion && A.tournamentPlacements(cycle, roundRobin)[0].earnings === 600);
    });
    test("A bronze match settles third and fourth and holds the credits until it finishes", () => {
        const event = {
            ...testEvent("single-elimination", 4),
            series: { opening: 1, later: 1, final: 1 },
            thirdPlace: true,
            prize: { pool: 401, split: "all" },
        };
        const { progress, results } = runEvent(event);
        const bronze = progress.bracket.bronze;
        const old = A.tournamentProgress({ ...event, thirdPlace: false }, results);
        check(bronze.games.length === 1 && old.complete && old.results.size === 3);
        const beforeBronze = A.tournamentProgress(
            event,
            results.filter((match) => !bronze.games.includes(match))
        );
        check(
            beforeBronze.champion && !beforeBronze.complete && A.tournamentPlacements(event, beforeBronze).length === 0
        );
        const rows = A.tournamentPlacements(event, progress);
        check(rows.map((row) => row.place).join(",") === "1,2,3,4");
        check(rows[2].side === bronze.winner && rows[3].side === bronze.loser);
        check(rows.every((row) => row.earnings > 0) && rows.reduce((sum, row) => sum + row.earnings, 0) === 401);
    });
    test("All-player pools pay each entrant and preserve every credit for 2 to 32 entrants", () => {
        for (let count = 2; count <= 32; count++) {
            for (const pool of [count, count + 1, 1001, A.maxPrizePool]) {
                const shares = A.prizesByPlace({ pool, split: "all" }, count);
                check(
                    shares.length === count && shares.every((share, i) => share >= 1 && (!i || share <= shares[i - 1]))
                );
                check(shares.reduce((sum, amount) => sum + amount, 0) === pool);
            }
        }
        const event = { ...testEvent("single-elimination", 8), prize: { pool: 1000, split: "all" } };
        const rows = A.tournamentPlacements(event, runEvent(event).progress);
        check(
            rows.at(-1).earnings > 0 &&
                rows[3].earnings === rows[2].earnings &&
                rows.filter((row) => row.place === 5).every((row) => row.earnings === rows[4].earnings)
        );
    });
    test("New prize presets preserve the pool and guarantee entry credits for every bot", () => {
        for (const split of Object.keys(A.prizePresets)) {
            for (const count of [2, 5, 16, 32]) {
                for (const pool of [count, count + 1, 1003, A.maxPrizePool]) {
                    const budget = A.prizeBudget({ pool, split }, count);
                    check(budget.participation >= count);
                    check(Object.values(budget).reduce((sum, part) => sum + part, 0) === pool);
                }
            }
        }
        const event = { ...testEvent("round-robin", 4), prize: { pool: 1003, split: "equal" } };
        const rows = A.tournamentPlacements(event, runEvent(event).progress);
        check(rows.map((row) => row.earnings).join(",") === "251,251,251,250");
        check(rows.every((row) => row.earnings === row.breakdown.participation));
    });
    test("A BO5 and a BO1 count equally toward performance even if the BO5 uses more games", () => {
        const event = {
            ...testEvent("single-elimination", 4),
            thirdPlace: true,
            series: { opening: 1, later: 1, final: 5 },
            prize: { pool: 1000, split: "performance" },
        };
        const { progress } = runEvent(event, (fixture, snapshot) => {
            const node = snapshot.bracket.nodes.find((row) => row.fixtures.includes(fixture));
            return fixture.white === node.slots[0].side ? "1-0" : "0-1";
        });
        check(progress.bracket.nodes.find((node) => node.championship).games.length === 3);
        const rows = A.tournamentPlacements(event, progress);
        check(rows.map((row) => row.score).join(",") === "1000,500,500,0");
        check(rows.every((row) => row.breakdown.participation >= 62 && !row.breakdown.placement));
        check(rows.reduce((sum, row) => sum + row.breakdown.performance, 0) === 750);
        check(rows[1].breakdown.performance - rows[2].breakdown.performance <= 1);
        check(rows[3].earnings === rows[3].breakdown.participation && rows[3].earnings > 0);
    });
    test("Swiss byes and interrupted attempts do not change performance percentages or credit totals", () => {
        const event = { ...testEvent("swiss", 5, 2), prize: { pool: 1001, split: "balanced" } };
        const { results } = runEvent(event, () => "1/2-1/2");
        const attempt = {
            ...results[0],
            id: "interrupted",
            status: "interrupted",
            result: "*",
            termination: "emergencyStop",
        };
        const progress = A.tournamentProgress(event, [attempt, ...results]);
        const rows = A.tournamentPlacements(event, progress);
        check(progress.swiss.rounds.some((round) => round.bye) && rows.every((row) => row.score === 500));
        const budget = A.prizeBudget(event.prize, rows.length);
        for (const key of A.prizeComponents) {
            check(rows.reduce((sum, row) => sum + row.breakdown[key], 0) === budget[key]);
        }
        check(rows.reduce((sum, row) => sum + row.earnings, 0) === 1001);
    });
    test("A multi-game grand final resets only after the lower bracket wins the series", () => {
        const event = {
            ...testEvent("double-elimination", 4),
            series: { opening: 1, later: 1, final: 3 },
            prize: { pool: 1000, split: "podium" },
        };
        const { progress } = runEvent(event, (fixture, snapshot) => {
            if (fixture.bracket !== "final") return "1-0";
            const lower = snapshot.bracket.nodes.at(-2).slots[1].side;
            return (fixture.white === lower) === (fixture.round === 1) ? "1-0" : "0-1";
        });
        const [final, reset] = progress.bracket.nodes.slice(-2);
        check(final.games.length === 2 && reset.games.length === 2 && final.winner === reset.loser);
        check(final.games.at(-1).white === reset.games[0].black && reset.winner === progress.champion);
        check(
            A.tournamentPlacements(event, progress)
                .map((row) => row.earnings)
                .join(",") === "600,300,100,0"
        );
    });
    test("A tournament retry counts one result and advances only after the round", () => {
        const event = {
            id: "test",
            roster: ["a", "b", "c", "d"].map((playerId) => ({ playerId, name: playerId, revision: 1 })),
            format: "round-robin",
            legs: 1,
            rated: true,
            arenaId: "rapid",
            control: A.arenas.rapid.controls[0],
        };
        const match = (id, index) => {
            const { white, black } = A.tournamentFixture(event, index);
            return {
                id,
                event: { tournamentId: event.id, fixture: index },
                white,
                black,
                rated: true,
                startedAt: "2026-01-01T00:00:00.000Z",
                status: "finished",
                result: "1-0",
                termination: "checkmate",
                arenaId: event.arenaId,
                control: event.control,
                initialFen: A.startFen,
            };
        };
        const first = match("a", 0),
            duplicate = match("b", 0),
            next = match("c", 1);
        const progress = A.tournamentProgress(event, [first, duplicate, { ...next, status: "interrupted" }]);
        check(progress.results.size === 1 && progress.attempts.size === 2);
        check(progress.waiting.length === 1 && progress.waiting[0].index === 1);
        const ratings = A.getRatingIndex([first, duplicate, next, { ...first, id: "d", event: undefined }]);
        check(ratings.changes.size === 3 && !ratings.changes.has(duplicate.id));
        check(A.tournamentProgress(event, [first, next]).nextFixture.index === 2);
        check(A.tournamentTable(event, progress.results)[0].points === 1);
    });
    test("Professional and custom awards conserve the pool and share ties", () => {
        const payouts = A.prizesByPlace({ pool: 100000, split: "professional" }, 16);
        check(payouts.slice(0, 4).join() === "40000,20000,12000,8000");
        for (const split of ["professional", "major"])
            for (const count of [2, 3, 8, 16, 128, 1024]) {
                const awards = A.prizesByPlace({ pool: 100003, split, paid: 64 }, count);
                check(awards.reduce((a, b) => a + b, 0) === 100003);
            }
        const prize = A.checkedPayout({ pool: 100, split: "custom", weights: [60, 30, 10] }, 4);
        const paid = A.tournamentAwards(
            prize,
            [1, 2, 3, 3].map((place) => ({ place, lastPlace: place === 3 ? 4 : place })),
            {}
        );
        check(paid.map((p) => p.earnings).join() === "60,30,5,5");
        expectError(() => A.checkedPayout({ ...prize, weights: [90] }, 4), "club.badSplit");
    });
    test("1024 entrants finish synthetic Swiss and knockout schedules", () => {
        for (const format of ["swiss", "single-elimination", "double-elimination", "swiss-playoff"]) {
            const event = testEvent(format, 1024, 10);
            const { progress, results } = runEvent(event);
            check(progress.complete && A.tournamentPlacements(event, progress).length === 1024);
            if (format === "swiss") check(results.length === 5120);
            if (format === "single-elimination") check(results.length === 1023);
        }
    });
    test("Nearby seeds meet while classic seeding remains available", () => {
        const event = testEvent("single-elimination", 8);
        check(A.tournamentProgress(event, []).waiting[0].black.playerId === "bot7");
        check(A.tournamentProgress({ ...event, seeding: "near" }, []).waiting[0].black.playerId === "bot1");
    });
    test("Nine tournament sheets count official games, preserve awards and omit unfinished payouts", () => {
        for (const format of ["round-robin", "swiss", "single-elimination", "double-elimination", "swiss-playoff"]) {
            const event = { ...testEvent(format, 8), name: "Test", prize: { pool: 1000, split: "winner" } };
            event.roster.forEach((s) => (s.personality = A.presets.balanced));
            const { progress, results } = runEvent(event);
            results.forEach((m) => (m.moves = []));
            const before = A.eventReport(event, A.tournamentProgress(event, []), new Map());
            check(!before.honors.length && !before.awards.length);
            const report = A.eventReport(event, progress, new Map());
            const sheets = A.eventSheets(event, report, new Map());
            check(sheets.length === 9 && sheets[3][1].length === results.length + 1);
            check(report.awards.reduce((s, r) => s + r.earnings, 0) === 1000);
            check(report.honors.some(([k]) => k === "lab.mvp"));
            check(
                sheets.every(([title, rows]) => title.length <= 31 && rows.every((r) => r.length === rows[0].length))
            );
        }
    });
})(Arena);
