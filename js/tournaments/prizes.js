(function (A) {
    "use strict";
    A.prizeComponents = ["participation", "placement", "performance"];
    A.prizePresets = {
        balanced: [30, 40, 30],
        performance: [25, 0, 75],
        equal: [100, 0, 0],
    };
    const placementSplits = ["professional", "major", "custom", "all", "podium", "winner"];
    A.prizeSplits = [...Object.keys(A.prizePresets), ...placementSplits];
    const sharesFor = (split) => (A.own(A.prizePresets, split) ? A.prizePresets[split] : null);
    A.minimumPrizePool = (split, count) => (sharesFor(split) || split === "all" ? count : 1);
    const sum = (values) => values.reduce((total, value) => total + value, 0);

    function divide(total, weights, prior = []) {
        if (!total) return weights.map(() => 0);
        const weight = sum(weights);
        const shares = weights.map((value, index) => {
            const numerator = total * value;
            return { index, amount: Math.floor(numerator / weight), remainder: numerator % weight };
        });
        const extra = total - sum(shares.map((row) => row.amount));
        if (extra) {
            const largest = [...shares].sort(
                (a, b) =>
                    b.remainder - a.remainder || (prior[a.index] ?? 0) - (prior[b.index] ?? 0) || a.index - b.index
            );
            for (const share of largest.slice(0, extra)) share.amount++;
        }
        return shares.map((row) => row.amount);
    }

    A.prizeBudget = (prize, count) => {
        const shares = prize && sharesFor(prize.split);
        if (!shares) return null;
        const budget = divide(prize.pool, shares);
        if (budget[0] < count) {
            const [placement, performance] = divide(prize.pool - count, shares.slice(1));
            budget.splice(0, 3, count, placement, performance);
        }
        return Object.fromEntries(A.prizeComponents.map((key, index) => [key, budget[index]]));
    };

    // Keep the payout rules for tournaments saved before the new prize presets.
    A.prizesByPlace = (prize, count) => {
        if (!prize) return [];
        const { pool, split } = prize;
        if (["professional", "major", "custom"].includes(split)) {
            const paid = Math.min(count, prize.paid || (split === "major" ? 8 : 16));
            const weights =
                split === "custom"
                    ? prize.weights.slice(0, paid)
                    : split === "major"
                      ? [50, 22, 12, 8, 2, 2, 2, 2].slice(0, paid)
                      : Array.from(
                            { length: paid },
                            (_, i) => [40, 20, 12, 8][i] ?? (i < 8 ? 3 : i < 16 ? 1 : i < 32 ? 0.5 : 0.25)
                        );
            return divide(
                pool,
                weights.map((n) => n * 4)
            );
        }
        if (split !== "all") {
            const shares = split === "podium" ? [60, 30, 10].slice(0, count) : [100];
            const awards = shares.map((share) => Math.floor((pool * share) / 100));
            awards[0] += pool - sum(awards);
            return awards;
        }
        const equal = Math.max(1, Math.floor(pool / (2 * count)));
        const weights = Array.from({ length: count }, (_, index) => count - index);
        return divide(pool - equal * count, weights).map((award) => equal + award);
    };

    function performanceRates(progress) {
        const meetings = new Map(),
            players = new Map();
        const scale = 840; // Divisible by every possible series length, including the tiebreak.
        for (const [index, match] of progress.results) {
            const node = progress.fixtures.get(index)?.nodeIndex;
            const key = node === undefined ? "game/" + index : "series/" + node;
            const meeting = meetings.get(key) || {
                first: match.white.playerId,
                second: match.black.playerId,
                points: 0,
                games: 0,
            };
            const outcome = A.outcomeFor(match, match.white.playerId === meeting.first ? "w" : "b");
            meeting.points += outcome === "wins" ? 2 : outcome === "draws" ? 1 : 0;
            meeting.games++;
            meetings.set(key, meeting);
        }
        for (const { first, second, points, games } of meetings.values()) {
            const scoreForFirst = points * (scale / games);
            for (const [id, score] of [
                [first, scoreForFirst],
                [second, 2 * scale - scoreForFirst],
            ]) {
                const player = players.get(id) || { score: 0, meetings: 0 };
                player.score += score;
                player.meetings++;
                players.set(id, player);
            }
        }
        return new Map(
            [...players].map(([id, row]) => [id, Math.round((1000 * row.score) / (2 * scale * row.meetings))])
        );
    }

    A.tournamentAwards = (prize, placements, progress) => {
        if (!prize) return placements.map(() => ({ earnings: 0 }));
        const count = placements.length;
        const budget = A.prizeBudget(prize, count);
        if (!budget) {
            const byPlace = A.prizesByPlace(prize, count);
            const byGroup = new Map();
            return placements.map(({ place, lastPlace }, index) => {
                if (!byGroup.has(place)) byGroup.set(place, sum(byPlace.slice(place - 1, lastPlace)));
                const amount = byGroup.get(place),
                    size = lastPlace - place + 1;
                return { earnings: Math.floor(amount / size) + Number(index - place + 1 < amount % size) };
            });
        }
        const attendance = placements.map(() => 1);
        const rates = sharesFor(prize.split)[2] ? performanceRates(progress) : null;
        const scores = placements.map((row) => rates?.get(row.side.playerId) ?? null);
        const performanceWeights = scores.map((score) => score ?? 0);
        if (!sum(performanceWeights)) {
            budget.participation += budget.performance;
            budget.performance = 0;
        }
        const participation = divide(budget.participation, attendance);
        const placement = divide(
            budget.placement,
            placements.map((row) => 2 * count + 2 - row.place - row.lastPlace),
            participation
        );
        const subtotal = participation.map((amount, index) => amount + placement[index]);
        const performance = budget.performance
            ? divide(budget.performance, performanceWeights, subtotal)
            : attendance.map(() => 0);
        return placements.map((_, index) => ({
            earnings: subtotal[index] + performance[index],
            score: scores[index],
            breakdown: {
                participation: participation[index],
                placement: placement[index],
                performance: performance[index],
            },
        }));
    };
})(Arena);
