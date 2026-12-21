(function (A) {
    "use strict";
    A.shortWhy = (why) => {
        if (!why) return null;
        const traits = Object.entries(why.traits)
            .filter(([, v]) => v)
            .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        return { ...why, candidates: [], traits: Object.fromEntries(traits.slice(0, 2)) };
    };
    A.opponent = (color) => (color === "w" ? "b" : "w");
    A.win = (color) => (color === "w" ? "1-0" : "0-1");
    A.finishedTerminations = [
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
    A.positionKey = (game) => game.fen().split(" ").slice(0, 4).join(" ");
    A.uciMove = (move) => move.from + move.to + (move.promotion || "");
    A.findMove = (game, uci) => game.moves({ verbose: true }).find((move) => A.uciMove(move) === uci);
    A.playUci = (game, uci) => {
        if (typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
        try {
            return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        } catch {
            return null;
        }
    };
    A.validFen = (input) => {
        const fen = String(input).trim();
        if (fen.length > 120 || fen.split(/\s+/).length !== 6 || !validateFen(fen).ok) A.fail("error.fen");
        const chess = new Chess(fen);
        const [board, turn, rights, ep, halfmove, fullmove] = fen.split(/\s+/);
        for (const rank of board.split("/")) {
            if (/[1-8]{2}/.test(rank)) A.fail("error.fen");
        }
        if (!A.integer(Number(halfmove), 0, 10000) || !A.integer(Number(fullmove), 1, 10000)) A.fail("error.fen");
        for (const color of ["w", "b"]) {
            const pieces = chess
                .board()
                .flat()
                .filter((piece) => piece?.color === color);
            if (pieces.length > 16 || pieces.filter((piece) => piece.type === "p").length > 8) A.fail("error.fen");
            const king = pieces.find((piece) => piece.type === "k");
            const rank = color === "w" ? "1" : "8";
            if (!king || (color !== turn && chess.isAttacked(king.square, turn))) A.fail("error.fen");
            for (const [letter, file] of [
                ["K", "h"],
                ["Q", "a"],
            ]) {
                if (!rights.includes(color === "w" ? letter : letter.toLowerCase())) continue;
                const rook = chess.get(file + rank);
                if (king.square !== "e" + rank || rook?.color !== color || rook.type !== "r") A.fail("error.fen");
            }
        }
        if (ep !== "-") {
            const file = ep[0],
                pawn = chess.get(file + (turn === "w" ? "5" : "4"));
            if (
                Number(halfmove) !== 0 ||
                chess.get(ep) ||
                chess.get(file + (turn === "w" ? "7" : "2")) ||
                pawn?.type !== "p" ||
                pawn.color === turn
            )
                A.fail("error.fen");
        }
        return chess.fen();
    };
    A.loadOpening = (fen, text) => {
        const game = new Chess(fen);
        const moves = String(text).trim().split(/\s+/).filter(Boolean);
        if (moves.length > 80) A.fail("error.opening");
        for (const token of moves) {
            let move = A.playUci(game, token);
            if (!move) {
                try {
                    move = game.move(token, { strict: true });
                } catch {
                    A.fail("error.opening");
                }
            }
        }
        return game.history({ verbose: true }).map(A.uciMove);
    };
    A.endedPosition = (game, count) => {
        if (game.isCheckmate()) return { result: A.win(A.opponent(game.turn())), termination: "checkmate" };
        const halfmoves = Number(game.fen().split(" ")[4]);
        const draw = game.isStalemate()
            ? "stalemate"
            : game.isInsufficientMaterial()
              ? "deadPosition"
              : count >= 5
                ? "repeat5"
                : halfmoves >= 150
                  ? "rule75"
                  : count >= 3
                    ? "repeat3"
                    : halfmoves >= 100
                      ? "rule50"
                      : null;
        return draw ? { result: "1/2-1/2", termination: draw } : null;
    };
    function immediateMateReachable(game, winner, limit, visited) {
        if (game.isCheckmate()) return A.opponent(game.turn()) === winner;
        if (!limit || game.isInsufficientMaterial() || visited.size > 4000) return false;
        const key = A.positionKey(game) + "/" + limit;
        if (visited.has(key)) return false;
        visited.add(key);
        for (const move of game.moves({ verbose: true })) {
            A.playUci(game, A.uciMove(move));
            const found = immediateMateReachable(game, winner, limit - 1, visited);
            game.undo();
            if (found) return true;
        }
        return false;
    }
    A.flagResult = (game, flagged) => {
        const winner = A.opponent(flagged);
        const board = game
            .board()
            .flat()
            .filter((piece) => piece && piece.type !== "k");
        const material = board.filter((piece) => piece.color === winner);
        if (!material.length || game.isInsufficientMaterial()) return { result: "1/2-1/2", termination: "flagDraw" };
        const legal = game.moves({ verbose: true });
        const forcedLoss =
            legal.length > 0 &&
            legal.every((move) => material.length === 1 && move.to === material[0].square && move.captured);
        if (forcedLoss) return { result: "1/2-1/2", termination: "flagDraw" };
        const heavy = material.filter((piece) => piece.type === "q" || piece.type === "r");
        const rank = (square) => Number(square[1]);
        const squareColor = (piece) => (piece.square.charCodeAt(0) + rank(piece.square)) % 2;
        const minor = material.filter((piece) => piece.type === "b" || piece.type === "n");
        const matingMinors =
            (minor.some((piece) => piece.type === "n") && minor.some((piece) => piece.type === "b")) ||
            new Set(minor.filter((piece) => piece.type === "b").map(squareColor)).size > 1;
        const open =
            heavy.some((piece) => !legal.every((move) => move.to === piece.square)) ||
            (matingMinors && legal.length > 1);
        if (open || immediateMateReachable(game, winner, 3, new Set())) {
            return { result: A.win(winner), termination: "flag" };
        }
        return { result: "*", termination: "flagUnresolved" };
    };
    A.makePGN = (record) => {
        const game = new Chess(record.initialFen);
        const tag = (value) => String(value).replace(/[\\"\r\n]/g, " ");
        const date = record.startedAt.slice(0, 10).replace(/-/g, ".");
        const source = record.sample != null ? "SIM #" + record.sample + " " : record.batch ? "SF batch " : "";
        game.setHeader("Event", source + "SzachArena " + A.arenas[record.arenaId].name);
        game.setHeader("Site", "SzachArena.pl");
        game.setHeader("Date", date);
        game.setHeader("Round", "1");
        game.setHeader("White", tag(record.white.name));
        game.setHeader("Black", tag(record.black.name));
        game.setHeader("Result", record.result || "*");
        if (record.initialFen !== A.startFen) {
            game.setHeader("SetUp", "1");
            game.setHeader("FEN", record.initialFen);
        }
        for (const move of record.moves) A.playUci(game, move.uci);
        return game.pgn({ maxWidth: 80 }) + "\n";
    };
})(Arena);
