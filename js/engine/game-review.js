(function (A) {
    "use strict";
    A.reviewMethod = Object.freeze({ version: 1, depth: 12, confirmationDepth: 14, multiPV: 3 });
    const thresholds = [[10, "best"], [50, "good"], [100, "inaccuracy"], [200, "mistake"], [Infinity, "blunder"]];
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
    A.reviewSacrifice = (fen, line) => {
        const moves = A.reviewLine(fen, line.slice(0, 4));
        if (!moves || moves.length < 3 || !minorOrLarger.includes(moves[1].captured)) return 0;
        const color = moves[0].color;
        const before = A.features(new Chess(fen), color).material;
        const after = A.features(new Chess(moves.at(-1).after), color).material;
        return Math.max(0, before - after);
    };
    A.reviewMatchesEngine = review => review?.methodVersion === A.reviewMethod.version &&
        review.depth === A.reviewMethod.depth && review.engineVersion === (A.engineInfo?.name || A.engineBuild);

    let activeReview = null;
    A.cancelGameReview = () => activeReview?.abort();
    A.reviewActive = () => Boolean(activeReview && !activeReview.signal.aborted);
    A.canStartReview = () => !A.reviewActive() && A.freeSearchThreads() > 0 && A.engineStatus !== "error";

    function exactRow(row, move, depth) {
        return row && row.pv?.[0] === move && row.score?.bound === null
            && (row.depth === depth || (row.score.kind === "mate" && row.score.value !== 0));
    }

    async function compareMove(chess, position, played, depth, request) {
        const expected = Math.min(A.reviewMethod.multiPV, chess.moves().length);
        const result = await request(position, depth, expected);
        const best = result.rows[0];
        if (!exactRow(best, result.bestmove, depth)) return null;
        const line = best.pv.slice(0, 12);
        if (!A.reviewLine(chess.fen(), line)) return null;
        let actual = result.rows.find(row => exactRow(row, played, depth));
        if (!actual) {
            const forced = await request(position, depth, 1, played);
            const row = forced.rows[0];
            if (forced.bestmove !== played || !exactRow(row, played, depth)) return null;
            actual = row;
        }
        const verdict = A.judgeReviewMove(best.score, actual.score);
        if (!verdict) return null;
        const row = { ...verdict, best: result.bestmove, bestScore: best.score, playedScore: actual.score, depth, line };
        const hasAlternative = result.rows.length > 1 && result.rows.length === expected && result.rows.slice(1).every(candidate =>
            exactRow(candidate, candidate.pv[0], depth) && (candidate.score.kind === "cp"
                ? candidate.score.value <= best.score.value - 65 : candidate.score.value < 0));
        const canBeBrilliant = played === row.best && row.grade === "best" && best.score.kind === "cp"
            && best.score.value >= -80 && hasAlternative;
        const sacrifice = canBeBrilliant ? A.reviewSacrifice(chess.fen(), line) : 0;
        return { row, sacrifice: sacrifice >= 220 ? sacrifice : 0 };
    }

    A.runGameReview = async (record, previous, onProgress, controller) => {
        if (!A.canStartReview()) A.fail("review.wait");
        if (record.status === "in_progress" || !record.moves.length) A.fail("review.unavailable");
        const { signal } = controller;
        let engine, generation = 0;
        const close = () => engine?.close();
        const search = (position, depth, expected, forced) => {
            if (signal.aborted) A.fail("error.engineCancelled");
            if (A.own(engine.options, "Clear Hash")) engine.send("setoption name Clear Hash");
            return engine.analyze({
                position, go: "go depth " + depth + (forced ? " searchmoves " + forced : ""),
                expected, generation: ++generation, timeout: 20000
            });
        };
        activeReview = controller;
        signal.addEventListener("abort", close, { once: true });
        let review;
        try {
            await A.probeIfNeeded();
            if (signal.aborted) return previous;
            engine = new A.Stockfish(false);
            const { name } = await engine.init(A.effectiveEngine({
                ...A.defaults.engine, strengthMode: "full", multiPV: A.reviewMethod.multiPV
            }));
            review = {
                methodVersion: A.reviewMethod.version, engineVersion: name, depth: A.reviewMethod.depth,
                rows: A.reviewMatchesEngine(previous) ? [...previous.rows] : []
            };
            const chess = new Chess(A.validFen(record.initialFen)), prefix = [];
            for (const [index, move] of record.moves.entries()) {
                if (signal.aborted) break;
                if (index >= review.rows.length) {
                    if (!A.findMove(chess, move.uci)) A.fail("error.move");
                    const position = "position fen " + record.initialFen + (prefix.length ? " moves " + prefix.join(" ") : "");
                    const assessment = await compareMove(chess, position, move.uci, review.depth, search);
                    let row = assessment?.row || null;
                    if (assessment?.sacrifice) {
                        const confirmed = await compareMove(chess, position, move.uci,
                            A.reviewMethod.confirmationDepth, search);
                        if (confirmed?.sacrifice) {
                            row = { ...confirmed.row, grade: "brilliant", reason: "sacrifice", sacrificeCp: confirmed.sacrifice };
                        }
                    }
                    if (signal.aborted) break;
                    review.rows.push(row);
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
