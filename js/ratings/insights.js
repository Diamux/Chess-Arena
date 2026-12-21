(function (A) {
    "use strict";
    const lines = [
        ["ruy", "e4 e5 Nf3 Nc6 Bb5"],
        ["italian", "e4 e5 Nf3 Nc6 Bc4"],
        ["scotch", "e4 e5 Nf3 Nc6 d4"],
        ["kings", "e4 e5 f4"],
        ["queens", "d4 d5 c4"],
        ["london", "d4 d5 Bf4"],
        ["london", "d4 Nf6 Bf4"],
        ["london", "d4 d5 Nf3 Nf6 Bf4"],
        ["london", "d4 Nf6 Nf3 d5 Bf4"],
        ["sicilian", "e4 c5"],
        ["french", "e4 e6"],
        ["caro", "e4 c6"],
        ["scandi", "e4 d5"],
        ["english", "c4"],
        ["reti", "Nf3 d5 c4"],
    ];
    A.opening = (match) => {
        if (match.initialFen !== A.startFen) return A.t("arena.custom");
        const sans = match.opening || match.moves.slice(0, 5).map((m) => m.san);
        const moves = sans.join(" ");
        const line = lines.find(([, prefix]) => moves === prefix || moves.startsWith(prefix + " "));
        return line
            ? A.t("book." + line[0])
            : sans
                  .slice(0, 4)
                  .map((m, i) => (i % 2 ? "" : 1 + i / 2 + ". ") + m)
                  .join(" ") || "—";
    };
    A.ratio = (n, d) => (d ? Math.round((n * 100) / d) / 100 : null);
    const cache = new WeakMap();
    A.moveTotals = (match) => {
        if (match.sample != null) return A.lines[match.sample].totals;
        if (match.archive) return match.archive.totals;
        if (cache.has(match)) return cache.get(match);
        const zero = () => ({
            tracked: 0,
            recaptures: 0,
            offers: 0,
            single: 0,
            choices: 0,
            checks: 0,
            takes: 0,
            castle: 0,
            promotions: 0,
            samples: 0,
            changes: 0,
            loss: 0,
            lossesCp: 0,
            ms: 0,
            timed: 0,
            nodes: 0,
            analyzed: 0,
        });
        const totals = { w: zero(), b: zero() };
        for (const [i, move] of match.moves.entries()) {
            const row = totals[move.color];
            if (!row) continue;
            const san = move.san || "";
            row.tracked++;
            const prior = match.moves[i - 1],
                reply = match.moves[i + 1];
            if (
                move.uci &&
                prior?.uci?.slice(2, 4) === move.uci.slice(2, 4) &&
                prior.san?.includes("x") &&
                san.includes("x")
            )
                row.recaptures++;
            // Proxy only: a non-capturing move to a square immediately captured without recapture.
            if (
                move.uci &&
                !san.includes("x") &&
                reply?.san?.includes("x") &&
                reply.uci?.slice(2, 4) === move.uci.slice(2, 4) &&
                match.moves[i + 2]?.uci?.slice(2, 4) !== move.uci.slice(2, 4)
            )
                row.offers++;
            if (move.why?.single != null) {
                row.choices++;
                row.single += Number(move.why.single);
            }
            row.checks += +/[+#]/.test(san);
            row.takes += +san.includes("x");
            row.promotions += +san.includes("=");
            row.castle += +san.startsWith("O-O");
            if (Number.isFinite(move.analysisMs)) {
                row.ms += move.analysisMs;
                row.timed++;
            }
            if (Number.isFinite(move.info?.nodes)) {
                row.nodes += move.info.nodes;
                row.analyzed++;
            }
            if (!move.why?.best) continue;
            row.samples++;
            if (move.uci !== move.why.best) {
                row.changes++;
                if (Number.isFinite(move.why.loss)) {
                    row.loss += move.why.loss;
                    row.lossesCp++;
                }
            }
        }
        if (match.styleTotals) for (const color of ["w", "b"]) Object.assign(totals[color], match.styleTotals[color]);
        if (match.status === "finished") cache.set(match, totals);
        return totals;
    };
    A.compactStyles = (match) => {
        const { w, b } = A.moveTotals(match);
        const keep = ({ samples, changes, loss, lossesCp }) => ({ samples, changes, loss, lossesCp });
        return w.samples + b.samples ? { w: keep(w), b: keep(b) } : undefined;
    };
    const tally = (map, key, outcome) => {
        const row = map.get(key) || { key, games: 0, wins: 0, losses: 0, draws: 0, plies: 0 };
        row.games++;
        row[outcome]++;
        map.set(key, row);
        return row;
    };
    A.orderedRows = (map) => [...map.values()].sort((a, b) => b.games - a.games);
    A.pointsPct = (row) => A.ratio(100 * (row.wins + row.draws / 2), row.games);
    A.bothSides = (m) => [
        ["w", m.white],
        ["b", m.black],
    ];
    const gapForWinner = (m, c) =>
        !c || m.result === "1/2-1/2" ? null : (c.b.before - c.w.before) * (m.result === "1-0" ? 1 : -1);
    A.clubNumbers = (matches, changes, selected) => {
        const openings = new Map(),
            styles = new Map(),
            matrix = new Map(),
            arenas = new Map(),
            tempos = new Map();
        const players = new Set(),
            pairs = new Map(),
            days = new Map(),
            gaps = [],
            events = new Map();
        const records = {},
            streaks = new Map(),
            gains = new Map(),
            opponentSets = new Map();
        const totals = {
            plies: 0,
            seconds: 0,
            ms: 0,
            timed: 0,
            mates: 0,
            flags: 0,
            favorites: 0,
            upsets: 0,
            decisive: 0,
            repeats: 0,
            waits: 0,
            waitSamples: 0,
            ranges: 0,
            rangeSamples: 0,
        };
        function best(key, n, match, side) {
            if (n > 0 && (!records[key] || records[key].n < n)) records[key] = { n, match, side };
        }
        let shortest;
        for (const m of matches) {
            const white = A.outcomeFor(m, "w"),
                change = changes.get(m.id),
                length = m.moves.length;
            for (const [map, key] of [
                [openings, A.opening(m)],
                [arenas, m.arenaId],
                [tempos, A.controlLabel(m.control)],
            ]) {
                tally(map, key, white).plies += length;
            }
            if (m.event) tally(events, m.event.tournamentId, white);
            const date = new Date(m.endedAt).toDateString();
            days.set(date, (days.get(date) || 0) + 1);
            const moves = A.moveTotals(m);
            totals.plies += length;
            if (m.sample == null && !m.batch)
                totals.seconds += Math.max(0, Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 1000;
            totals.flags += +["flag", "flagDraw"].includes(m.termination);
            if (m.termination === "checkmate") {
                totals.mates++;
                if (!shortest || length < shortest.moves.length) shortest = m;
            }
            best("long", length, m);
            best("promotions", moves.w.promotions + moves.b.promotions, m);
            if (m.pairing) {
                totals.waits += m.pairing.waitMs;
                totals.waitSamples++;
                if (m.pairing.range != null) {
                    totals.ranges += m.pairing.range;
                    totals.rangeSamples++;
                }
            }
            if (change) {
                gaps.push(Math.abs(change.w.before - change.b.before));
                const gap = gapForWinner(m, change);
                if (gap) {
                    totals.decisive++;
                    if (gap > 0) {
                        totals.upsets++;
                        best("upset", gap, m);
                    } else totals.favorites++;
                }
            }
            const pair = [m.white.playerId, m.black.playerId].sort().join("/");
            if (m.white.playerId && m.black.playerId) {
                if (pairs.has(pair)) totals.repeats++;
                pairs.set(pair, true);
            }
            for (const [color, side] of selected?.get(m.id) || A.bothSides(m)) {
                const enemy = color === "w" ? m.black : m.white,
                    outcome = A.outcomeFor(m, color);
                const style = A.identity(side.personality).base,
                    row = tally(styles, style, outcome);
                if (!matrix.has(style)) matrix.set(style, new Map());
                tally(matrix.get(style), A.identity(enemy.personality).base, outcome);
                row.turns = (row.turns || 0) + Math.floor((length + (color === "w" ? 1 : 0)) / 2);
                for (const [k, v] of Object.entries(moves[color])) row[k] = (row[k] || 0) + v;
                totals.ms += moves[color].ms;
                totals.timed += moves[color].timed;
                const id = side.playerId;
                if (!id) continue;
                players.add(id);
                if (!opponentSets.has(id)) opponentSets.set(id, new Set());
                if (enemy.playerId) opponentSets.get(id).add(enemy.playerId);
                const streak = streaks.get(id) || { wins: 0, played: 0 };
                streak.played++;
                streak.wins = outcome === "wins" ? streak.wins + 1 : 0;
                streak.losses = outcome === "losses" ? (streak.losses || 0) + 1 : 0;
                best("lossStreak", streak.losses, m, side);
                streaks.set(id, streak);
                best("streak", streak.wins, m, side);
                best("played", streak.played, m, side);
                if (change) {
                    const key = m.arenaId + "/" + A.ratingKey(side);
                    gains.set(key, (gains.get(key) || 0) + change[color].delta);
                    best("gain", gains.get(key), m, side);
                }
            }
        }
        if (shortest) records.short = { n: shortest.moves.length, match: shortest };
        gaps.sort((a, b) => a - b);
        const mid = Math.floor(gaps.length / 2);
        totals.median = gaps.length ? (gaps[mid] + gaps[Math.floor((gaps.length - 1) / 2)]) / 2 : null;
        totals.maxGap = gaps.at(-1);
        totals.opponents = A.ratio(
            [...opponentSets.values()].reduce((s, x) => s + x.size, 0),
            opponentSets.size
        );
        return { openings, styles, matrix, arenas, tempos, players, events, days, records, totals };
    };
    A.playerForm = (matches, id, changes) => {
        const rivals = new Map(),
            form = [],
            ratings = new Map();
        let upset;
        for (const m of matches.slice().sort(A.byFinish)) {
            const color = A.playerColor(m, id);
            if (!color) continue;
            const outcome = A.outcomeFor(m, color),
                enemy = color === "w" ? m.black : m.white,
                c = changes.get(m.id);
            form.push(outcome === "draws" ? 0.5 : Number(outcome === "wins"));
            if (enemy.playerId) tally(rivals, enemy.playerId, outcome).name = enemy.name;
            if (!c) continue;
            const gap = gapForWinner(m, c);
            if (outcome === "wins" && gap > (upset?.gap || 0)) upset = { m, gap };
            const before = c[color].before,
                after = c[color].after;
            const r = ratings.get(m.arenaId) || { first: before, min: before, max: before, sum: 0, count: 0 };
            r.min = Math.min(r.min, after);
            r.max = Math.max(r.max, after);
            r.last = after;
            r.sum += c[A.opponent(color)].before;
            r.count++;
            ratings.set(m.arenaId, r);
        }
        const qualified = [...rivals.values()]
            .filter((r) => r.games >= 3)
            .sort((a, b) => A.pointsPct(a) - A.pointsPct(b));
        return { ratings, upset, qualified, form };
    };
})(Arena);
