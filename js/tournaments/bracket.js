(function (A) {
    "use strict";
    function seedOrder(size) {
        let order = [1, 2];
        for (let n = 4; n <= size; n *= 2) order = order.flatMap((seed) => [seed, n + 1 - seed]);
        return order;
    }
    const winnerOf = (node) => ({ node, loser: false });
    const loserOf = (node) => ({ node, loser: true });
    function adjacent(slots) {
        return Array.from({ length: slots.length / 2 }, (_, index) => slots.slice(2 * index, 2 * index + 2));
    }
    function template(sides, double, thirdPlace, near) {
        const nodes = [],
            winners = [];
        const add = (group, stage, slots, number) => {
            const node = { index: nodes.length, group, stage, slots, number };
            nodes.push(node);
            return node;
        };
        const width = 2 ** Math.ceil(Math.log2(sides.length));
        const order = seedOrder(width);
        if (near) {
            let next = 1;
            for (let i = 0; i < width; i++) if (order[i] <= sides.length) order[i] = next++;
        }
        let slots = order.map((seed) => ({ seed, side: sides[seed - 1] || null }));
        while (slots.length > 1) {
            const stage = winners.length + 1;
            const wave = adjacent(slots).map((pair, i) => add("winners", stage, pair, i + 1));
            winners.push(wave);
            slots = wave.map(winnerOf);
        }
        const crown = winners.at(-1)[0];
        const winnerRounds = winners.length;
        if (!double) {
            const bronze = thirdPlace ? add("bronze", 1, winners.at(-2).map(loserOf), 1) : null;
            return { nodes, crown, winnerRounds, bronze };
        }
        let lowerStage = 1;
        let lower = winners[0].map(loserOf);
        for (const wave of winners.slice(1)) {
            lower = adjacent(lower).map((pair, i) => winnerOf(add("losers", lowerStage, pair, i + 1)));
            lowerStage++;
            const incoming = wave.map(loserOf).reverse();
            lower = lower.map((ref, i) => winnerOf(add("losers", lowerStage, [ref, incoming[i]], i + 1)));
            lowerStage++;
        }
        const finalSlots = [winnerOf(crown), lower[0]];
        const final = add("final", 1, finalSlots, 1);
        const reset = add("final", 2, finalSlots, 1);
        return { nodes, crown: final, reset, winnerRounds };
    }
    A.resolveBracket = (sides, double, offset, take, series, thirdPlace, near) => {
        const structure = template(sides, double, thirdPlace, near),
            states = [],
            waiting = [];
        // Fixture IDs reserve the full series and one tiebreak for every node.
        const span = series ? 8 : 2;
        const seeds = new Map(sides.map((side, index) => [side.playerId, index + 1]));
        const resolveSlot = (slot) => {
            if (slot.seed) return { ready: true, side: slot.side, seed: slot.seed };
            const state = states[slot.node.index];
            return {
                ready: state.done,
                side: slot.loser ? state.loser : state.winner,
                from: slot.node,
                drop: slot.loser,
            };
        };
        for (const node of structure.nodes) {
            const slots = node.slots.map(resolveSlot);
            const [left, right] = slots.map((slot) => slot.side);
            const late =
                node === structure.bronze ||
                node.stage > 1 ||
                (node.group === "winners" && node.stage === structure.winnerRounds - 1);
            const stage = node.group === "final" || node === structure.crown ? "final" : late ? "later" : "opening";
            const length = series?.[stage] ?? 1;
            const points = [0, 0];
            const state = {
                ...node,
                slots,
                length,
                points,
                games: [],
                fixtures: [],
                championship: node === structure.crown,
                done: false,
                winner: null,
                loser: null,
                tie: false,
                skipped: false,
            };
            states.push(state);
            if (slots.some((slot) => !slot.ready)) continue;
            if (node === structure.reset) {
                const final = states[structure.crown.index];
                if (!final.done) continue;
                if (final.winner === final.slots[0].side) {
                    state.skipped = true;
                    continue;
                }
            }
            if (!left || !right) {
                state.done = true;
                state.winner = left || right;
                continue;
            }
            const firstWhite =
                node === structure.reset
                    ? states[structure.crown.index].games.at(-1).black.playerId === left.playerId
                    : node.index % 2 === 0;
            for (let game = 0; game <= length; game++) {
                const leftIsWhite = game % 2 === 0 ? firstWhite : !firstWhite;
                const white = leftIsWhite ? left : right,
                    black = leftIsWhite ? right : left;
                const tiebreak = game === length;
                const fixture = {
                    index: offset + node.index * span + game,
                    round: node.stage,
                    bracket: node.group,
                    nodeIndex: node.index,
                    number: node.number,
                    game: game + 1,
                    tiebreak,
                    white,
                    black,
                };
                state.fixtures.push(fixture);
                const match = take(fixture);
                if (!match) {
                    waiting.push(fixture);
                    break;
                }
                state.games.push(match);
                if (match.result === "1/2-1/2") {
                    points[0] += 0.5;
                    points[1] += 0.5;
                } else {
                    const winningSide = match.result === "1-0" ? white : black;
                    points[winningSide === left ? 0 : 1]++;
                }
                const lead = points[0] - points[1];
                if (!tiebreak && Math.abs(lead) <= length - game - 1) continue;
                state.tie = lead === 0;
                state.winner = state.tie
                    ? seeds.get(left.playerId) < seeds.get(right.playerId)
                        ? left
                        : right
                    : lead > 0
                      ? left
                      : right;
                state.loser = state.winner === left ? right : left;
                state.done = true;
                break;
            }
        }
        const final = states[structure.crown.index],
            reset = structure.reset && states[structure.reset.index];
        const result = reset && !reset.skipped ? reset : final;
        const bronze = structure.bronze && states[structure.bronze.index];
        return {
            nodes: states,
            waiting,
            complete: result.done && (!bronze || bronze.done),
            champion: result.winner,
            runnerUp: result.loser,
            bronze,
        };
    };
})(Arena);
