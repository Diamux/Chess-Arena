(function (A) {
    "use strict";
    const maxMovesInBackup = 2000000;
    function merge(list, item, identical = A.same) {
        const found = list.find((entry) => entry.id === item.id);
        if (!found) {
            list.push(item);
            return true;
        }
        if (!identical(found, item)) A.fail("error.conflict");
        return false;
    }
    const matchIdentity = (record) => ({
        arenaId: record.arenaId,
        control: record.control,
        white: record.white,
        black: record.black,
        startedAt: record.startedAt,
        endedAt: record.endedAt,
        status: record.status,
        result: record.result,
        termination: record.termination,
        initialFen: record.initialFen,
        moves: record.moves,
        seed: record.seed,
        event: record.event,
        source: record.source,
        target50: record.target50,
        queueId: A.queueIdFor(record),
    });
    const sameMatch = (a, b) => A.same(matchIdentity(a), matchIdentity(b));
    function playerVersionMatches(snapshot, players) {
        const player = players.find((entry) => entry.id === snapshot.playerId);
        if (!player) return false;
        const config =
            snapshot.revision === player.revision
                ? player
                : player.revisions.find((row) => row.revision === snapshot.revision);
        return config && A.same(config.engine, snapshot.engine) && A.same(config.personality, snapshot.personality);
    }
    function applyPlayer(db, player) {
        if (!db.categories.some((category) => category.id === player.category)) player.category = "other";
        return merge(db.players, player);
    }
    async function applyMatch(db, match, backup, positions) {
        const wantedRating = match.rated && !match.imported;
        match.imported = !backup || match.imported;
        if (!wantedRating || match.imported) match.rated = false;
        if (
            match.rated &&
            (!A.isOfficialControl(match.arenaId, match.control) ||
                match.initialFen !== A.startFen ||
                match.white.playerId === match.black.playerId ||
                !playerVersionMatches(match.white, db.players) ||
                !playerVersionMatches(match.black, db.players))
        ) {
            A.fail("error.ratingData");
        }
        const index = positions ? positions.get(match.id) : db.matches.findIndex((row) => row.id === match.id);
        if (index == null || index < 0) {
            db.matches.push(match);
            return true;
        }
        const current = db.matches[index];
        if (
            current.sample != null &&
            current.sample === match.sample &&
            !match.review &&
            A.same(matchIdentity({ ...current, moves: [] }), matchIdentity({ ...match, moves: [] })) &&
            (!current.imported || match.imported)
        )
            return false;
        const existing = await A.store.detail(current);
        if (match.sample != null) match = await A.store.detail(match);
        if (!sameMatch(existing, match)) A.fail("error.conflict");
        const restoredRating = backup && !match.imported && existing.imported;
        const review = A.preferredReview(existing.review, match.review);
        const addedReview = review !== existing.review;
        const target = restoredRating ? match : { ...existing };
        if (review) target.review = review;
        db.matches[index] = target;
        return restoredRating || addedReview;
    }
    function items(list, max, check) {
        if (!Array.isArray(list) || list.length > max) A.fail("error.data");
        const out = list.map((entry) => check(entry));
        if (new Set(out.map((row) => row.id)).size !== out.length) A.fail("error.conflict");
        return out;
    }
    async function importBackup(raw, compressed = false, progress = () => {}) {
        if (raw.simulation && !A.simulation) A.fail("sim.invalid");
        if (raw.schemaVersion !== A.schemaVersion) A.fail("error.version");
        const settings = A.checkedSettings(raw.settings);
        const categories = items(raw.categories, 500, A.checkedCategory);
        if (
            categories.some(
                (category) => category.name === null && !A.defaults.categories.some((row) => row.id === category.id)
            )
        )
            A.fail("error.data");
        const players = items(raw.players, 4000, A.checkedPlayer);
        const categoryIds = new Set(categories.map((row) => row.id));
        if (!categoryIds.has("other") || players.some((row) => !categoryIds.has(row.category))) A.fail("error.data");
        const presets = items(raw.presets, 2000, A.checkedPreset);
        const tournaments = items(raw.tournaments ?? [], 1000, A.checkedTournament);
        const queues = A.checkedQueues(raw.queues, raw.autoplay);
        if (
            !Array.isArray(raw.matches) ||
            raw.matches.reduce((n, match) => n + (match?.moves?.length || 0), 0) >
                (compressed ? 8000000 : maxMovesInBackup)
        )
            A.fail("error.fileLarge");
        if (raw.matches.length > 50000) A.fail("error.fileLarge");
        const matches = [],
            ids = new Set();
        for (const rawMatch of raw.matches) {
            const match = A.checkedMatch(rawMatch, true);
            if (ids.has(match.id)) A.fail("error.conflict");
            ids.add(match.id);
            matches.push(match);
            if (matches.length % (match.sample != null ? 128 : 8) === 0) {
                progress(matches.length, raw.matches.length);
                await new Promise((resolve) => setTimeout(resolve, 0));
            }
        }
        return A.store.transact(
            "import",
            async (db) => {
                let count = 0;
                for (const category of categories) {
                    const found = db.categories.find((row) => row.id === category.id);
                    if (found && found.name === null) found.name = category.name;
                    else count += Number(merge(db.categories, category));
                }
                for (const player of players) count += Number(applyPlayer(db, player));
                for (const preset of presets) count += Number(merge(db.presets, preset));
                const preferences = ({ phase, pauseReason, ...config }) => config;
                for (const event of tournaments) {
                    if (event.phase === "running") event.phase = "paused";
                    count += Number(merge(db.tournaments, event, (a, b) => A.same(preferences(a), preferences(b))));
                }
                const positions = new Map(db.matches.map((m, i) => [m.id, i]));
                for (const match of matches) count += Number(await applyMatch(db, match, true, positions));
                const affected = new Set(
                    matches.filter((match) => match.event && !match.imported).map((match) => match.event.tournamentId)
                );
                for (const eventId of affected) {
                    const event = db.tournaments.find((row) => row.id === eventId);
                    if (!event) A.fail("tournament.queueError");
                    const { accepted } = A.tournamentProgress(event, db.matches);
                    if (
                        db.matches.some(
                            (row) => row.event?.tournamentId === eventId && !row.imported && !accepted.has(row.id)
                        )
                    ) {
                        A.fail("tournament.queueError");
                    }
                }
                if (raw.eventOnly !== true) db.settings = settings;
                for (const queue of queues) {
                    if (db.queues.some((row) => row.id === queue.id)) continue;
                    if (db.queues.length >= A.maxQueues) A.fail("queue.capacity");
                    db.queues.push({ ...queue, enabled: false });
                    count++;
                }
                return count;
            },
            true
        );
    }
    A.importFile = async (file, accept = "all", progress = () => {}) => {
        if (!file || file.size > A.maxImportBytes) A.fail("error.fileLarge");
        if (["all", "backup"].includes(accept) && (await file.slice(0, 6).text()) === "SZA15\n") {
            return importBackup(await A.readCompressed(file), true, progress);
        }
        let raw;
        try {
            raw = JSON.parse(await file.text());
        } catch {
            A.fail("error.json");
        }
        if (!A.isObject(raw)) A.fail("error.data");
        if (raw.kind === "szacharena-backup" && (accept === "all" || accept === "backup")) return importBackup(raw);
        if (
            (raw.kind === "szacharena-player" || ("personality" in raw && "engine" in raw)) &&
            ["all", "player"].includes(accept)
        ) {
            const player = A.checkedPlayer(raw);
            return A.store.transact("import", (db) => Number(applyPlayer(db, player)));
        }
        if ((raw.kind === "szacharena-match" || Array.isArray(raw.moves)) && ["all", "match"].includes(accept)) {
            const match = A.checkedMatch(raw);
            return A.store.transact("import", async (db) => Number(await applyMatch(db, match, false)));
        }
        A.fail("error.type");
    };
})(Arena);
