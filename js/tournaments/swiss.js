(function (A) {
    "use strict";
    function colors(a, b) {
        const cost = (player, color) => {
            const balance = player.balance + (color === "w" ? 1 : -1);
            const repeat = player.colors.at(-1) === color;
            return (
                Math.abs(balance) * 2 +
                Number(repeat) +
                6 * Number(repeat && player.colors.at(-2) === color) +
                10 * Number(Math.abs(balance) > 2)
            );
        };
        const ab = cost(a, "w") + cost(b, "b"),
            ba = cost(a, "b") + cost(b, "w");
        return ab <= ba ? { white: a, black: b, cost: ab } : { white: b, black: a, cost: ba };
    }
    function pairRound(rows, allowRepeat) {
        let visits = 0;
        function search(remaining) {
            if (!remaining.length) return [];
            if (++visits > 3000) return null;
            const [lead, ...others] = remaining;
            const choices = others
                .map((opponent, i) => ({
                    i,
                    opponent,
                    colors: colors(lead, opponent),
                    previous: lead.meetings.get(opponent.side.playerId) || 0,
                }))
                .filter((row) => allowRepeat || !row.previous);
            choices.sort(
                (a, b) =>
                    a.previous - b.previous ||
                    Math.abs(lead.points - a.opponent.points) - Math.abs(lead.points - b.opponent.points) ||
                    a.colors.cost - b.colors.cost ||
                    a.i - b.i
            );
            for (const { i, colors: assignment } of choices) {
                const tail = search([...others.slice(0, i), ...others.slice(i + 1)]);
                if (tail) return [assignment, ...tail];
                if (visits > 3000) break;
            }
            return null;
        }
        return search(rows);
    }
    function pairing(rows) {
        // Bound memory for large fields. Keep the legacy search for previously saved draws.
        if (rows.length > 32) {
            const rest = rows.slice(),
                pairs = [];
            let bye = null;
            if (rest.length % 2) {
                const least = Math.min(...rest.map((row) => row.byes));
                bye = rest.splice(
                    rest.findLastIndex((row) => row.byes === least),
                    1
                )[0];
            }
            while (rest.length) {
                const lead = rest.shift();
                let pick = 0,
                    best = Infinity;
                for (let i = 0; i < rest.length; i++) {
                    const row = rest[i],
                        repeats = lead.meetings.get(row.side.playerId) || 0;
                    const score = repeats * 100000 + Math.abs(lead.points - row.points) * 1000 + colors(lead, row).cost;
                    if (score < best) {
                        best = score;
                        pick = i;
                    }
                    if (!best || (!repeats && Math.abs(lead.points - row.points) * 1000 > best)) break;
                }
                pairs.push(colors(lead, rest.splice(pick, 1)[0]));
            }
            return { bye, pairs };
        }
        if (rows.length % 2 === 0) return { bye: null, pairs: pairRound(rows, false) || pairRound(rows, true) };
        const ordered = [...rows].reverse().sort((a, b) => a.byes - b.byes);
        for (const bye of ordered.filter((row) => row.byes === ordered[0].byes)) {
            const pairs = pairRound(
                rows.filter((row) => row !== bye),
                false
            );
            if (pairs) return { bye, pairs };
        }
        const bye = ordered[0];
        return {
            bye,
            pairs: pairRound(
                rows.filter((row) => row !== bye),
                true
            ),
        };
    }
    function standings(byId) {
        const rows = [...byId.values()].map((row) => ({
            ...row,
            buchholz: [...row.meetings].reduce((sum, [id, times]) => sum + byId.get(id).points * times, 0),
        }));
        return rows.sort(
            (a, b) => b.points - a.points || b.buchholz - a.buchholz || b.wins - a.wins || a.seed - b.seed
        );
    }
    function scoreMatch(byId, match) {
        for (const [color, side, opponent] of [
            ["w", match.white, match.black],
            ["b", match.black, match.white],
        ]) {
            const row = byId.get(side.playerId),
                outcome = A.outcomeFor(match, color);
            row.games++;
            row[outcome]++;
            row.points += outcome === "wins" ? 1 : outcome === "draws" ? 0.5 : 0;
            row.colors.push(color);
            row.balance += color === "w" ? 1 : -1;
            const other = opponent.playerId;
            row.meetings.set(other, (row.meetings.get(other) || 0) + 1);
        }
    }
    A.resolveSwiss = (event, take) => {
        const byId = new Map(
            event.roster.map((side, seed) => [
                side.playerId,
                {
                    side,
                    seed,
                    games: 0,
                    wins: 0,
                    draws: 0,
                    losses: 0,
                    byes: 0,
                    points: 0,
                    balance: 0,
                    colors: [],
                    meetings: new Map(),
                },
            ])
        );
        const rounds = [],
            waiting = [];
        let index = 0;
        for (let round = 1; round <= event.rounds; round++) {
            const { bye, pairs } = pairing(standings(byId));
            const fixtures = pairs.map(({ white, black }) => ({
                index: index++,
                round,
                white: white.side,
                black: black.side,
            }));
            rounds.push({ round, fixtures, bye: bye?.side || null });
            if (bye) {
                const row = byId.get(bye.side.playerId);
                row.points++;
                row.byes++;
            }
            for (const fixture of fixtures) {
                const match = take(fixture);
                if (match) scoreMatch(byId, match);
                else waiting.push(fixture);
            }
            if (waiting.length) break;
        }
        return { rounds, waiting, standings: standings(byId), complete: !waiting.length, nextIndex: index };
    };
})(Arena);
