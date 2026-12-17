(function (A) {
    "use strict";
    const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const center = [27, 28, 35, 36];
    const diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const lines = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const king = [...diagonals, ...lines];
    const knight = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
    const directions = { b: diagonals, r: lines, q: king, k: king, n: knight };
    function side(board, color) {
        const attacked = new Int16Array(64);
        const files = Array(8).fill(0);
        const pawns = [];
        let material = 0, mobility = 0, activity = 0, kingSquare = -1;
        board.forEach((piece, index) => {
            if (piece?.color !== color) return;
            const { type } = piece;
            material += values[type];
            const x = index % 8, y = Math.floor(index / 8);
            if (type === "k") kingSquare = index;
            if (type === "p") {
                files[x]++;
                pawns.push([x, y]);
            }
            const vectors = type === "p" ? [[-1, color === "w" ? -1 : 1], [1, color === "w" ? -1 : 1]] : directions[type];
            const sliding = ["b", "r", "q"].includes(type);
            for (const [dx, dy] of vectors) {
                for (let distance = 1; distance <= (sliding ? 7 : 1); distance++) {
                    const a = x + dx * distance, b = y + dy * distance;
                    if (a < 0 || a > 7 || b < 0 || b > 7) break;
                    const square = a + b * 8;
                    attacked[square]++;
                    if (board[square]?.color !== color && type !== "p") {
                        mobility++;
                        activity += a > 1 && a < 6 && b > 1 && b < 6 ? 1 : 0.3;
                    }
                    if (board[square]) break;
                }
            }
        });
        return { attacked, material, activity, mobility, kingSquare, files, pawns };
    }
    function pressure(attacker, defender) {
        const x = defender.kingSquare % 8, y = Math.floor(defender.kingSquare / 8);
        let danger = 0;
        for (const [dx, dy] of [[0, 0], ...king]) {
            if (x + dx < 0 || x + dx > 7 || y + dy < 0 || y + dy > 7) continue;
            const square = x + dx + 8 * (y + dy);
            danger += attacker.attacked[square] * 1.5 - defender.attacked[square] * 0.25;
        }
        return danger;
    }
    function pawnStructure(active, passive, color) {
        let rankProgress = 0, weakness = 0;
        for (const [x, y] of active.pawns) {
            if (!active.files[x - 1] && !active.files[x + 1]) weakness++;
            if (!passive.pawns.some(([xx, yy]) => Math.abs(x - xx) <= 1 && (color === "w" ? yy < y : yy > y))) {
                rankProgress += (color === "w" ? 6 - y : y - 1) * 0.4;
            }
        }
        return rankProgress - weakness - active.files.reduce((sum, count) => sum + Math.max(0, count - 1), 0);
    }
    A.features = (game, color) => {
        const board = game.board().flat();
        const active = side(board, color), passive = side(board, A.opponent(color));
        return {
            phase: board.reduce((n, p) => n + ({ q: 4, r: 2, b: 1, n: 1 }[p?.type] || 0), 0),
            kingCenter: -Math.abs(active.kingSquare % 8 - 3.5) - Math.abs(Math.floor(active.kingSquare / 8) - 3.5),
            material: active.material - passive.material, defense: -pressure(passive, active),
            attack: pressure(active, passive), center: center.reduce((n, i) => n + active.attacked[i] - 0.5 * passive.attacked[i], 0),
            activity: active.activity + active.mobility * 0.35,
            structure: pawnStructure(active, passive, color), inCheck: game.isCheck()
        };
    };
    A.materialChange = (move, color) => {
        const gained = (values[move.captured] || 0) + (move.promotion ? values[move.promotion] - values.p : 0);
        return move.color === color ? gained : -gained;
    };
})(Arena);
