(function (A) {
    "use strict";
    const square = (s) => (s.charCodeAt(0) - 97) * 8 + Number(s[1]) - 1;
    const name = (n) => "abcdefgh"[n >> 3] + (1 + (n & 7));
    const pieces = " qrbn";
    A.encodeMoves = (moves) => {
        let bytes = "";
        for (const { uci } of moves) {
            const n = square(uci) | (square(uci.slice(2)) << 6) | (pieces.indexOf(uci[4] || " ") << 12);
            bytes += String.fromCharCode(n & 255, n >> 8);
        }
        return btoa(bytes);
    };
    A.decodeMoves = (text) => {
        if (typeof text !== "string" || text.length > A.maxPlies * 3) A.fail("error.move");
        const bytes = atob(text),
            moves = [];
        if (bytes.length % 2 || bytes.length > A.maxPlies * 2) A.fail("error.move");
        for (let i = 0; i < bytes.length; i += 2) {
            const n = bytes.charCodeAt(i) + 256 * bytes.charCodeAt(i + 1);
            if (n >> 12 > 4) A.fail("error.move");
            moves.push(name(n & 63) + name((n >> 6) & 63) + pieces[n >> 12].trim());
        }
        return moves;
    };
    // Index snapshots by their complete historical contents, including cosmetic edits.
    A.shareProfiles = (rows) => {
        const profiles = [],
            ids = new Map();
        function ref(side) {
            const key = JSON.stringify(side);
            if (!ids.has(key)) ids.set(key, profiles.push(side) - 1);
            return ids.get(key);
        }
        return { profiles, rows: rows.map((m) => ({ ...m, white: ref(m.white), black: ref(m.black) })) };
    };
    A.expandProfiles = (table, pool = new Map()) => {
        if (Array.isArray(table)) return table;
        if (!Array.isArray(table?.profiles) || !Array.isArray(table.rows) || table.rows.length > 50000)
            A.fail("error.data");
        const profiles = table.profiles.map((side) => {
            const key = JSON.stringify(side);
            if (!pool.has(key)) pool.set(key, side);
            return pool.get(key);
        });
        return table.rows.map((m) => {
            if (![m.white, m.black].every((i) => A.integer(i, 0, profiles.length - 1))) A.fail("error.data");
            return { ...m, white: profiles[m.white], black: profiles[m.black] };
        });
    };
    const decisionFields = [
        "plan",
        "philosophy",
        "strategy",
        "specialty",
        "learned",
        "legal",
        "rows",
        "choices",
        "observed",
    ];
    A.moveBlock = (m) => {
        const { id, review, moves } = m;
        if (m.sample != null) return { id, review };
        if (!m.compact) return { id, review, moves };
        const reasons = moves.some((m) => m.why)
            ? moves.map(({ why: w }) =>
                  w
                      ? [
                            w.best,
                            w.reason,
                            w.loss,
                            w.bonus,
                            w.risk,
                            w.noise,
                            w.traits,
                            w.bestScore,
                            w.selectedScore,
                            w.single,
                            w.decision && decisionFields.map((k) => w.decision[k]),
                        ]
                      : null
              )
            : undefined;
        return {
            id,
            review,
            reasons,
            line: A.encodeMoves(moves),
            times: moves.map((x) => x.analysisMs),
            clocks: m.control.whiteMs ? moves.map((x) => [x.clocks.w, x.clocks.b]) : undefined,
        };
    };
    A.unpackBlock = (match, block) => {
        if (block?.id !== match.id) A.fail("storage.corrupt");
        if (block.white) return block; // 2.14 block
        const { archive, opening, moves, ...head } = match;
        const rows =
            block.line == null
                ? block.moves
                : A.decodeMoves(block.line).map((uci, i) => ({
                      uci,
                      analysisMs: block.times[i],
                      clocks: { w: block.clocks?.[i][0] ?? null, b: block.clocks?.[i][1] ?? null },
                  }));
        if (block.reasons)
            rows.forEach((move, i) => {
                if (!block.reasons[i]) return;
                const [best, reason, loss, bonus, risk, noise, traits, bestScore, selectedScore, single, values] =
                    block.reasons[i];
                if (values && (!Array.isArray(values) || values.length !== decisionFields.length)) A.fail("error.data");
                const decision = values && Object.fromEntries(decisionFields.map((k, j) => [k, values[j]]));
                move.why = {
                    ...(decision ? { decision } : {}),
                    single,
                    uci: move.uci,
                    best,
                    reason,
                    loss,
                    bonus,
                    risk,
                    noise,
                    traits,
                    bestScore,
                    selectedScore,
                    candidates: [],
                };
            });
        if (head.sample == null && rows?.length !== moves.length) A.fail("storage.corrupt");
        return { ...head, moves: rows || [], review: block.review };
    };
})(Arena);
