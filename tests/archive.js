(async function (A) {
    "use strict";
    const button = document.getElementById("run"),
        status = document.getElementById("status");
    const count = [25000, 50000].includes(+location.search.slice(1)) ? +location.search.slice(1) : 10000,
        key = "SzachArena.archive-test";
    const verifying = !!sessionStorage.getItem(key);
    const assert = (ok, label) => {
        if (!ok) throw Error(label);
    };
    const moves =
        "e2e4 e7e5 d2d4 e5d4 d1d4 b8c6 d4c3 f8b4 e1e2 b4c3 b1c3 d7d6 c3d5 e8f8 c1e3 h7h5 c2c3 h8h6 h2h3 a7a5 a2a4 a8a6 e2d1 a6a8 d1c2 a8b8 f1e2 b7b6 e2b5 c8b7 e3h6 g7h6 b5c6 b7c6 c2d3 c6d5 c3c4 d5b7 g2g4 h5g4 h3g4 d8f6 h1h3 b7e4 d3e3 f6b2 a1f1 b2a3 e3f4 e4d3 f1b1 a3a4 f4g3 d3c4 g1f3 a4c6 f3e5 d6e5 h3h6 c6h6 g3g2 c4d5 f2f3 h6d2 g2g3 d2f4 g3g2 f4f3 g2h2 f3g2"
            .split(" ")
            .map((uci) => ({ uci, clocks: { w: null, b: null } }));
    async function run(verify) {
        button.disabled = true;
        let store = A.store;
        await store.ready;
        // A restored browser profile may retain the test pointer without its OPFS files.
        // Only a new benchmark may reset this isolated fixture. Never repair on verification.
        if (!verify && store.issue === "storage.corrupt" && localStorage.getItem(key)?.startsWith("opfs:")) {
            localStorage.removeItem(key);
            store = A.store = new A.Store();
            await store.ready;
        }
        assert(
            store.archive?.key === key && !store.issue,
            store.issue || "OPFS unavailable (" + A.version + ", " + store.archiveError + ")"
        );
        if (!verify) {
            status.textContent = "Writing games…";
            await store.reset(false);
            const players = ["North", "South"].map((name) => A.checkedPlayer(A.makePlayer(name)));
            const game = A.checkedMatch({
                schemaVersion: 2,
                id: A.id(),
                arenaId: "unlimited",
                control: A.arenas.unlimited.controls[0],
                initialFen: A.startFen,
                seed: "test",
                white: A.snapshot(players[0]),
                black: A.snapshot(players[1]),
                rated: true,
                status: "finished",
                termination: "checkmate",
                result: "0-1",
                engineVersion: A.engineBuild,
                moves,
                startedAt: "2026-01-01T00:00:00.000Z",
                endedAt: "2026-01-01T00:01:00.000Z",
            });
            await store.transact("import", (db) => {
                db.players = players;
                db.matches = Array.from({ length: count - 1 }, (_, i) => ({ ...game, id: "game" + i, seed: A.id() }));
            });
            assert(!store.dirty, "bulk write");
            const firstBlock = store.archive.blocks[0].id;
            A.chronological(store.data.matches);
            await store.saveMatch({ ...game, id: "game" + (count - 1), endedAt: "2026-01-01T00:02:00.000Z" });
            assert(!store.dirty && store.ratings.changes.size === count, "append");
            assert(store.archive.blocks[0].id === firstBlock, "reuse full block");
            const ordered = A.chronological(store.data.matches);
            assert(ordered.length === count && ordered.at(-1) === store.data.matches.at(-1), "ordered archive append");
            sessionStorage.setItem(key, String(store.ratings.changes.get("game0").w.after));
            location.reload();
            return;
        }
        status.textContent = "Checking index, ratings and all move lists…";
        const expected = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        assert(store.data.matches.length === count && store.ratings.changes.size === count, "reload");
        assert(String(store.ratings.changes.get("game0").w.after) === expected, "rating");
        const backup = await store.backup();
        for (const [i, row] of backup.matches.entries()) {
            assert(
                row.id === "game" + i && row.moves.length === 70 && row.moves.every((m, j) => m.uci === moves[j].uci),
                "moves " + i
            );
        }
        for (const i of [0, 63, 64, 5000, count - 1])
            assert((await store.detail(store.data.matches[i])).moves.at(-1).san.endsWith("#"), "replay");
        const size = store.archive.blocks.reduce((n, b) => n + b.size, 0);
        await store.reset(false);
        assert(!store.dirty && !store.archive.blocks.length, "cleanup");
        status.textContent =
            "PASS · " +
            location.protocol +
            " OPFS · " +
            count +
            " games · " +
            70 * count +
            " plies · " +
            size +
            " bytes · reload, ratings, backup and replay verified";
    }
    function fail(e) {
        status.textContent = "FAIL · " + (verifying ? "reload" : "write") + " · " + e.message;
        console.error(e);
    }
    button.onclick = () => run(false).catch(fail);
    if (verifying) run(true).catch(fail);
})(Arena);
