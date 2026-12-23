(function (A) {
    "use strict";
    const ruleFinishes = [
        "checkmate",
        "stalemate",
        "deadPosition",
        "repeat3",
        "repeat5",
        "rule50",
        "rule75",
        "flag",
        "flagDraw",
    ];
    A.isOfficialControl = (arenaId, control) => {
        if (!A.own(A.arenas, arenaId) || !A.arenas[arenaId].ranked) return false;
        return A.arenas[arenaId].controls.some(
            (official) =>
                official.id === control.id &&
                (official.search
                    ? !control.whiteMs &&
                      !control.blackMs &&
                      !control.incrementMs &&
                      A.same(official.search, control.search) &&
                      !control.opening?.length
                    : !control.search &&
                      !control.opening?.length &&
                      ["whiteMs", "blackMs", "incrementMs"].every((k) => control[k] === official[k]))
        );
    };
    A.ratedFinish = (match) =>
        match.rated === true &&
        !match.imported &&
        match.status === "finished" &&
        ["1-0", "0-1", "1/2-1/2"].includes(match.result) &&
        ruleFinishes.includes(match.termination) &&
        match.initialFen === A.startFen &&
        match.white.playerId &&
        match.black.playerId &&
        match.white.playerId !== match.black.playerId &&
        A.isOfficialControl(match.arenaId, match.control);
    A.elo = (own, opp, actual) => own + 32 * (actual - 1 / (1 + 10 ** ((opp - own) / 400)));
    A.ratingKey = (player) => player.playerId + "/" + player.revision;
    A.byFinish = (a, b) =>
        (a.endedAt || a.startedAt).localeCompare(b.endedAt || b.startedAt) || a.id.localeCompare(b.id);
    A.fixtureKey = (record) => (record.event ? record.event.tournamentId + "/" + record.event.fixture : null);
    A.getRatingIndex = (matches, previous) => {
        const pools = previous?.pools || Object.fromEntries(A.ratedArenas.map((id) => [id, new Map()]));
        const changes = previous?.changes || new Map(),
            fixtures = previous?.fixtures || new Set();
        let latest = previous?.latest;
        for (const match of [...matches].sort(A.byFinish)) {
            if (!A.ratedFinish(match) || changes.has(match.id)) continue;
            const fixture = A.fixtureKey(match);
            if (fixture && fixtures.has(fixture)) continue;
            if (fixture) fixtures.add(fixture);
            latest = match;
            const pool = pools[match.arenaId];
            pool.version = (pool.version || 0) + 1;
            const wkey = A.ratingKey(match.white),
                bkey = A.ratingKey(match.black);
            const before = [pool.get(wkey)?.current ?? 1500, pool.get(bkey)?.current ?? 1500];
            const wScore = match.result === "1-0" ? 1 : match.result === "0-1" ? 0 : 0.5;
            const result = {};
            [
                [wkey, match.white, wScore, "w"],
                [bkey, match.black, 1 - wScore, "b"],
            ].forEach(([key, profile, score, color], i) => {
                const rating = pool.get(key) || {
                    peak: -Infinity,
                    ratedGames: 0,
                    wins: 0,
                    draws: 0,
                    losses: 0,
                    history: [],
                };
                const current = A.elo(before[i], before[1 - i], score);
                rating.peak = Math.max(rating.peak, current);
                rating.current = current;
                rating.ratedGames++;
                rating[score === 1 ? "wins" : score === 0 ? "losses" : "draws"]++;
                rating.provisional = rating.ratedGames < 10;
                rating.last = current - before[i];
                rating.profile = profile;
                rating.history.push({ matchId: match.id, at: match.endedAt, rating: current });
                pool.set(key, rating);
                result[color] = { before: before[i], after: current, delta: rating.last };
            });
            changes.set(match.id, result);
        }
        return { pools, changes, fixtures, latest };
    };
    A.outcomeFor = (match, color) =>
        match.result === "1/2-1/2" ? "draws" : match.result === A.win(color) ? "wins" : "losses";
    const chronological = new WeakMap();
    A.chronological = (matches) => {
        if (chronological.get(matches)?.length !== matches.length)
            chronological.set(matches, [...matches].sort(A.byFinish));
        return chronological.get(matches);
    };
    A.extendChronology = (before, after) => {
        const sorted = chronological.get(before),
            last = after.at(-1);
        if (!sorted || (sorted.length && A.byFinish(sorted.at(-1), last) > 0)) return;
        const replaced = new Map();
        for (let i = before.length - 1; i >= 0 && before[i] !== after[i]; i--) replaced.set(before[i], after[i]);
        const rows = replaced.size ? sorted.map((row) => replaced.get(row) || row) : sorted.slice();
        rows.push(last);
        chronological.set(after, rows);
    };
    A.finishedGames = () => A.completed(A.chronological(A.store.data.matches));
    A.completed = (matches) => matches.filter((match) => match.status === "finished");
    A.statsFor = (matches, selectColor = () => "w") => {
        const out = {
            games: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            averagePlies: null,
            averageMs: null,
            averageNodes: null,
            winStreak: 0,
            unbeaten: 0,
        };
        let plies = 0,
            analysisMs = 0,
            timed = 0,
            nodes = 0,
            analyzed = 0,
            streak = 0,
            unbeaten = 0;
        for (const match of A.completed(matches).sort(A.byFinish)) {
            const color = selectColor(match);
            if (!color) continue;
            const result = A.outcomeFor(match, color);
            out.games++;
            out[result]++;
            streak = result === "wins" ? streak + 1 : 0;
            unbeaten = result === "losses" ? 0 : unbeaten + 1;
            out.winStreak = Math.max(out.winStreak, streak);
            out.unbeaten = Math.max(out.unbeaten, unbeaten);
            plies += match.moves.length;
            const totals = A.moveTotals(match);
            for (const row of selectColor === allSides ? [totals.w, totals.b] : [totals[color]]) {
                analysisMs += row.ms;
                timed += row.timed;
                nodes += row.nodes;
                analyzed += row.analyzed;
            }
        }
        if (out.games) out.averagePlies = plies / out.games;
        if (timed) out.averageMs = analysisMs / timed;
        if (analyzed) out.averageNodes = nodes / analyzed;
        return out;
    };
    function allSides() {
        return "w";
    }
    A.statsAll = (matches) => A.statsFor(matches, allSides);
    A.playerColor = (match, id) => (match.white.playerId === id ? "w" : match.black.playerId === id ? "b" : null);
    A.gameInsights = (matches, selectColor = () => "w") => {
        const colors = new Map(),
            sources = new Map(),
            endings = new Map(),
            openings = new Map();
        const recent = [],
            grades = new Map();
        let duration = 0,
            timedGames = 0,
            reviewed = 0,
            reasoned = 0,
            styleChanges = 0,
            styleSamples = 0,
            styleLoss = 0;
        const add = (group, key, outcome) => {
            const row = group.get(key) || { games: 0, wins: 0, draws: 0, losses: 0 };
            row.games++;
            row[outcome]++;
            group.set(key, row);
        };
        for (const match of [...matches].sort(A.byFinish).reverse()) {
            const color = selectColor(match);
            if (match.status !== "finished" || !color) continue;
            const outcome = A.outcomeFor(match, color);
            add(colors, color, outcome);
            add(sources, A.gameSource(match), outcome);
            add(endings, match.termination, outcome);
            if (match.initialFen === A.startFen && match.moves.length >= 4) {
                add(openings, A.opening(match), outcome);
            }
            if (recent.length < 10) recent.push({ match, outcome });
            const elapsed = Date.parse(match.endedAt) - Date.parse(match.startedAt);
            if (match.sample == null && !match.batch && Number.isFinite(elapsed) && elapsed >= 0) {
                duration += elapsed;
                timedGames++;
            }
            const sample = A.moveTotals(match)[color];
            reasoned += sample.samples;
            styleChanges += sample.changes;
            styleLoss += sample.loss;
            styleSamples += sample.lossesCp;
            for (const grade of match.archive?.grades[color] || []) {
                grades.set(grade, (grades.get(grade) || 0) + 1);
                reviewed++;
            }
            for (const [index, row] of (match.review?.rows || []).entries()) {
                if (!row?.grade || match.moves[index]?.color !== color) continue;
                grades.set(row.grade, (grades.get(row.grade) || 0) + 1);
                reviewed++;
            }
        }
        return {
            colors,
            sources,
            endings,
            openings,
            recent: recent.reverse(),
            grades,
            reviewed,
            reasoned,
            styleChanges,
            averageSeconds: timedGames ? duration / timedGames / 1000 : null,
            averageStyleLoss: styleSamples ? styleLoss / styleSamples : null,
        };
    };
    A.styleResults = (matches) => {
        const results = new Map();
        for (const match of A.completed(matches)) {
            for (const [color, side] of [
                ["w", "white"],
                ["b", "black"],
            ]) {
                const style = A.identity(match[side].personality).base;
                const line = results.get(style) || { games: 0, wins: 0, draws: 0, losses: 0 };
                line.games++;
                line[A.outcomeFor(match, color)]++;
                results.set(style, line);
            }
        }
        return [...results.entries()].sort((a, b) => b[1].games - a[1].games || a[0].localeCompare(b[0]));
    };
})(Arena);
