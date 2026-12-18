(function (A) {
    "use strict";
    function evaluationLoss(best, candidate) {
        if (best.kind === "cp" && candidate.kind === "cp") return Math.max(0, best.value - candidate.value);
        if (best.kind === "mate" && candidate.kind === "mate" && best.value === candidate.value) return 0;
        return Infinity;
    }
    A.strengthLimited = engine => engine?.strengthMode === "rookie" || engine?.strengthMode === "elo" || (engine?.strengthMode === "skill" && engine.skillLevel < 20);
    function scoreCandidate(game, move, row, preset, before, loss, random, positions) {
        const color = game.turn();
        const played = A.playUci(game, A.uciMove(move));
        if (!played) return null;
        const after = A.features(game, color);
        const repeat = positions.get(A.positionKey(game)) || 0;
        let material = after.material;
        let pvMoves = 0, exchanged = false;
        for (const uci of row.pv.slice(1, 7)) {
            const next = A.playUci(game, uci);
            if (!next) break;
            material += A.materialChange(next, color);
            if (next.color !== color && next.captured) exchanged = true;
            pvMoves++;
        }
        for (let i = 0; i <= pvMoves; i++) game.undo();

        const normalized = value => A.clamp(value, -1, 1);
        const danger = (after.attack - before.attack) / 5;
        const safety = (after.defense - before.defense) / 5;
        const activity = (after.activity - before.activity) / 8;
        const capture = played.captured ? 1 : 0;
        const checks = after.inCheck ? 1 : 0;
        const outgoing = Math.max(0, before.material - material);
        const forcing = checks ? Math.max(0, danger) * 0.25 + 0.17 : 0;
        const changes = {
            aggression: normalized(danger * 0.65 + activity * 0.1 + capture * 0.2 + forcing),
            defense: normalized(safety * 0.7 + (after.structure - before.structure) * 0.15),
            sacrificePreference: normalized(outgoing / 320) * A.clamp(danger + activity + forcing, 0, 1),
            tradePreference: capture && exchanged && Math.abs(material - before.material) <= 125 ? 0.8 : 0,
            centerControl: normalized((after.center - before.center) / 3 + (after.structure - before.structure) / 4),
            pieceActivity: normalized(activity),
            kingSafety: normalized(safety),
            drawPreference: repeat ? Math.min(1, repeat / 2) : 0
        };
        // Phase-sensitive bonuses only apply to moves already inside the evaluation guard.
        const endgame = after.phase <= 8;
        const opening = !endgame && game.moveNumber() <= 10;
        if (endgame && preset.preset === "endgame") {
            changes.pieceActivity = normalized(activity + (after.kingCenter - before.kingCenter) / 2);
            changes.kingSafety *= 0.25;
            changes.centerControl = normalized(changes.centerControl + (after.structure - before.structure) / 2);
        }
        if (preset.preset === "king_hunter") changes.aggression = normalized(danger * 1.4 + forcing * 2);
        if (preset.preset === "tactical") changes.aggression = normalized(changes.aggression + checks * 0.3 + capture * 0.15);
        if (preset.preset === "counterattack" && safety > 0) changes.aggression = normalized(changes.aggression + Math.max(0, danger));
        if (opening && preset.preset === "gambit") {
            changes.sacrificePreference = normalized(changes.sacrificePreference * 2 + (outgoing > 0 ? Math.max(0, activity) : 0));
        }
        if (preset.preset === "anti_draw" && repeat && row.score.kind === "cp" && row.score.value > -80) changes.drawPreference = 1;
        const weights = {
            aggression: 70, defense: 58, sacrificePreference: 64, tradePreference: 62,
            centerControl: 50, pieceActivity: 58, kingSafety: 68, drawPreference: 95
        };
        const traits = Object.fromEntries(Object.entries(changes).map(([key, value]) => [
            key, Math.round(value * weights[key] * (preset[key] - 50) / 50)
        ]));
        const risk = Math.round((1 - preset.riskTolerance / 100) *
            (loss * 0.48 + Math.max(0, -safety) * 18 + Math.min(outgoing / 24, 24)));
        const noise = Math.round((2 * random - 1) * preset.randomness * 0.65);
        const bonus = Object.values(traits).reduce((sum, value) => sum + value, 0);
        return {
            uci: A.uciMove(move), score: row.score, loss, bonus, risk, noise, traits,
            final: bonus - risk - loss + noise
        };
    }
    A.selectMove = (game, analysis, preset, seed, ply, positions, engine) => {
        const legal = new Map(game.moves({ verbose: true }).map(move => [A.uciMove(move), move]));
        if (!legal.has(analysis.bestmove)) return null;
        const rows = analysis.rows.filter(row => legal.has(row.pv?.[0]) && row.score && !row.score.bound);
        const limited = A.strengthLimited(engine);
        const exactBestmove = rows.find(row => row.pv[0] === analysis.bestmove);
        const best = limited ? exactBestmove : rows[0];
        const fallback = reason => ({
            uci: analysis.bestmove, best: analysis.bestmove, bestScore: exactBestmove?.score || null,
            selectedScore: exactBestmove?.score || null, loss: exactBestmove ? 0 : null, reason,
            single:rows.length===1, bonus: 0, risk: 0, noise: 0, traits: {}, candidates: []
        });
        // An explicitly uncalibrated beginner occasionally overlooks the engine shortlist.
        if (engine?.strengthMode==="rookie" && legal.size>1 && A.seeded(seed,"miss/"+ply)<0.16) {
            const alternatives=[...legal.keys()].filter(m=>m!==analysis.bestmove);
            const uci=alternatives[Math.floor(A.seeded(seed,"pick/"+ply)*alternatives.length)];
            const score=rows.find(row=>row.pv[0]===uci)?.score || null;
            return {...fallback("rookie"),uci,selectedScore:score,loss:null};
        }
        if (preset.preset === "perfect") return fallback("perfect");
        if (!best || rows.length < 2) return fallback(limited ? "limited" : "fallback");

        const candidates = [], considered = [];
        const before = A.features(game, game.turn());
        for (const row of rows) {
            const uci = row.pv[0], loss = evaluationLoss(best.score, row.score);
            if (limited && best.score.kind === "cp" && row.score.kind === "cp" && row.score.value > best.score.value) {
                candidates.push({ uci, score: row.score, loss: null, reason: "strengthGuard" });
                continue;
            }
            if (loss > (limited ? Math.min(45, preset.maxEvaluationLossCp) : preset.maxEvaluationLossCp)) {
                candidates.push({ uci, score: row.score, loss: Number.isFinite(loss) ? loss : null,
                    reason: Number.isFinite(loss) ? "loss" : "mate" });
                continue;
            }
            const rated = scoreCandidate(game, legal.get(uci), row, preset, before, loss,
                A.seeded(seed, ply + ":" + uci), positions);
            if (rated) considered.push(rated);
        }
        considered.sort((a, b) => b.final - a.final || a.loss - b.loss);
        const selected = considered[0];
        const engineMove = exactBestmove || best;
        if (!selected) return { ...fallback("fallback"), candidates };
        if (considered.length === 1 && selected.uci !== analysis.bestmove && !exactBestmove) {
            return { ...fallback("fallback"), candidates };
        }
        for (const row of considered) candidates.push({
            uci: row.uci, score: row.score, loss: row.loss, final: row.final,
            reason: row === selected ? "chosen" : "lower"
        });
        return {
            single:considered.length===1, uci: selected.uci, best: analysis.bestmove, bestScore: exactBestmove?.score || null,
            selectedScore: selected.score, loss: Number.isFinite(evaluationLoss(engineMove.score, selected.score))
                ? evaluationLoss(engineMove.score, selected.score) : null,
            reason: selected.uci === analysis.bestmove ? (limited ? "limited" : "kept") : "personality",
            bonus: selected.bonus, risk: selected.risk, noise: selected.noise,
            traits: selected.traits, candidates
        };
    };
})(Arena);
