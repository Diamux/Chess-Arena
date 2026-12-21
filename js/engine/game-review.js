(function (A) {
    "use strict";
    A.reviewMethod = Object.freeze({ version: 2, depth: 12, levels: [8, 12, 16], confirmationDepth: 14, multiPV: 3 });
    const thresholds = [
        [10, "best"],
        [50, "good"],
        [100, "inaccuracy"],
        [200, "mistake"],
        [Infinity, "blunder"],
    ];
    const minorOrLarger = ["n", "b", "r", "q"];

    A.judgeReviewMove = (best, played) => {
        if (!best || !played || best.bound || played.bound) return null;
        if (best.kind === "cp" && played.kind === "cp") {
            if (played.value > best.value + 25) return null;
            const lossCp = Math.max(0, best.value - played.value);
            return { grade: thresholds.find(([limit]) => lossCp <= limit)[1], reason: "loss", lossCp };
        }
        const bestMate = best.kind === "mate" ? Math.sign(best.value) : 0;
        const playedMate = played.kind === "mate" ? Math.sign(played.value) : 0;
        const mate = (grade, reason) => ({ grade, reason, lossCp: null });
        if (playedMate < 0 && bestMate >= 0) return mate("blunder", "allowsMate");
        if (bestMate > 0 && !playedMate) return mate("blunder", "missesMate");
        if (bestMate > 0 && playedMate > 0) {
            return played.value <= best.value ? mate("best", "keepsMate") : mate("good", "slowerMate");
        }
        if (bestMate < 0 && playedMate < 0) {
            return played.value <= best.value ? mate("best", "resistsMate") : mate("mistake", "shortensMate");
        }
        return null;
    };

    // Twice the expected score in thousandths, always from the mover's side.
    function expectation(row) {
        const wdl = row?.wdl;
        return wdl?.length === 3 && wdl.every((n) => A.integer(n, 0, 1000)) && wdl[0] + wdl[1] + wdl[2] === 1000
            ? 2 * wdl[0] + wdl[1]
            : null;
    }
    A.contextGrade = (verdict, row, forced) => {
        if (forced) return "forced";
        if (verdict.reason !== "loss") return verdict.grade;
        const { expected, playedExpected, alternative } = row;
        if (expected == null || playedExpected == null) return verdict.grade;
        const drop = Math.max(0, expected - playedExpected);
        if (verdict.grade === "best" && alternative != null && expected >= 950 && expected - alternative >= 400)
            return "great";
        if (expected >= 1700 && playedExpected <= 1100 && playedExpected >= 700) return "missed";
        // A large cp swing in an already decided game may barely change the outcome.
        if (drop <= 40 && (expected >= 1900 || expected <= 100) && verdict.lossCp > 10) return "good";
        return verdict.grade;
    };

    A.reviewLine = (fen, line) => {
        const chess = new Chess(fen);
        const moves = [];
        for (const code of line) {
            const move = A.playUci(chess, code);
            if (!move) return null;
            moves.push(move);
        }
        return moves;
    };
    A.reviewSacrifice = (fen, line, strict = false) => {
        const moves = A.reviewLine(fen, line.slice(0, 4));
        if (!moves || moves.length < 3 || !minorOrLarger.includes(moves[1].captured)) return 0;
        if (strict && (moves[1].to !== moves[0].to || moves[0].promotion)) return 0;
        const color = moves[0].color;
        const before = A.features(new Chess(fen), color).material;
        const after = A.features(new Chess(moves.at(-1).after), color).material;
        return Math.max(0, before - after);
    };
    A.reviewMatchesEngine = (review) =>
        review?.methodVersion === A.reviewMethod.version &&
        A.reviewMethod.levels.includes(review.depth) &&
        review.engineVersion === (A.engineInfo?.name || A.engineBuild);

    let activeReview = null;
    A.cancelGameReview = () => activeReview?.abort();
    A.reviewActive = () => Boolean(activeReview && !activeReview.signal.aborted);
    A.canStartReview = () => !A.reviewActive() && A.freeSearchThreads() > 0 && A.engineStatus !== "error";

    function exactRow(row, move, depth) {
        return (
            row &&
            row.pv?.[0] === move &&
            row.score?.bound === null &&
            (row.depth === depth || (row.score.kind === "mate" && row.score.value !== 0))
        );
    }

    async function compareMove(chess, position, played, depth, request) {
        const expected = Math.min(A.reviewMethod.multiPV, chess.moves().length);
        const result = await request(position, depth, expected);
        const best = result.rows[0];
        if (!exactRow(best, result.bestmove, depth)) return null;
        const line = best.pv.slice(0, 12);
        if (!A.reviewLine(chess.fen(), line)) return null;
        let actual = result.rows.find((row) => exactRow(row, played, depth));
        if (!actual) {
            const forced = await request(position, depth, 1, played);
            const row = forced.rows[0];
            if (forced.bestmove !== played || !exactRow(row, played, depth)) return null;
            actual = row;
        }
        const verdict = A.judgeReviewMove(best.score, actual.score);
        if (!verdict) return null;
        const row = {
            ...verdict,
            best: result.bestmove,
            bestScore: best.score,
            playedScore: actual.score,
            depth,
            line,
        };
        row.expected = expectation(best);
        row.playedExpected = expectation(actual);
        row.alternative =
            played === row.best && exactRow(result.rows[1], result.rows[1]?.pv?.[0], depth)
                ? expectation(result.rows[1])
                : null;
        row.grade = A.contextGrade(verdict, row, expected === 1);
        const hasAlternative =
            result.rows.length > 1 &&
            result.rows.length === expected &&
            result.rows
                .slice(1)
                .every(
                    (candidate) =>
                        exactRow(candidate, candidate.pv[0], depth) &&
                        (candidate.score.kind === "cp"
                            ? candidate.score.value <= best.score.value - 65
                            : candidate.score.value < 0)
                );
        const canBeBrilliant =
            played === row.best &&
            verdict.grade === "best" &&
            best.score.kind === "cp" &&
            best.score.value >= -80 &&
            hasAlternative;
        const sacrifice = canBeBrilliant ? A.reviewSacrifice(chess.fen(), line, true) : 0;
        return { row, sacrifice: sacrifice >= 220 ? sacrifice : 0 };
    }

    // Share the review slot with manual analysis. The saved queue survives tab closure.
    A.studyNext = async () => {
        const { players, settings, pending } = A.store.data;
        if (
            !settings.autoStudy ||
            settings.freeze ||
            !settings.errorMemory ||
            pending ||
            A.generatorJob ||
            A.store.dirty ||
            A.store.issue ||
            A.currentMatches().some((m) => m.live || m.saving) ||
            !A.canStartReview() ||
            A.engineStatus !== "ready"
        )
            return;
        const player = players.find((p) => p.career?.queue.length && !p.archived && p.growth !== "off");
        if (!player) return;
        const task = player.career.queue[0],
            [key, uci, offer] = task;
        const fen = A.validFen(key.split("#")[0] + " 1"),
            chess = new Chess(fen);
        const controller = new AbortController(),
            engine = new A.Stockfish(false);
        activeReview = controller;
        controller.signal.addEventListener("abort", () => engine.close(), { once: true });
        try {
            const depth = { economy: 8, standard: 10, extended: 12 }[settings.memory];
            await engine.init({ ...A.defaults.engine, multiPV: A.reviewMethod.multiPV });
            const result = await compareMove(
                chess,
                "position fen " + fen,
                uci,
                depth,
                (position, d, expected, forced) =>
                    engine.analyze({
                        position,
                        go: "go depth " + d + (forced ? " searchmoves " + forced : ""),
                        expected,
                        timeout: 20000,
                    })
            );
            if (controller.signal.aborted) return;
            await A.store.transact("study", (db) => {
                const p = db.players.find((p) => p.id === player.id && p.revision === player.revision);
                if (
                    db.settings.freeze ||
                    !db.settings.autoStudy ||
                    !db.settings.errorMemory ||
                    p?.growth === "off" ||
                    !A.same(p?.career?.queue[0], task)
                )
                    return;
                p.career.queue.shift();
                A.studyLesson(
                    p.career,
                    key,
                    uci,
                    result?.row.lossCp,
                    offer,
                    Math.min(
                        { economy: 100, standard: 300, extended: 1000 }[settings.memory],
                        Math.floor(30000 / db.players.length)
                    )
                );
            });
        } finally {
            engine.close();
            if (activeReview === controller) activeReview = null;
            A.wakeAutomation?.();
        }
    };
    A.runGameReview = async (record, previous, onProgress, controller, options = {}) => {
        const depth = options.depth ?? previous?.depth ?? A.reviewMethod.depth;
        const only = options.only;
        if (!A.reviewMethod.levels.includes(depth) || (only != null && !A.integer(only, 0, record.moves.length - 1)))
            A.fail("error.data");
        if (!A.canStartReview()) A.fail("review.wait");
        if (record.status === "in_progress" || !record.moves.length) A.fail("review.unavailable");
        const { signal } = controller;
        let engine,
            generation = 0;
        const close = () => engine?.close();
        const search = (position, depth, expected, forced) => {
            if (signal.aborted) A.fail("error.engineCancelled");
            if (A.own(engine.options, "Clear Hash")) engine.send("setoption name Clear Hash");
            return engine.analyze({
                position,
                go: "go depth " + depth + (forced ? " searchmoves " + forced : ""),
                expected,
                generation: ++generation,
                timeout: 20000,
            });
        };
        activeReview = controller;
        signal.addEventListener("abort", close, { once: true });
        let review;
        try {
            await A.probeIfNeeded();
            if (signal.aborted) return previous;
            engine = new A.Stockfish(false);
            const { name } = await engine.init(
                A.effectiveEngine({
                    ...A.defaults.engine,
                    strengthMode: "full",
                    multiPV: A.reviewMethod.multiPV,
                })
            );
            review = {
                methodVersion: A.reviewMethod.version,
                engineVersion: name,
                depth,
                rows:
                    !options.restart && A.reviewMatchesEngine(previous) && previous.depth === depth
                        ? [...previous.rows]
                        : [],
            };
            const chess = new Chess(A.validFen(record.initialFen)),
                prefix = [];
            for (const [index, move] of record.moves.entries()) {
                if (signal.aborted) break;
                if (only != null && index > only) break;
                if (only != null ? index === only : !review.rows[index]) {
                    if (!A.findMove(chess, move.uci)) A.fail("error.move");
                    const position =
                        "position fen " + record.initialFen + (prefix.length ? " moves " + prefix.join(" ") : "");
                    const assessment = await compareMove(chess, position, move.uci, only != null ? 18 : depth, search);
                    let row = assessment?.row || null;
                    if (assessment?.sacrifice) {
                        const confirmed = await compareMove(
                            chess,
                            position,
                            move.uci,
                            Math.max(14, row.depth + 2),
                            search
                        );
                        if (confirmed?.sacrifice) {
                            row = {
                                ...confirmed.row,
                                grade: "brilliant",
                                reason: "sacrifice",
                                sacrificeCp: confirmed.sacrifice,
                            };
                        }
                    }
                    if (signal.aborted) break;
                    if (only != null && !row) A.fail("review.reason.unrated");
                    while (review.rows.length < index) review.rows.push(null);
                    review.rows[index] = row;
                    onProgress(review);
                }
                if (!A.playUci(chess, move.uci)) A.fail("error.move");
                prefix.push(move.uci);
            }
            return review;
        } catch (error) {
            if (signal.aborted) return review || previous;
            throw error;
        } finally {
            signal.removeEventListener("abort", close);
            close();
            if (activeReview === controller) {
                activeReview = null;
                A.wakeAutomation?.();
            }
        }
    };
})(Arena);
