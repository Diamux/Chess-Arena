(function (A) {
    "use strict";
    const opening = {
        balanced: ["e2e4", "d2d4", "e7e5", "d7d5"],
        aggressive: ["e2e4", "f1c4", "c7c5", "g7g6"],
        defensive: ["d2d4", "c1f4", "c7c6", "d7d5"],
        positional: ["d2d4", "c2c4", "e7e6", "g8f6"],
        tactical: ["e2e4", "d2d4", "c7c5", "g8f6"],
        gambit: ["e2e4", "f2f4", "d2d4", "e7e5", "c7c5"],
        counterattack: ["g1f3", "c2c4", "g8f6", "g7g6"],
        materialist: ["e2e4", "g1f3", "d5c4", "e7e5"],
    };
    A.levels = [0, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
    A.skills = ["opening", "tactics", "strategy", "attack", "defense", "ending", "clock"];
    const memoryLimits = { economy: [50, 100, 20, 1], standard: [150, 300, 50, 4], extended: [400, 1000, 150, 8] };
    const empty = () => ({
        games: 0,
        xp: 0,
        book: [],
        errors: [],
        rivals: [],
        queue: [],
        skills: Array(7).fill(0),
        observed: Array(8).fill(0),
        choices: 0,
        aligned: 0,
        avoided: 0,
    });
    A.startCareer = (xp) => ({ ...empty(), xp, start: xp });
    A.checkedCareer = (raw) => {
        const c = empty();
        for (const [k, v] of Object.entries(c)) {
            const x = raw[k];
            if (typeof v === "number") {
                if (!A.integer(x, 0, 1e12)) A.fail("error.data");
            } else if (v.length) {
                if (
                    !Array.isArray(x) ||
                    x.length !== v.length ||
                    x.some((n) => !A.integer(n, k === "skills" ? 0 : -1e12, 1e12))
                )
                    A.fail("error.data");
            } else {
                const [max, size] = { book: [400, 4], errors: [1000, 5], rivals: [150, 4], queue: [8, 3] }[k];
                if (!Array.isArray(x) || x.length > max) A.fail("error.data");
                for (const row of x) {
                    if (!Array.isArray(row) || row.length !== size) A.fail("error.data");
                    if (k === "rivals") {
                        if (!A.validId(row[0])) A.fail("error.data");
                    } else {
                        if (
                            typeof row[0] !== "string" ||
                            row[0].length > 120 ||
                            !/^[a-zA-Z0-9 #/-]+$/.test(row[0]) ||
                            !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(row[1])
                        )
                            A.fail("error.data");
                        if (k === "queue") {
                            const fen = A.validFen(row[0].split("#")[0] + " 1");
                            if (![0, 1].includes(row[2]) || !A.findMove(new Chess(fen), row[1])) A.fail("error.move");
                        }
                        if (
                            k === "errors" &&
                            (!A.integer(row[2], 0, 1e9) || !A.integer(row[3], 1, 1e9) || ![0, 1].includes(row[4]))
                        )
                            A.fail("error.data");
                        if (k === "book" && (!A.integer(row[2], 1, 1e9) || Math.abs(row[3]) > row[2] * 15))
                            A.fail("error.data");
                    }
                    if (k === "rivals" && row[1] < 1) A.fail("error.data");
                    if (row.slice(k === "rivals" ? 1 : 2).some((n) => !A.integer(n, -1e9, 1e9))) A.fail("error.data");
                }
            }
            c[k] = x;
        }
        if (raw.start != null) {
            if (![10000, 50000, 100000].includes(raw.start) || raw.start > c.xp) A.fail("error.data");
            c.start = raw.start;
        }
        if (c.aligned > c.choices) A.fail("error.data");
        return c;
    };
    A.memoryKey = (game, positions) =>
        game.fen().split(" ").slice(0, 5).join(" ") + "#" + (positions.get(A.positionKey(game)) || 1);
    const enabled = (p) =>
        p && p.growth !== "off" && p.personality.preset !== "perfect" && A.identity(p.personality).base !== "perfect";
    A.minds = (white, black, players, settings = {}, fast = false) => {
        function mind(side, enemy) {
            const p = players.find((p) => p.id === side.playerId && p.revision === side.revision);
            const c = enabled(p) ? p.career : null;
            const progress =
                Math.min(1, Math.log1p((c?.xp || 0) / 5000) / Math.log(101)) *
                ({ light: 0.5, extended: 1.5 }[p?.growth] || 1);
            return {
                id: side.playerId || side.name,
                career: c,
                progress,
                adaptive: p?.adaptive && side.engine.strengthMode !== "rookie",
                mode: p?.analysisMode,
                fast,
                rival: c?.rivals.find((r) => r[0] === enemy.playerId),
                settings,
            };
        }
        return { w: mind(white, black), b: mind(black, white) };
    };
    A.searchWidth = (engine, ctx, game, legal) => {
        const ranges = { economy: [4, 3, 3, 3], balanced: [6, 5, 4, 4], quality: [8, 8, 6, 6] };
        const levels = ranges[ctx.mode];
        if (!levels || engine.multiPV === 1) return engine.multiPV;
        const phase = game.isCheck()
            ? 2
            : game.moveNumber() <= 10
              ? 0
              : A.features(game, game.turn()).phase <= 8
                ? 3
                : 1;
        return Math.min(legal, ctx.fast ? 4 : 12, levels[phase]);
    };
    A.recall = (ctx, key, uci, turn, move, base) => {
        const { career: c, rival, settings, id, progress } = ctx;
        let points = 0;
        if (turn <= 8 && settings.bookMemory !== false) {
            if (opening[base]?.includes(uci)) points += 4;
            points += Math.round(5 * A.seeded(id, key + uci));
            const line = c?.book.find((r) => r[0] === key && r[1] === uci);
            if (line && A.seeded(ctx.seed || id, key) > 0.35 - progress * 0.18)
                points += A.clamp(line[3] / (line[2] + 3), -10, 10);
        }
        if (settings.errorMemory !== false && c) {
            const error = c.errors.find((r) => r[0] === key && r[1] === uci);
            if (error) points -= Math.min(50, error[2] / 4 + error[3] * 3);
            else if (move.offer > 0 && c.errors.some((r) => r[4] === 1)) points -= Math.min(4, 4 * move.offer);
        }
        if (settings.adapt !== false && rival?.[1] >= 5) {
            const confidence = Math.min(1, rival[1] / 50);
            points += confidence * A.clamp((8 * (move.safety * rival[2] - move.trade * rival[3])) / rival[1], -6, 6);
        }
        if (c && progress) {
            const practice = (i) => Math.min(1, c.skills[i] / 500) * progress;
            points += practice(1) * move.tactics + (turn <= 8 ? practice(0) * move.activity : 0);
            points +=
                2 *
                (practice(3) * Math.max(0, move.danger) +
                    practice(4) * Math.max(0, move.safety) +
                    practice(2) * Math.max(0, move.center) +
                    practice(5) * Math.max(0, move.passed));
        }
        return Math.round(points);
    };
    function update(rows, key, uci, limit, change) {
        const index = rows.findIndex((r) => r[0] === key && r[1] === uci);
        const old = index < 0 ? null : rows.splice(index, 1)[0];
        rows.unshift([key, uci, ...change(old)]);
        rows.length = Math.min(limit, rows.length);
    }
    function lesson(c, key, uci, loss, offer, limit) {
        if (loss == null) return;
        if (loss >= 65) update(c.errors, key, uci, limit, (r) => [loss, (r?.[3] || 0) + 1, +offer]);
        else if (loss < 25) c.errors = c.errors.filter((r) => r[0] !== key || r[1] !== uci);
    }
    A.learn = (players, settings = {}, m, reviewOnly = false) => {
        if (m.status !== "finished" || m.sample != null || m.imported || settings.freeze || !m.evolution) return;
        const limits = memoryLimits[settings.memory] || memoryLimits.standard;
        const scale = Math.min(1, 30000 / Math.max(1, players.length * limits[1]));
        const [books, errors, rivals, depth] = limits.map((n, i) => (i === 3 ? n : Math.max(2, Math.floor(n * scale))));
        const chess = new Chess(m.initialFen),
            positions = new Map([[A.positionKey(chess), 1]]);
        const sides = [m.white, m.black],
            active = sides.map((side) => players.find((p) => p.id === side.playerId && p.revision === side.revision));
        const learners = active.map((p) => (enabled(p) ? (p.career ??= empty()) : null));
        if (!learners.some(Boolean)) return;
        const pending = [[], []],
            signals = [
                [0, 0],
                [0, 0],
            ];
        for (const [i, move] of m.moves.entries()) {
            const j = chess.turn() === "w" ? 0 : 1,
                c = learners[j],
                why = move.why,
                d = why?.decision;
            const key = A.memoryKey(chess, positions),
                obs = d?.observed;
            if (c && !reviewOnly && why && why.reason !== "rookie") {
                const loss = why.loss || 0;
                if (i < 14 && settings.bookMemory !== false) {
                    const result = m.result === "1/2-1/2" ? 0 : m.result === A.win(chess.turn()) ? 1 : -1;
                    update(c.book, key, move.uci, books, (r) => [
                        (r?.[2] || 0) + 1,
                        Math.round((r?.[3] || 0) + A.clamp(7 + result * 2 - loss / 3, -15, 9)),
                    ]);
                }
                if (obs && d.choices >= 2) {
                    c.choices++;
                    obs.forEach((v, k) => (c.observed[k] += v));
                    const base = A.identity(sides[j].personality).base;
                    const tests = {
                        aggressive: obs[0] > 0,
                        defensive: obs[1] > 0,
                        positional: obs[2] > 0,
                        tactical: obs[3] > 0,
                        gambit: obs[4] > 0,
                        counterattack: obs[5] > 0,
                        materialist: obs[6] > 0,
                        balanced: loss <= 10,
                    };
                    c.aligned += +tests[base];
                    signals[j][0] += +(obs[0] > 0);
                    signals[j][1] += +(obs[7] > 0);
                    if (c.errors.some((r) => r[0] === key && r[1] !== move.uci)) c.avoided++;
                    const flags = [
                        i < 16,
                        obs[3] > 0,
                        d.strategy > 0,
                        obs[0] > 0,
                        obs[1] > 0,
                        i > 50 && chess.board().flat().filter(Boolean).length <= 12,
                        !!m.control.whiteMs,
                    ];
                    flags.forEach((v, k) => (c.skills[k] += +(v && loss <= 25)));
                    if (settings.autoStudy && settings.errorMemory !== false && loss >= 15)
                        pending[j].push({ key, move: move.uci, loss, offer: +(obs[4] > 0) });
                }
            }
            if (c && reviewOnly && settings.errorMemory !== false && m.review?.rows[i])
                lesson(c, key, move.uci, m.review.rows[i].lossCp, !!obs?.[4], errors);
            if (!A.playUci(chess, move.uci)) A.fail("error.move");
            const k = A.positionKey(chess);
            positions.set(k, (positions.get(k) || 0) + 1);
        }
        if (reviewOnly) return;
        learners.forEach((c, j) => {
            if (!c) return;
            c.games++;
            c.xp += m.evolution.fast ? 35 : m.rated ? 100 : 50;
            const id = sides[1 - j].playerId;
            if (id && settings.adapt !== false) {
                const r = c.rivals.find((row) => row[0] === id) || [id, 0, 0, 0];
                const [attack, trade] = signals[1 - j];
                c.rivals = [[id, r[1] + 1, r[2] + attack, r[3] + trade], ...c.rivals.filter((x) => x[0] !== id)].slice(
                    0,
                    rivals
                );
            }
            const tasks = pending[j].sort((a, b) => b.loss - a.loss).map((x) => [x.key, x.move, x.offer]);
            c.queue = c.queue.concat(tasks).slice(0, depth);
        });
    };
    A.recordEvolution = (minds, fast) => ({
        version: 2,
        fast: !!fast,
        w: minds.w.career?.xp || 0,
        b: minds.b.career?.xp || 0,
    });
    A.studyLesson = lesson;
})(Arena);
