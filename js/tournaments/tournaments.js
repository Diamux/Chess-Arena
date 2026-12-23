(function (A) {
    "use strict";
    const followers = new Map();
    A.followed = (id) => followers.get(id) || "";
    A.follow = (id, player) => {
        if (player) followers.set(id, player);
        else followers.delete(id);
    };
    A.seriesNode = (record) => {
        const event = record.event && A.tournamentById(record.event.tournamentId);
        if (!event || record.imported) return;
        return A.tournamentProgress(event).bracket?.nodes.find((node) =>
            node.fixtures.some((f) => f.index === record.event.fixture)
        );
    };
    A.seriesScores = (node) => {
        const left = node.slots[0].side.playerId;
        let points = 0;
        return node.games.map((game, i) => {
            const winner = game.result === "1-0" ? game.white : game.result === "0-1" ? game.black : null;
            points += winner ? Number(winner.playerId === left) : 0.5;
            return { game, winner, points: [points, i + 1 - points] };
        });
    };
    A.playerPath = (progress, id) => {
        const nodes =
            progress.bracket?.nodes.filter((n) => !n.skipped && n.slots.some((s) => s.side?.playerId === id)) || [];
        const pending = nodes.find((n) => !n.done);
        const waiting = progress.waiting?.find((f) => A.playerColor(f, id));
        const active = !progress.complete && (progress.bracket ? !!pending : true);
        return { nodes, pending, waiting, active };
    };
    A.tournamentById = (id) => A.store.data.tournaments.find((event) => event.id === id);
    const schedules = new WeakMap();
    const recordsByTournament = new WeakMap();
    const progressCache = new WeakMap();
    const fixedFormat = (event) => event.format === "cycle" || event.format === "round-robin";
    A.roundRobin = (players) => {
        const ring = [...players];
        if (ring.length % 2) ring.unshift(null);
        const fixed = ring.shift(),
            cycle = [];
        for (let r = 0; r < ring.length; r++) {
            if (fixed) {
                const [white, black] = r % 2 ? [ring[r], fixed] : [fixed, ring[r]];
                cycle.push({ round: r + 1, white, black });
            }
            for (let offset = 1; offset <= Math.floor(ring.length / 2); offset++) {
                const white = ring[(r + offset) % ring.length];
                const black = ring[(r - offset + ring.length) % ring.length];
                cycle.push({ round: r + 1, white, black });
            }
        }
        return cycle;
    };
    function schedule(event) {
        if (!schedules.has(event)) schedules.set(event, A.roundRobin(event.roster));
        return schedules.get(event);
    }
    A.totalFixtures = (event) =>
        event.format === "cycle"
            ? Infinity
            : fixedFormat(event)
              ? schedule(event).length * event.legs
              : event.format === "swiss"
                ? Math.floor(event.roster.length / 2) * event.rounds
                : null;
    A.tournamentFixture = (event, index) => {
        if (!fixedFormat(event) || !Number.isSafeInteger(index) || index < 0 || index >= A.totalFixtures(event))
            return null;
        const fixtures = schedule(event);
        const leg = Math.floor(index / fixtures.length);
        const { white, black, round } = fixtures[index % fixtures.length];
        return {
            index,
            leg: leg + 1,
            round: round + leg * fixtures.at(-1).round,
            white: leg % 2 ? black : white,
            black: leg % 2 ? white : black,
        };
    };
    A.matchesFixture = (match, event, fixture = A.tournamentFixture(event, match.event?.fixture)) => {
        return Boolean(
            fixture &&
            match.event.tournamentId === event.id &&
            match.event.fixture === fixture.index &&
            match.arenaId === event.arenaId &&
            match.rated === event.rated &&
            match.initialFen === A.startFen &&
            A.same(match.control, event.control) &&
            A.same(match.white, fixture.white) &&
            A.same(match.black, fixture.black)
        );
    };
    // OPFS may replace the last partial block. Refresh those references as well.
    A.extendTournamentIndex = (before, after) => {
        const groups = recordsByTournament.get(before.matches);
        if (!groups) return;
        recordsByTournament.delete(before.matches);
        const changed = new Set();
        for (let i = after.matches.length - 1; i >= 0 && before.matches[i] !== after.matches[i]; i--) {
            const match = after.matches[i];
            if (!match.event || match.imported) continue;
            const { tournamentId, fixture } = match.event;
            changed.add(tournamentId);
            if (!groups.has(tournamentId)) groups.set(tournamentId, new Map());
            const list = groups.get(tournamentId);
            const rows = list.get(fixture) || [];
            const index = rows.findIndex((row) => row.id === match.id);
            if (index < 0) rows.push(match);
            else rows[index] = match;
            list.set(fixture, rows);
        }
        recordsByTournament.set(after.matches, groups);
        const cached = progressCache.get(before.matches),
            next = new WeakMap();
        before.tournaments.forEach((event, i) => {
            if (cached?.has(event) && !changed.has(event.id)) next.set(after.tournaments[i], cached.get(event));
        });
        progressCache.set(after.matches, next);
    };
    function byFixture(matches, eventId, cache) {
        let groups = cache && recordsByTournament.get(matches);
        if (!groups) {
            groups = new Map();
            for (const match of matches) {
                if (!match.event || match.imported) continue;
                const { tournamentId, fixture } = match.event;
                if (!groups.has(tournamentId)) groups.set(tournamentId, new Map());
                const list = groups.get(tournamentId);
                if (!list.has(fixture)) list.set(fixture, []);
                list.get(fixture).push(match);
            }
            if (cache) recordsByTournament.set(matches, groups);
        }
        return groups.get(eventId) || new Map();
    }
    function collect(event, grouped) {
        const results = new Map(),
            attempts = new Map(),
            accepted = new Set(),
            fixtures = new Map();
        const take = (fixture) => {
            const index = fixture.index;
            fixtures.set(index, fixture);
            const related = grouped.get(index);
            if (!related) return null;
            const valid = related.filter((match) => A.matchesFixture(match, event, fixture)).sort(A.byFinish);
            for (const match of valid) accepted.add(match.id);
            if (valid.length) attempts.set(index, valid.at(-1));
            const result = valid.find((match) => match.status === "finished");
            if (result) results.set(index, result);
            return result || null;
        };
        return { results, attempts, accepted, fixtures, take };
    }
    function fixedProgress(event, grouped, { results, take }) {
        for (const index of grouped.keys()) {
            const fixture = A.tournamentFixture(event, index);
            if (fixture) take(fixture);
        }
        let next = 0;
        while (results.has(next)) next++;
        const nextFixture = A.tournamentFixture(event, next);
        const waiting = [];
        if (nextFixture) {
            for (let index = next; ; index++) {
                const fixture = A.tournamentFixture(event, index);
                if (!fixture || fixture.round !== nextFixture.round) break;
                if (!results.has(index)) waiting.push(fixture);
            }
        }
        return { waiting, complete: !nextFixture, total: A.totalFixtures(event) };
    }
    function resolve(event, grouped) {
        const reader = collect(event, grouped);
        let format;
        if (fixedFormat(event)) format = fixedProgress(event, grouped, reader);
        else {
            const swiss = A.hasSwissRounds(event.format) ? A.resolveSwiss(event, reader.take) : null;
            const playoffs = event.format === "swiss-playoff";
            const bracket =
                A.hasBracket(event.format) && (!swiss || swiss.complete)
                    ? A.resolveBracket(
                          playoffs ? swiss.standings.slice(0, 4).map((row) => row.side) : event.roster,
                          event.format !== "single-elimination",
                          swiss?.nextIndex || 0,
                          reader.take,
                          event.series,
                          event.thirdPlace,
                          event.seeding === "near"
                      )
                    : null;
            const complete = bracket ? bracket.complete : Boolean(!playoffs && swiss?.complete);
            format = {
                swiss,
                bracket,
                complete,
                waiting: bracket?.waiting || swiss?.waiting || [],
                champion: bracket?.champion || (complete && !bracket ? swiss?.standings[0].side : null),
                total: complete ? reader.results.size : A.totalFixtures(event),
            };
        }
        if (fixedFormat(event) && format.complete) format.champion = A.tournamentTable(event, reader.results)[0].side;
        const { take, ...data } = reader;
        return { ...data, ...format, nextFixture: format.waiting[0] || null };
    }
    A.tournamentProgress = (event, matches = A.store.data.matches) => {
        const cache = matches === A.store?.data.matches;
        if (!cache) return resolve(event, byFixture(matches, event.id, false));
        if (!progressCache.has(matches)) progressCache.set(matches, new WeakMap());
        const events = progressCache.get(matches);
        if (!events.has(event)) events.set(event, resolve(event, byFixture(matches, event.id, true)));
        return events.get(event);
    };
    A.tournamentTable = (event, results) => {
        const table = new Map(
            event.roster.map((side) => [side.playerId, { side, games: 0, wins: 0, draws: 0, losses: 0, points: 0 }])
        );
        for (const match of results.values()) {
            for (const [color, side] of [
                ["w", match.white],
                ["b", match.black],
            ]) {
                const entry = table.get(side.playerId);
                const outcome = A.outcomeFor(match, color);
                entry.games++;
                entry[outcome]++;
                entry.points += outcome === "wins" ? 1 : outcome === "draws" ? 0.5 : 0;
            }
        }
        return [...table.values()].sort((a, b) => b.points - a.points || b.wins - a.wins);
    };
    const awardsCache = new WeakMap();
    A.tournamentPlacements = (event, progress = A.tournamentProgress(event)) => {
        if (!progress.complete) return [];
        if (awardsCache.has(progress)) return awardsCache.get(progress);
        const { bracket, swiss } = progress;
        const groups = [],
            ranked = new Set();
        const seeds = new Map(event.roster.map((side, index) => [side.playerId, index]));
        function rank(sides) {
            const unique = sides.filter((side) => side && !ranked.has(side.playerId));
            if (!unique.length) return;
            unique.sort((a, b) => seeds.get(a.playerId) - seeds.get(b.playerId));
            for (const side of unique) ranked.add(side.playerId);
            groups.push(unique);
        }
        if (bracket) {
            rank([bracket.champion]);
            rank([bracket.runnerUp]);
            rank([bracket.bronze?.winner]);
            rank([bracket.bronze?.loser]);
            const eliminations = bracket.nodes.filter(
                (node) => node.loser && node.group === (event.format === "single-elimination" ? "winners" : "losers")
            );
            const stages = [...new Set(eliminations.map((node) => node.stage))].sort((a, b) => b - a);
            for (const stage of stages)
                rank(eliminations.filter((node) => node.stage === stage).map((node) => node.loser));
        }
        if (swiss || !bracket) {
            for (const { side } of swiss?.standings || A.tournamentTable(event, progress.results)) rank([side]);
        }
        const rows = [];
        for (const group of groups) {
            const place = rows.length + 1;
            for (const side of group) rows.push({ side, place, lastPlace: place + group.length - 1 });
        }
        const awards = A.tournamentAwards(event.prize, rows, progress);
        rows.forEach((row, index) => Object.assign(row, awards[index]));
        awardsCache.set(progress, rows);
        return rows;
    };
    A.playerTournamentResults = (playerId) =>
        A.store.data.tournaments
            .filter((event) => event.roster.some((side) => side.playerId === playerId))
            .map((event) => {
                const progress = A.tournamentProgress(event);
                const placement = A.tournamentPlacements(event, progress).find((row) => row.side.playerId === playerId);
                const tally = { wins: 0, draws: 0, losses: 0 };
                for (const match of progress.results.values()) {
                    const color = A.playerColor(match, playerId);
                    if (color) tally[A.outcomeFor(match, color)]++;
                }
                return {
                    event,
                    ...tally,
                    complete: progress.complete,
                    place: placement?.place,
                    lastPlace: placement?.lastPlace,
                    earnings: placement?.earnings || 0,
                };
            })
            .sort((a, b) => b.event.createdAt.localeCompare(a.event.createdAt) || a.event.id.localeCompare(b.event.id));
    A.verifyTournamentPlan = (plan) => {
        const event = A.tournamentById(plan.event.tournamentId);
        if (!event || event.phase !== "running") A.fail("tournament.queueError");
        const fixture = A.tournamentProgress(event).waiting.find((row) => row.index === plan.event.fixture);
        if (!fixture || !A.matchesFixture(plan, event, fixture)) A.fail("tournament.queueError");
        for (const side of [plan.white, plan.black]) {
            if (!A.same(A.effectiveEngine(side.engine), side.engine)) A.fail("error.updateEngine");
        }
    };
    A.shuffleRoster = (rows) => {
        for (let i = rows.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [rows[i], rows[j]] = [rows[j], rows[i]];
        }
        return rows;
    };
    A.screenRoster = (players, rules, pools, arena) => {
        const pool = pools[rules?.arena || arena];
        const rows = players
            .filter((p) => !p.archived)
            .map((player) => ({
                player,
                rating: pool?.get(player.id + "/" + player.revision),
            }))
            .sort(
                (a, b) =>
                    (b.rating?.current ?? -Infinity) - (a.rating?.current ?? -Infinity) ||
                    a.player.name.localeCompare(b.player.name) ||
                    a.player.id.localeCompare(b.player.id)
            );
        return rows.map(({ player, rating: r }, i) => {
            const games = r?.ratedGames || 0,
                e = player.engine;
            const rank = r ? i + 1 : 0;
            let reason = "";
            if (rules) {
                if (!r && (rules.min || rules.max || rules.top || rules.wins)) reason = "unrated";
                else if ((rules.min && r.current < rules.min) || (rules.max && r.current > rules.max)) reason = "elo";
                else if (games < Math.max(rules.games, rules.established ? 10 : 0)) reason = "games";
                else if (rules.top && rank > rules.top) reason = "top";
                else if (rules.wins && (!games || 100 * r.wins < games * rules.wins)) reason = "wins";
                else if (
                    rules.skill &&
                    (e.strengthMode === "rookie" ||
                        e.strengthMode === "elo" ||
                        (e.strengthMode === "skill" && e.skillLevel < rules.skill))
                )
                    reason = "skill";
            }
            return {
                player,
                reason,
                snapshot: { playerId: player.id, rank, games, elo: r ? Math.round(r.current) : null },
            };
        });
    };
    A.createTournament = async ({
        entry,
        seeding = "classic",
        name,
        arenaId,
        control,
        ids,
        format,
        legs,
        rounds,
        series,
        prize,
        parallel,
        rated,
    }) => {
        const players = ids.map(A.playerById);
        if (players.some((player) => !player || player.archived)) A.fail("tournament.playersError");
        if (players.some((player) => !A.same(A.effectiveEngine(player.engine), player.engine)))
            A.fail("error.updateEngine");
        entry = A.checkedEntry(entry);
        const selected = new Set(ids);
        const qualified = A.screenRoster(A.players(), entry, A.store.ratings.pools, arenaId)
            .filter((row) => !row.reason && selected.has(row.player.id))
            .map((row) => row.snapshot);
        if (qualified.length !== ids.length) A.fail("club.ineligible");
        const roster = players.map((player) => A.snapshot(player));
        if (A.hasBracket(format) || A.hasSwissRounds(format)) {
            const pool = A.store.ratings.pools[seeding === "qualified" && entry ? entry.arena : arenaId];
            const score = (side) => pool?.get(A.ratingKey(side))?.current ?? 1500;
            roster.sort(
                (a, b) => score(b) - score(a) || a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId)
            );
        }
        if (seeding === "qualified" && entry) {
            const places = new Map(qualified.map((row, i) => [row.playerId, i]));
            roster.sort((a, b) => places.get(a.playerId) - places.get(b.playerId));
        }
        if (seeding === "random") A.shuffleRoster(roster);
        const event = A.checkedTournament({
            entry,
            qualified,
            seeding,
            startRatings: roster.map((side) => {
                const rating = A.store.ratings.pools[arenaId]?.get(A.ratingKey(side));
                return rating ? Math.round(rating.current) : null;
            }),
            id: A.id(),
            createdAt: new Date().toISOString(),
            name,
            arenaId,
            control,
            format,
            legs,
            rounds,
            series,
            prize,
            parallel,
            rated,
            roster,
            phase: "running",
            pauseReason: null,
            thirdPlace: format === "single-elimination" && ids.length >= 4,
        });
        await A.store.addTournament(event);
        return event;
    };
})(Arena);
