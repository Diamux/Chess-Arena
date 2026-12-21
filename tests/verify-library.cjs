// Run from the repository root with Node 22+. Uses the same chess rules as the app.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
global.window = global;
global.location = { search: "" };
global.document = { documentElement: {} };
for (const path of [
    "js/config.js",
    "js/core/utils.js",
    "vendor/chess/chess.js",
    "js/game/game-rules.js",
    "js/storage/codec.js",
    "js/ratings/insights.js",
    "js/data/library.js",
]) {
    vm.runInThisContext(fs.readFileSync(path, "utf8"), { filename: path });
}
const styles = ["aggressive", "defensive", "gambit", "positional", "tactical", "king_hunter", "balanced", "simplifier"];
const A = Arena;
assert.equal(A.lines.length, 1024);
let plies = 0;
const checks = Object.fromEntries(styles.map((s) => [s, 0]));
for (const [i, row] of A.lines.entries()) {
    assert.equal(row.w, styles[i % 8]);
    assert.equal(row.b, styles[(i >> 3) % 8]);
    const game = new Chess(),
        seen = new Map([[A.positionKey(game), 1]]);
    let end;
    const moves = A.decodeMoves(row.line).map((uci) => {
        assert.ok(!end, "Moves after game over in " + i);
        const move = A.playUci(game, uci);
        assert.ok(move, "Illegal move in " + i);
        const key = A.positionKey(game),
            count = (seen.get(key) || 0) + 1;
        seen.set(key, count);
        end = A.endedPosition(game, count);
        return move;
    });
    assert.equal(moves.length, row.length);
    assert.deepEqual(
        moves.slice(0, 5).map((m) => m.san),
        row.opening
    );
    assert.equal(end?.result, row.result);
    assert.equal(end.termination, row.termination);
    const totals = A.moveTotals({ moves });
    for (const color of ["w", "b"]) {
        for (const key of ["checks", "takes", "castle", "promotions"]) {
            assert.equal(totals[color][key], row.totals[color][key]);
        }
        checks[row[color]] += totals[color].checks;
    }
    plies += moves.length;
}
console.log({ games: A.lines.length, distinct: new Set(A.lines.map((m) => m.line)).size, plies, checks });
