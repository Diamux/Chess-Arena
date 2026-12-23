(function (A) {
    "use strict";
    const storageKey =
        document.currentScript?.dataset?.test === "archive"
            ? "SzachArena.archive-test"
            : A.simulation
              ? "SzachArena.sim.v1"
              : "SzachArena.offline.v2";
    const libraryURL = new URL("../data/library.js", document.currentScript?.src || location.href);
    const copy = typeof structuredClone === "function" ? (data) => structuredClone(data) : A.clone;
    const fresh = () => ({
        schemaVersion: A.schemaVersion,
        gameEpoch: null,
        lastBackup: null,
        players: [],
        matches: [],
        presets: [],
        categories: A.clone(A.defaults.categories),
        settings: A.clone(A.defaults.settings),
        tournaments: [],
        queues: [],
    });
    const legacyClubs = new WeakSet();
    function checkedData(data) {
        if (data.schemaVersion !== A.schemaVersion) A.fail("error.version");
        if (
            !Array.isArray(data.players) ||
            !Array.isArray(data.matches) ||
            !Array.isArray(data.categories) ||
            !Array.isArray(data.presets) ||
            !A.isObject(data.settings)
        )
            A.fail("error.data");
        if (
            data.players.some((item) => !item?.engine || !item.personality || !A.validId(item.id)) ||
            data.matches.some(
                (item) =>
                    !item?.white?.personality ||
                    !item.black?.personality ||
                    !item.control ||
                    !A.own(A.arenas, item.arenaId) ||
                    !A.validId(item.id) ||
                    (!item.archive && !Array.isArray(item.moves)) ||
                    typeof item.startedAt !== "string" ||
                    (item.endedAt != null && typeof item.endedAt !== "string")
            ) ||
            data.categories.some((item) => !A.validId(item?.id)) ||
            data.presets.some((item) => !A.validId(item?.id)) ||
            (data.tournaments != null && !Array.isArray(data.tournaments))
        ) {
            A.fail("error.data");
        }
        for (const p of data.players) if (p.career) p.career = A.checkedCareer(p.career);
        data.tournaments = (data.tournaments ?? []).map(A.checkedTournament);
        data.queues = A.checkedQueues(data.queues, data.autoplay);
        data.gameEpoch = A.validId(data.gameEpoch) ? data.gameEpoch : null;
        delete data.autoplay;
        if (!A.own(data.settings, "evolutionMode") && (data.matches.length || data.players.length))
            legacyClubs.add(data);
        data.settings = A.checkedSettings(data.settings);
        return data;
    }
    // Fallback for browsers without writable OPFS.
    async function encode(json) {
        if (json.length < 200000 || !window.CompressionStream || !window.DecompressionStream) return json;
        const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
        const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return "gz:" + btoa(binary);
    }
    async function decode(value) {
        if (!value.startsWith("gz:")) return value;
        const bytes = Uint8Array.from(atob(value.slice(3)), (c) => c.charCodeAt(0));
        return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    }
    // Read a snapshot only. Never open the main club as a second writable store.
    A.mainClubPlayers = async () => {
        const key = "SzachArena.offline.v2";
        async function read() {
            const value = localStorage.getItem(key);
            if (!value) return [];
            let data;
            if (value.startsWith("opfs:")) {
                const archive = new A.Archive(key);
                await archive.open(true);
                data = await archive.readManifest(value);
            } else data = JSON.parse(await decode(value));
            if (data.schemaVersion !== A.schemaVersion) A.fail("error.version");
            return data.players.filter((p) => !p.archived).map((p) => A.checkedPlayer(p, false));
        }
        return navigator.locks?.request ? navigator.locks.request(key, { mode: "shared" }, read) : read();
    };
    const storageIssue = (error) =>
        error.name === "SecurityError"
            ? "storage.unavailable"
            : error.name === "QuotaExceededError"
              ? "storage.quota"
              : error.message === "error.version"
                ? "storage.version"
                : "storage.corrupt";
    function compact(match, styles) {
        const totals = styles && A.compactStyles(match);
        if (totals) match.styleTotals = totals;
        match.compact = true;
        for (const move of match.moves) {
            move.why = styles ? A.shortWhy(move.why) : null;
            move.info = null;
            move.variations = [];
        }
    }
    A.Store = class Store {
        constructor() {
            this.changed = A.createSignal();
            this.data = fresh();
            this.issue = null;
            this.dirty = false;
            this.saved = null;
            try {
                const probe = storageKey + ".probe";
                localStorage.setItem(probe, "1");
                localStorage.removeItem(probe);
            } catch (error) {
                this.issue = error.name === "QuotaExceededError" ? "storage.quota" : "storage.unavailable";
            }
            this.ratings = A.getRatingIndex([]);
            const init = async () => {
                if (document.readyState === "loading")
                    await new Promise((done) => document.addEventListener("DOMContentLoaded", done, { once: true }));
                if (!A.lines)
                    await new Promise((resolve, reject) => {
                        const script = document.createElement("script");
                        script.onload = resolve;
                        script.onerror = () => reject(Error("sim.invalid"));
                        script.src = libraryURL.href;
                        document.head.append(script);
                    });
                const previous = localStorage.getItem(storageKey);
                const pointer = previous?.startsWith("opfs:");
                try {
                    const archive = new A.Archive(storageKey);
                    await archive.open(pointer);
                    this.archive = archive;
                } catch (error) {
                    if (pointer) throw error;
                    this.archiveError = error.name;
                }
                const data = await this.readDurable();
                if (legacyClubs.has(data)) {
                    try {
                        const backup = await this.readBackup(null, data);
                        this.upgradeCopy = await A.compressBackup(backup);
                    } catch (error) {
                        this.upgradeWarning = true;
                        console.warn("Could not prepare the pre-upgrade backup", error);
                    }
                }
                if (previous && !pointer && this.archive) {
                    try {
                        await this.writeDurable(data);
                        this.issue = null;
                    } catch {
                        this.archive = null;
                        this.issue = "storage.migration";
                    }
                }
                return data;
            };
            this.ready = (navigator.locks?.request ? navigator.locks.request(storageKey, init) : init())
                .then((data) => this.install(data, "external"))
                .catch((error) => {
                    this.issue = storageIssue(error);
                });
            this.chain = this.ready;
            if (typeof window !== "undefined")
                window.addEventListener("storage", (event) => {
                    if (event.key === storageKey) this.refresh();
                });
        }
        async readDurable() {
            const value = localStorage.getItem(storageKey);
            if (value === null) {
                this.saved = null;
                return fresh();
            }
            if (value === this.saved) return this.data;
            if (value.startsWith("opfs:")) {
                const data = checkedData(await this.archive.load(value));
                this.saved = value;
                return data;
            }
            const json = await decode(value);
            const raw = JSON.parse(json);
            if (raw.shared) raw.matches = A.expandProfiles(raw.matches);
            const data = checkedData(raw);
            if (data.packed) {
                data.matches = data.matches.map((m) => A.checkedMatch(m, true));
                delete data.shared;
                delete data.packed;
            }
            this.saved = value;
            return data;
        }
        refresh() {
            const task = this.chain.then(async () => {
                if (this.dirty) return;
                try {
                    this.install(await this.readDurable(), "external");
                } catch (error) {
                    this.issue = storageIssue(error);
                    this.changed.emit("storage");
                }
            });
            this.chain = task.catch(() => {});
            return this.chain;
        }
        async writeDurable(data, append = false) {
            if (this.archive) {
                this.saved = await this.archive.commit(data, this.saved, data.matches === this.data.matches, append);
                return;
            }
            if (localStorage.getItem(storageKey) !== this.saved) A.fail("error.conflict");
            const packed =
                data.matches === this.packedSource ? this.packed : A.shareProfiles(data.matches.map(A.packGame));
            const json = JSON.stringify({
                ...data,
                packed: true,
                shared: true,
                matches: packed,
            });
            const value = await encode(json);
            localStorage.setItem(storageKey, value);
            this.packedSource = data.matches;
            this.packed = packed;
            this.saved = value;
        }
        install(data, reason, ratings) {
            const updates = [
                "generation",
                "match",
                "history",
                "import",
                "external",
                "reset",
                "tournament-delete",
            ].includes(reason);
            this.data = data;
            if (updates) this.ratings = ratings || A.getRatingIndex(data.matches);
            this.changed.emit(reason);
        }
        transact(reason, mutate, repair = false) {
            const run = async () => {
                let base = this.data;
                const priorSave = this.saved;
                if (!this.dirty && !["storage.corrupt", "storage.version"].includes(this.issue)) {
                    try {
                        base = await this.readDurable();
                    } catch (error) {
                        this.issue = storageIssue(error);
                    }
                }
                if (base.pending && !["generation", "settings", "backup", "retry"].includes(reason))
                    A.fail("sim.locked");
                if (reason === "generation" && this.issue) A.fail(this.issue);
                const { matches, ...state } = base;
                const data = {
                    ...copy(state),
                    matches: ["draft", "match", "review", "import"].includes(reason) ? matches.slice() : matches,
                };
                const result = await mutate(data);
                const ratingUpdate = ["match", "import", "tournament-delete"].includes(reason);
                const last = data.matches.at(-1);
                const append =
                    reason === "match" &&
                    priorSave === this.saved &&
                    last &&
                    result === last &&
                    (!this.ratings.latest || A.byFinish(this.ratings.latest, last) <= 0);
                const extend =
                    append && base === this.data && !this.dirty && data.matches.length === matches.length + 1;
                const ratings = append
                    ? A.getRatingIndex([last], this.ratings)
                    : ratingUpdate
                      ? A.getRatingIndex(data.matches)
                      : null;

                if (repair || !["storage.corrupt", "storage.version"].includes(this.issue)) {
                    try {
                        await this.writeDurable(data, extend);
                        this.dirty = false;
                        this.issue = null;
                    } catch (error) {
                        if (reason === "generation")
                            A.fail(error.name === "QuotaExceededError" ? "storage.quota" : "storage.unavailable");
                        this.dirty = true;
                        this.issue = error.name === "QuotaExceededError" ? "storage.quota" : "storage.unavailable";
                    }
                } else this.dirty = true;
                if (extend) {
                    A.extendChronology(base.matches, data.matches);
                    A.extendAutoplayHistory?.(base.matches, data.matches);
                    A.extendTournamentIndex?.(base, data);
                }
                const added = reason === "generation" && result && priorSave === this.saved;
                this.install(data, reason, added ? A.getRatingIndex(result, this.ratings) : ratings);
                return result;
            };
            const task = this.chain.then(async () => {
                if (!navigator.locks?.request) return run();
                let ran = false;
                try {
                    return await navigator.locks.request(storageKey, () => {
                        ran = true;
                        return run();
                    });
                } catch (error) {
                    if (ran) throw error;
                    return run();
                }
            });
            this.chain = task.catch(() => {});
            return task;
        }
        settings(patch) {
            return this.transact("settings", (db) => {
                db.settings = A.checkedSettings({ ...db.settings, ...patch });
            });
        }
        saveQueue(config, start, editing = false) {
            return this.transact("queues", (db) => {
                const index = db.queues.findIndex((row) => row.id === config.id);
                if (editing && index < 0) A.fail("queue.missing");
                if (index < 0 && db.queues.length >= A.maxQueues) A.fail("queue.capacity");
                const queue = A.checkedQueue({
                    ...config,
                    enabled: start || Boolean(db.queues[index]?.enabled),
                    pauseReason: start ? null : db.queues[index]?.pauseReason,
                });
                if (queue.enabled && A.autoplayPlayers(queue, db.players).length < 2) A.fail("autoplay.needPlayers");
                if (index < 0) db.queues.push(queue);
                else db.queues[index] = queue;
                return queue;
            });
        }
        toggleQueue(id, enabled, pauseReason = null) {
            return this.transact("queues", (db) => {
                const queue = db.queues.find((row) => row.id === id);
                if (!queue) {
                    if (pauseReason) return;
                    A.fail("queue.missing");
                }
                if (!enabled && pauseReason && !queue.enabled) return;
                if (enabled && A.autoplayPlayers(queue, db.players).length < 2) A.fail("autoplay.needPlayers");
                if (enabled && queue.goal && A.queuePlayed(queue) >= queue.goal) delete queue.goal;
                Object.assign(queue, { enabled, pauseReason });
            });
        }
        emergencyStop(kind, id) {
            return this.transact(kind || "automation-stop", (db) => {
                if (kind !== "tournament")
                    for (const queue of db.queues) {
                        if (!id || id === queue.id) Object.assign(queue, { enabled: false, pauseReason: "emergency" });
                    }
                if (kind !== "queues")
                    for (const event of db.tournaments) {
                        if ((!id || id === event.id) && event.phase !== "finished") {
                            Object.assign(event, { phase: "paused", pauseReason: "emergency" });
                        }
                    }
            });
        }
        deleteQueue(id) {
            return this.transact("queues", (db) => {
                db.queues = db.queues.filter((row) => row.id !== id);
            });
        }
        deleteTournament(id) {
            return this.transact("tournament-delete", (db) => {
                db.tournaments = db.tournaments.filter((row) => row.id !== id);
                db.matches = db.matches.filter((row) => row.event?.tournamentId !== id);
            });
        }
        async detail(match) {
            return match.archive
                ? A.checkedMatch(await this.archive.packed(match))
                : match.sample != null || match.batch
                  ? A.checkedMatch(A.packGame(match))
                  : match;
        }
        retry() {
            return this.transact("retry", () => {});
        }
        clearAnalysis() {
            return this.transact("review", async (db) => {
                for (const [i, row] of db.matches.entries()) {
                    if (
                        row.status === "in_progress" ||
                        (row.sample != null && !row.review && !row.archive?.reviewBytes)
                    )
                        continue;
                    const match = copy(await this.detail(row));
                    delete match.review;
                    compact(match, true);
                    for (const move of match.moves) move.why = null;
                    db.matches[i] = match;
                }
            });
        }
        backup(eventId = null) {
            const read = () => this.readBackup(eventId);
            const task = this.chain.then(() =>
                navigator.locks?.request ? navigator.locks.request(storageKey, { mode: "shared" }, read) : read()
            );
            this.chain = task.catch(() => {});
            return task;
        }
        async readBackup(eventId, source = this.data) {
            const { matches, gameEpoch, lastBackup, pending, ...state } = source;
            if (eventId) {
                state.tournaments = state.tournaments.filter((t) => t.id === eventId);
                const roster = new Set(state.tournaments.flatMap((t) => t.roster.map((row) => row.playerId)));
                state.players = state.players.filter((p) => roster.has(p.id));
                state.queues = [];
                state.eventOnly = true;
                state.settings = A.clone(A.defaults.settings);
                state.presets = [];
                state.categories = state.categories.filter(
                    (c) => c.id === "other" || state.players.some((p) => p.category === c.id)
                );
            }
            const records = [];
            for (const match of matches) {
                if (eventId && match.event?.tournamentId !== eventId) continue;
                records.push(match.archive ? await this.archive.packed(match) : A.packGame(match));
            }
            return {
                kind: "szacharena-backup",
                simulation: A.simulation,
                savedAt: new Date().toISOString(),
                ...copy(state),
                matches: records,
            };
        }
        reset(historyOnly) {
            return this.transact(
                historyOnly ? "history" : "reset",
                (db) => {
                    if (historyOnly) {
                        db.matches = [];
                        db.tournaments = [];
                        db.queues.forEach((queue) => Object.assign(queue, { enabled: false, pauseReason: null }));
                    } else Object.assign(db, fresh());
                    db.gameEpoch = A.id();
                },
                !historyOnly
            ).then((result) => {
                this.upgradeCopy = null;
                this.upgradeWarning = false;
                return result;
            });
        }
        rebuildCareer(id) {
            return this.transact("players", async (db) => {
                const player = db.players.find((p) => p.id === id);
                if (!player || player.career) A.fail("error.conflict");
                let count = 0;
                for (const row of db.matches) {
                    if (
                        row.status !== "finished" ||
                        row.sample != null ||
                        row.imported ||
                        ![row.white, row.black].some((s) => s.playerId === id && s.revision === player.revision)
                    )
                        continue;
                    const detail = await this.detail(row);
                    const match = { ...detail, evolution: detail.evolution || { version: 1, fast: false } };
                    A.learn([player], db.settings, match);
                    if (match.review && A.reviewMatchesEngine(match.review))
                        A.learn([player], db.settings, match, true);
                    if (++count % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
                }
            });
        }
        async train(db, match) {
            if (!match.evolution || match.status !== "finished" || db.settings.freeze) return;
            if (!match.event || db.settings.evolutionMode === "continuous")
                return A.learn(db.players, db.settings, match);
            if (db.settings.evolutionMode === "frozen") return;
            const event = db.tournaments.find((t) => t.id === match.event.tournamentId);
            const related = db.matches.filter((m) => m.event?.tournamentId === event.id && m.id !== match.id);
            const progress = A.tournamentProgress(event, [...related, match]);
            const round = progress.fixtures.get(match.event.fixture)?.round;
            if (round == null) return A.learn(db.players, db.settings, match);
            match.evolution.round = round;
            if (progress.waiting.some((f) => f.round === round)) return;
            // Commit the round in fixture order even when workers finish out of order.
            for (const [index, row] of [...progress.results].sort(([a], [b]) => a - b)) {
                if (row.evolution?.round !== round || progress.fixtures.get(index)?.round !== round) continue;
                A.learn(db.players, db.settings, row === match ? match : await this.detail(row));
            }
        }
        saveMatch(record, epoch = this.data.gameEpoch) {
            const match = copy(record);
            const queueId = A.queueIdFor(match);
            return this.transact(match.status === "in_progress" ? "draft" : "match", async (db) => {
                if (
                    epoch !== db.gameEpoch ||
                    (match.event && !db.tournaments.some((row) => row.id === match.event.tournamentId)) ||
                    (queueId && !db.queues.some((row) => row.id === queueId))
                )
                    return false;
                if (
                    match.event &&
                    match.status === "finished" &&
                    db.matches.some(
                        (row) =>
                            row.id !== match.id &&
                            row.status === "finished" &&
                            !row.imported &&
                            A.fixtureKey(row) === A.fixtureKey(match)
                    )
                )
                    return;
                const index = db.matches.findIndex((item) => item.id === match.id);
                if (index >= 0 && db.matches[index].status !== "in_progress") return;
                await this.train(db, match);
                if (db.settings.detail !== "full" && match.status !== "in_progress")
                    compact(match, db.settings.detail === "standard");
                if (index < 0) {
                    db.matches.push(match);
                    return match;
                } else if (db.matches[index].status === "in_progress") db.matches[index] = match;
            });
        }
        addTournament(tournament) {
            const event = A.checkedTournament(tournament);
            return this.transact("tournament", (db) => {
                if (db.tournaments.some((row) => row.id === event.id)) A.fail("error.conflict");
                if (event.entry) {
                    const snapshot = new Map(
                        A.screenRoster(db.players, event.entry, A.getRatingIndex(db.matches).pools, event.arenaId)
                            .filter((r) => !r.reason)
                            .map((r) => [r.player.id, r.snapshot])
                    );
                    if (event.qualified.some((row) => !A.same(snapshot.get(row.playerId), row)))
                        A.fail("club.ineligible");
                }
                db.tournaments.push(event);
            });
        }
        tournamentPhase(id, phase, pauseReason = null) {
            return this.transact("tournament", (db) => {
                const event = db.tournaments.find((row) => row.id === id);
                if (!event || event.phase === "finished") return;
                if (pauseReason && event.phase !== "running") return;
                db.tournaments[db.tournaments.indexOf(event)] = A.checkedTournament({ ...event, phase, pauseReason });
            });
        }
        saveReview(record, review) {
            const cache = A.clone(review);
            return this.transact("review", async (db) => {
                const index = db.matches.findIndex((row) => row.id === record.id);
                if (index < 0) return;
                const match = copy(await this.detail(db.matches[index]));
                if (
                    !match ||
                    match.status === "in_progress" ||
                    match.initialFen !== record.initialFen ||
                    match.moves.length !== record.moves.length ||
                    match.moves.some((move, index) => move.uci !== record.moves[index].uci)
                )
                    return;
                if (
                    cache?.rows &&
                    !match.imported &&
                    match.evolution &&
                    (!match.event || db.settings.evolutionMode !== "frozen")
                )
                    A.learn(
                        db.players,
                        db.settings,
                        {
                            ...match,
                            review: { rows: cache.rows.map((r, i) => (A.same(r, match.review?.rows[i]) ? null : r)) },
                        },
                        true
                    );
                match.review = cache;
                db.matches[index] = match;
            });
        }
    };
    A.exportableMatch = (match, ratings) => ({
        ...A.clone(match),
        kind: "szacharena-match",
        pgn: match.pgn || A.makePGN(match),
        ratingChanges: ratings?.changes.get(match.id) || null,
    });

    A.store = new A.Store();
    A.players = () => A.store.data.players;
    const playerIndex = new WeakMap();
    A.playerById = (id) => {
        const players = A.players();
        if (!playerIndex.has(players)) playerIndex.set(players, new Map(players.map((p) => [p.id, p])));
        return playerIndex.get(players).get(id);
    };
    A.categoryName = (category) => {
        const item = A.store.data.categories.find((row) => row.id === category);
        return item?.name || A.t("category." + (item?.id || "other"));
    };
    A.playerExport = (player) => ({
        kind: "szacharena-player",
        ...A.clone(player),
        ratings: Object.fromEntries(
            A.ratedArenas.map((id) => {
                const row = A.store.ratings.pools[id].get(A.ratingKey(A.snapshot(player)));
                if (!row) return [id, null];
                const { current, peak, ratedGames, wins, draws, losses, provisional } = row;
                return [id, { current, peak, ratedGames, wins, draws, losses, provisional }];
            })
        ),
        matchIds: A.store.data.matches.filter((match) => A.playerColor(match, player.id)).map((match) => match.id),
    });
    A.savePlayer = (form, original) =>
        A.store.transact("players", (data) => {
            const previous = original && data.players.find((item) => item.id === original.id);
            if (original && (!previous || !A.same(previous, original))) A.fail("error.conflict");
            const player = A.checkedPlayer(form);
            if (!data.categories.some((category) => category.id === player.category)) A.fail("error.category");
            if (!previous) data.players.push(player);
            else {
                const changed =
                    (previous.analysisMode || "native") !== (player.analysisMode || "native") ||
                    !!previous.adaptive !== !!player.adaptive ||
                    !A.same(previous.engine, player.engine) ||
                    !A.same(previous.personality, player.personality);
                player.revision = previous.revision + (changed ? 1 : 0);
                if (changed) delete player.career;
                if (changed)
                    player.revisions.push({
                        revision: previous.revision,
                        engine: previous.engine,
                        personality: previous.personality,
                        updatedAt: previous.updatedAt,
                    });
                data.players[data.players.indexOf(previous)] = player;
            }
            return player;
        });
    A.duplicatePlayer = (player) =>
        A.store.transact("players", (db) => {
            const name = A.t("player.copyName", { name: player.name.slice(0, 37) }).slice(0, 48);
            const now = new Date().toISOString();
            const duplicate = {
                ...A.clone(player),
                name,
                id: A.id(),
                revision: 1,
                revisions: [],
                archived: false,
                createdAt: now,
                updatedAt: now,
            };
            delete duplicate.career;
            db.players.push(duplicate);
            return duplicate;
        });
    A.archivePlayer = (id, archived) =>
        A.store.transact("players", (db) => {
            const player = db.players.find((row) => row.id === id);
            if (!player) A.fail("error.playerMissing");
            player.archived = archived;
            player.updatedAt = new Date().toISOString();
        });
})(Arena);
