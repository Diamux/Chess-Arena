(function (A) {
    "use strict";
    function evaluationLoss(best, candidate) {
        if (best.kind === "cp" && candidate.kind === "cp") return Math.max(0, best.value - candidate.value);
        if (best.kind === "mate" && candidate.kind === "mate" && best.value === candidate.value) return 0;
        return Infinity;
    }
    A.strengthLimited = (engine) =>
        engine?.strengthMode === "rookie" ||
        engine?.strengthMode === "elo" ||
        (engine?.strengthMode === "skill" && engine.skillLevel < 20);
    const unit = (x) => A.clamp(x, -1, 1);
    A.plans = [
        "attack",
        "center",
        "flank",
        "trade",
        "defend",
        "counter",
        "convert",
        "ending",
        "promote",
        "develop",
        "press",
        "hold",
        "combine",
        "offer",
    ];
    function choosePlan(before, p, ctx, score) {
        const { base, focus } = p,
            danger = before.inCheck || before.defense < -6 || before.loose > 2;
        const end = before.phase <= 8,
            winning = score > 180;
        let plan =
            {
                aggressive: "attack",
                defensive: "defend",
                positional: "center",
                tactical: "combine",
                gambit: "offer",
                counterattack: "counter",
                materialist: "convert",
            }[base] || "develop";
        if (focus.includes("flank")) plan = "flank";
        if (focus.includes("simplifier") && score >= 0) plan = "trade";
        if (focus.includes("endgame") && score > 35) plan = "ending";
        if (base === "gambit" && before.material < 0) plan = "press";
        if (end) plan = before.passed ? "promote" : "ending";
        if (winning && before.material >= 200) plan = "convert";
        if (score < -220 && p.fight <= 50) plan = "hold";
        if (danger) plan = base === "counterattack" ? "counter" : "defend";
        if (ctx) {
            const state = [danger, end, winning, score < -220, before.material < 0].join();
            if (ctx.state === state && ctx.remaining > 0) plan = ctx.plan;
            else {
                ctx.state = state;
                ctx.remaining = end ? 7 : plan === "combine" ? 2 : base === "positional" ? 6 : 4;
            }
            ctx.plan = plan;
            ctx.remaining--;
        }
        return plan;
    }
    function scoreCandidate(game, move, row, preset, before, loss, random, positions, ctx, plan, key) {
        const color = game.turn(),
            uci = A.uciMove(move);
        const played = A.playUci(game, uci);
        if (!played) return null;
        const after = A.features(game, color),
            repeat = positions.get(A.positionKey(game)) || 0;
        let material = after.material,
            worst = material,
            reply = after,
            future = after,
            count = 0,
            exchange = false;
        for (const code of row.pv.slice(1, 7)) {
            const next = A.playUci(game, code);
            if (!next) break;
            material += A.materialChange(next, color);
            worst = Math.min(worst, material);
            if (!count && next.captured && next.to === played.to) exchange = true;
            count++;
            if (count === 1) future = reply = A.features(game, color);
            if (count === 4) future = A.features(game, color);
        }
        for (let i = 0; i <= count; i++) game.undo();
        const delta = (k) => 0.55 * after[k] + 0.3 * reply[k] + 0.15 * future[k] - before[k];
        const danger = unit((delta("attack") + 0.4 * delta("threat")) / 5);
        const safety = unit((delta("defense") + delta("shield") * 0.8 - delta("exposure")) / 5);
        const activity = unit((delta("activity") + delta("lines") + delta("support") * 0.25) / 8);
        const center = unit(delta("center") / 3 + delta("space") / 12);
        const structure = unit(delta("structure") / 3);
        const defense = unit((before.loose - reply.loose) / 2 + structure * 0.4 + delta("support") / 8);
        const check = +after.inCheck,
            capture = +!!played.captured;
        // With two full moves of search, reward a concrete continuation over generic pressure.
        const combination = preset.base === "tactical" && row.depth >= 4 && count >= 3;
        const tactics = combination
            ? unit(
                  0.5 * check +
                      0.4 * capture +
                      (after.targets - before.targets) / 2 +
                      (reply.targets - before.targets) / 4 +
                      unit((material - before.material) / 180) * 0.45
              )
            : unit(check * 0.55 + capture * 0.25 + delta("targets") / 3);
        const outgoing = Math.max(0, before.material - material);
        const compensation = unit(Math.max(0, danger + activity + center * 0.25 + check * 0.15));
        const offer = unit(Math.max(outgoing, (before.material - worst) * 0.4) / 150) * compensation;
        const trade =
            capture && exchange && Math.abs(material - before.material) <= 125
                ? 0.8
                : Math.min(0.65, Math.max(0, before.phase - future.phase) / 10);
        const gain = unit((material - before.material) / 300),
            passed = unit(delta("passed") / 2);
        const end = after.phase <= 8,
            king = unit(delta("kingCenter") / 2);
        const flank = +(/[abgh]/.test(played.to) && played.piece === "p");
        const counter = unit(Math.min(Math.max(0, safety + defense), Math.max(0, danger + tactics)));
        const plans = {
            attack: danger,
            center,
            flank,
            trade,
            defend: safety + defense,
            counter,
            convert: gain + trade,
            ending: end ? king + passed : trade,
            promote: passed,
            develop: activity,
            press: danger + activity,
            hold: safety + Number(repeat >= 2),
            combine: tactics,
            offer,
        };
        const focus = {
            king_hunter: danger,
            center_strategist: center,
            endgame: plans.ending,
            simplifier: trade,
            initiative: combination ? tactics : unit(activity + danger),
            pawns: structure,
            prophylaxis: defense,
            open: -delta("blocked") + delta("lines"),
            closed: delta("blocked") + structure,
            exchange: played.piece === "r" && outgoing >= 120 ? offer : 0,
            flank,
            activity,
            fortress: structure + safety,
            queen: played.piece === "q" ? activity + danger : 0,
            passed,
        };
        const { base, intensity } = preset;
        const style = {
            aggressive: danger + 0.3 * activity,
            defensive: defense + safety,
            positional: center + structure,
            tactical: tactics,
            gambit: offer * 2 + activity * 0.3,
            counterattack: counter,
            materialist: gain,
            balanced: 0,
        };
        const weight = intensity / 75;
        const trait = (v, k, n) => Math.round(((v * n * Math.max(0, preset[k] - 50)) / 50) * weight);
        const traits = {
            aggression: trait(danger, "aggression", combination ? 10 : 37),
            defense: trait(defense, "defense", 33),
            sacrificePreference: trait(offer, "sacrificePreference", 42),
            tradePreference: Math.round(trade * (preset.tradePreference - preset.complexity) * 0.48 * weight),
            centerControl: trait(center, "centerControl", 38),
            pieceActivity: trait(activity, "pieceActivity", combination ? 15 : 35),
            kingSafety: trait(safety, "kingSafety", end ? 8 : 40),
            drawPreference: repeat ? Math.round((50 - preset.fight) * Math.min(2, repeat) * weight) : 0,
        };
        const philosophy = Math.round(24 * unit(style[base] || 0) * weight);
        const specialty = Math.round(25 * unit(preset.focus.reduce((a, k) => a + focus[k], 0)) * weight);
        const strategy = Math.round((base === "balanced" ? 2 : 14) * unit(plans[plan]) * weight);
        const learned = ctx
            ? A.recall(
                  ctx,
                  key,
                  uci,
                  game.moveNumber(),
                  { trade, danger, safety, offer, activity, center, passed, tactics },
                  base
              )
            : 0;
        const risk = Math.round(
            (1 - preset.riskTolerance / 100) * (loss * 0.35 + Math.max(0, -safety) * 16 + Math.min(outgoing / 20, 22))
        );
        const noise = Math.round((2 * random - 1) * preset.randomness * 0.38);
        const bonus = Object.values(traits).reduce((a, b) => a + b, 0) + philosophy + specialty + strategy + learned;
        return {
            uci,
            score: row.score,
            loss,
            bonus,
            risk,
            noise,
            traits,
            plan,
            philosophy,
            specialty,
            strategy,
            learned,
            final: bonus - risk - loss * (1.22 + (ctx?.progress || 0) * 0.45) + noise,
            observation: [
                after.attack - before.attack,
                after.defense - before.defense,
                after.center - before.center,
                check + capture,
                offer,
                counter,
                gain,
                trade,
            ],
        };
    }
    A.selectMove = (game, analysis, preset, seed, ply, positions, engine, ctx) => {
        if (ctx) ctx.seed = seed;
        preset = { ...preset, ...A.identity(preset) };
        const legal = new Map(game.moves({ verbose: true }).map((move) => [A.uciMove(move), move]));
        if (!legal.has(analysis.bestmove)) return null;
        const rows = analysis.rows.filter((row) => legal.has(row.pv?.[0]) && row.score && !row.score.bound);
        const limited = A.strengthLimited(engine);
        const exactBestmove = rows.find((row) => row.pv[0] === analysis.bestmove);
        const best = limited ? exactBestmove : rows[0];
        const fallback = (reason) => ({
            uci: analysis.bestmove,
            best: analysis.bestmove,
            bestScore: exactBestmove?.score || null,
            selectedScore: exactBestmove?.score || null,
            loss: exactBestmove ? 0 : null,
            reason,
            single: rows.length === 1,
            bonus: 0,
            risk: 0,
            noise: 0,
            traits: {},
            candidates: [],
        });
        if (preset.preset === "perfect" || preset.base === "perfect") return fallback("perfect");
        // An explicitly uncalibrated beginner occasionally overlooks the engine shortlist.
        if (engine?.strengthMode === "rookie" && legal.size > 1 && A.seeded(seed, "miss/" + ply) < 0.16) {
            const alternatives = [...legal.keys()].filter((m) => m !== analysis.bestmove);
            const uci = alternatives[Math.floor(A.seeded(seed, "pick/" + ply) * alternatives.length)];
            const score = rows.find((row) => row.pv[0] === uci)?.score || null;
            return { ...fallback("rookie"), uci, selectedScore: score, loss: null };
        }

        if (!best || rows.length < 2) return fallback(limited ? "limited" : "fallback");

        const candidates = [],
            considered = [];
        const before = A.features(game, game.turn());
        const plan = choosePlan(before, preset, ctx, best.score.value);
        const key = ctx ? A.memoryKey(game, positions) : "";
        const win = best.score.value > 150;
        // Very short PVs give little evidence that a sacrifice is compensated.
        const cap = Math.min(
            preset.maxEvaluationLossCp,
            best.depth <= 3 ? 18 : Infinity,
            limited
                ? 45
                : Math.round(
                      (before.phase <= 8 ? 30 : 42) +
                          preset.riskTolerance * 0.28 -
                          (win ? 12 : 0) -
                          (ctx?.progress || 0) * 10
                  )
        );
        for (const row of rows) {
            const uci = row.pv[0],
                loss = evaluationLoss(best.score, row.score);
            if (
                limited &&
                best.score.kind === "cp" &&
                row.score.kind === "cp" &&
                row.score.value > best.score.value + (ctx?.adaptive ? Math.round(10 + ctx.progress * 12) : 0)
            ) {
                candidates.push({ uci, score: row.score, loss: null, reason: "strengthGuard" });
                continue;
            }
            const expectation = (r) => r.wdl[0] + r.wdl[1] / 2;
            if (ctx?.adaptive && best.wdl && row.wdl && expectation(best) - expectation(row) > 65) {
                candidates.push({ uci, score: row.score, loss: null, reason: "strengthGuard" });
                continue;
            }
            if (loss > cap) {
                candidates.push({
                    uci,
                    score: row.score,
                    loss: Number.isFinite(loss) ? loss : null,
                    reason: Number.isFinite(loss) ? "loss" : "mate",
                });
                continue;
            }
            const rated = scoreCandidate(
                game,
                legal.get(uci),
                row,
                preset,
                before,
                loss,
                A.seeded(seed, ply + ":" + uci),
                positions,
                ctx,
                plan,
                key
            );
            if (rated) considered.push(rated);
        }
        considered.sort((a, b) => b.final - a.final || a.loss - b.loss);
        const selected = considered[0];
        const engineMove = exactBestmove || best;
        if (!selected) return { ...fallback("fallback"), candidates };
        if (considered.length === 1 && selected.uci !== analysis.bestmove && !exactBestmove) {
            return { ...fallback("fallback"), candidates };
        }
        for (const row of considered)
            candidates.push({
                uci: row.uci,
                score: row.score,
                loss: row.loss,
                final: Math.round(row.final),
                reason: row === selected ? "chosen" : "lower",
            });
        return {
            single: considered.length === 1,
            uci: selected.uci,
            best: analysis.bestmove,
            bestScore: exactBestmove?.score || null,
            selectedScore: selected.score,
            loss: Number.isFinite(evaluationLoss(engineMove.score, selected.score))
                ? evaluationLoss(engineMove.score, selected.score)
                : null,
            reason: selected.uci === analysis.bestmove ? (limited ? "limited" : "kept") : "personality",
            bonus: selected.bonus,
            risk: selected.risk,
            noise: selected.noise,
            traits: selected.traits,
            candidates,
            decision: {
                plan,
                philosophy: selected.philosophy,
                specialty: selected.specialty,
                strategy: selected.strategy,
                learned: selected.learned,
                legal: legal.size,
                rows: rows.length,
                choices: considered.length,
                observed: selected.observation.map((v) => Math.round(v * 100)),
            },
        };
    };
})(Arena);
