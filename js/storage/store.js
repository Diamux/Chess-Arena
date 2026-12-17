(function (A) {
    "use strict";
    const storageKey = "SzachArena.offline.v2";
    const copy = typeof structuredClone === "function" ? data => structuredClone(data) : A.clone;
    const fresh = () => ({
        schemaVersion: A.schemaVersion, gameEpoch: null, players: [], matches: [], presets: [],
        categories: A.clone(A.defaults.categories), settings: A.clone(A.defaults.settings), tournaments: [], queues: []
    });
    function checkedData(data) {
        if (data.schemaVersion !== A.schemaVersion) A.fail("error.version");
        if (!Array.isArray(data.players) || !Array.isArray(data.matches) || !Array.isArray(data.categories) ||
            !Array.isArray(data.presets) || !A.isObject(data.settings)) A.fail("error.data");
        if (data.players.some(item => !item?.engine || !item.personality || !A.validId(item.id)) ||
            data.matches.some(item => !item?.white?.personality || !item.black?.personality || !item.control ||
                !A.own(A.arenas, item.arenaId) || !A.validId(item.id) || !Array.isArray(item.moves) ||
                typeof item.startedAt !== "string" || (item.endedAt != null && typeof item.endedAt !== "string")) ||
            data.categories.some(item => !A.validId(item?.id)) || data.presets.some(item => !A.validId(item?.id)) ||
            (data.tournaments != null && !Array.isArray(data.tournaments))) {
            A.fail("error.data");
        }
        data.tournaments = (data.tournaments ?? []).map(A.checkedTournament);
        data.queues = A.checkedQueues(data.queues, data.autoplay);
        data.gameEpoch = A.validId(data.gameEpoch) ? data.gameEpoch : null;
        delete data.autoplay;
        data.settings = A.checkedSettings(data.settings);
        return data;
    }
    // Keep a single atomic localStorage entry. Compress large histories with the browser codec.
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
        const bytes = Uint8Array.from(atob(value.slice(3)), c => c.charCodeAt(0));
        return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    }
    const storageIssue = error => error.name === "SecurityError" ? "storage.unavailable" :
        error.name === "QuotaExceededError" ? "storage.quota" :
        error.message === "error.version" ? "storage.version" : "storage.corrupt";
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
            this.ready = this.readDurable().then(data => this.install(data, "external"))
                .catch(error => { this.issue = storageIssue(error); });
            this.chain = this.ready;
            if (typeof window !== "undefined") window.addEventListener("storage", event => {
                if (event.key === storageKey) this.refresh();
            });
        }
        async readDurable() {
            const value = localStorage.getItem(storageKey);
            if (value === null) { this.saved = this.json = null; return fresh(); }
            const json = value === this.saved ? this.json : await decode(value);
            const data = checkedData(JSON.parse(json));
            this.saved = value;
            this.json = json;
            return data;
        }
        refresh() {
            const task = this.chain.then(async () => {
                if (this.dirty) return;
                try {
                    this.install(await this.readDurable(), "external");
                } catch (error) { this.issue = storageIssue(error); this.changed.emit("storage"); }
            });
            this.chain = task.catch(() => {});
            return this.chain;
        }
        async writeDurable(data) {
            const json = JSON.stringify(data);
            const value = await encode(json);
            localStorage.setItem(storageKey, value);
            this.saved = value;
            this.json = json;
        }
        install(data, reason, ratings) {
            const updates = ["match", "history", "import", "external", "reset", "tournament-delete"].includes(reason);
            this.data = data;
            if (updates) this.ratings = ratings || A.getRatingIndex(data.matches);
            this.changed.emit(reason);
        }
        transact(reason, mutate, repair = false) {
            const run = async () => {
                let base = this.data;
                const priorSave = this.saved;
                if (!this.dirty && !["storage.corrupt", "storage.version"].includes(this.issue)) {
                    try { base = await this.readDurable(); } catch (error) { this.issue = storageIssue(error); }
                }
                const data = base === this.data ? copy(base) : base;
                const result = mutate(data);
                const ratingUpdate = ["match", "import", "tournament-delete"].includes(reason);
                const last = data.matches.at(-1);
                const append = reason === "match" && priorSave === this.saved && last && result === last &&
                    (!this.ratings.latest || A.byFinish(this.ratings.latest,last) <= 0);
                const ratings = append ? A.getRatingIndex([last], this.ratings) : ratingUpdate ? A.getRatingIndex(data.matches) : null;
                if (ratings) {
                    for (const match of append ? [last] : data.matches) match.ratingChanges = ratings.changes.get(match.id) || null;
                }
                if (repair || !["storage.corrupt", "storage.version"].includes(this.issue)) {
                    try {
                        await this.writeDurable(data);
                        this.dirty = false;
                        this.issue = null;
                    } catch (error) {
                        this.dirty = true;
                        this.issue = error.name === "QuotaExceededError" ? "storage.quota" : "storage.unavailable";
                    }
                } else this.dirty = true;
                this.install(data, reason, ratings);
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
            return this.transact("settings", db => { db.settings = A.checkedSettings({ ...db.settings, ...patch }); });
        }
        saveQueue(config, start, editing = false) {
            return this.transact("queues", db => {
                const index = db.queues.findIndex(row => row.id === config.id);
                if (editing && index < 0) A.fail("queue.missing");
                if (index < 0 && db.queues.length >= A.maxQueues) A.fail("queue.capacity");
                const queue = A.checkedQueue({ ...config, enabled: start || Boolean(db.queues[index]?.enabled),
                    pauseReason: start ? null : db.queues[index]?.pauseReason });
                if (queue.enabled && A.autoplayPlayers(queue, db.players).length < 2) A.fail("autoplay.needPlayers");
                if (index < 0) db.queues.push(queue);
                else db.queues[index] = queue;
                return queue;
            });
        }
        toggleQueue(id, enabled, pauseReason = null) {
            return this.transact("queues", db => {
                const queue = db.queues.find(row => row.id === id);
                if (!queue) {
                    if (pauseReason) return;
                    A.fail("queue.missing");
                }
                if (!enabled && pauseReason && !queue.enabled) return;
                if (enabled && A.autoplayPlayers(queue, db.players).length < 2) A.fail("autoplay.needPlayers");
                Object.assign(queue, { enabled, pauseReason });
            });
        }
        emergencyStop(kind, id) {
            return this.transact(kind || "automation-stop", db => {
                if (kind !== "tournament") for (const queue of db.queues) {
                    if (!id || id === queue.id) Object.assign(queue, { enabled: false, pauseReason: "emergency" });
                }
                if (kind !== "queues") for (const event of db.tournaments) {
                    if ((!id || id === event.id) && event.phase !== "finished") {
                        Object.assign(event, { phase: "paused", pauseReason: "emergency" });
                    }
                }
            });
        }
        deleteQueue(id) {
            return this.transact("queues", db => { db.queues = db.queues.filter(row => row.id !== id); });
        }
        deleteTournament(id) {
            return this.transact("tournament-delete", db => {
                db.tournaments = db.tournaments.filter(row => row.id !== id);
                db.matches = db.matches.filter(row => row.event?.tournamentId !== id);
            });
        }
        backup(eventId = null) {
            const { matches, gameEpoch, ...state } = this.data;
            if (eventId) {
                state.tournaments = state.tournaments.filter(t => t.id === eventId);
                const roster = new Set(state.tournaments.flatMap(t=>t.roster.map(row=>row.playerId)));
                state.players = state.players.filter(p => roster.has(p.id));
                state.queues = [];
                state.eventOnly = true;
                state.settings = A.clone(A.defaults.settings);
                state.presets = [];
                state.categories = state.categories.filter(c => c.id === "other" || state.players.some(p => p.category === c.id));
            }
            return { kind: "szacharena-backup", savedAt: new Date().toISOString(), ...copy(state),
                matches: matches.filter(m => !eventId || m.event?.tournamentId === eventId).map(match => {
                    if (!match.compact) return A.exportableMatch(match, this.ratings);
                    return { ...match, moves: match.moves.map(({uci,san,analysisMs,clocks}) => ({uci,san,analysisMs,clocks})) };
                }) };
        }
        reset(historyOnly) {
            return this.transact(historyOnly ? "history" : "reset", db => {
                if (historyOnly) {
                    db.matches = [];
                    db.tournaments = [];
                    db.queues.forEach(queue => Object.assign(queue, { enabled: false, pauseReason: null }));
                }
                else Object.assign(db, fresh());
                db.gameEpoch = A.id();
            }, !historyOnly);
        }
        saveMatch(record, epoch = this.data.gameEpoch) {
            const match = copy(record);
            const queueId = A.queueIdFor(match);
            return this.transact(match.status === "in_progress" ? "draft" : "match", db => {
                if (epoch !== db.gameEpoch ||
                    (match.event && !db.tournaments.some(row => row.id === match.event.tournamentId)) ||
                    (queueId && !db.queues.some(row => row.id === queueId))) return false;
                if (match.event && match.status === "finished" && db.matches.some(row =>
                    row.id !== match.id && row.status === "finished" && !row.imported &&
                    A.fixtureKey(row) === A.fixtureKey(match))) return;
                if (match.event && db.tournaments.find(t=>t.id===match.event.tournamentId)?.roster.length > 32) {
                    match.compact = true;
                    const totals = A.compactStyles(match);
                    if (totals) match.styleTotals = totals;
                    for (const move of match.moves) {
                        move.info = move.why = null;
                        move.variations = [];
                    }
                }
                const index = db.matches.findIndex(item => item.id === match.id);
                if (index < 0) { db.matches.push(match); return match; }
                else if (db.matches[index].status === "in_progress") db.matches[index] = match;
            });
        }
        addTournament(tournament) {
            const event = A.checkedTournament(tournament);
            return this.transact("tournament", db => {
                if (db.tournaments.some(row => row.id === event.id)) A.fail("error.conflict");
                if (event.entry) {
                    const snapshot = new Map(A.screenRoster(db.players,event.entry,A.getRatingIndex(db.matches).pools,event.arenaId)
                        .filter(r=>!r.reason).map(r=>[r.player.id,r.snapshot]));
                    if (event.qualified.some(row=>!A.same(snapshot.get(row.playerId),row))) A.fail("club.ineligible");
                }
                db.tournaments.push(event);
            });
        }
        tournamentPhase(id, phase, pauseReason = null) {
            return this.transact("tournament", db => {
                const event = db.tournaments.find(row => row.id === id);
                if (!event || event.phase === "finished") return;
                if (pauseReason && event.phase !== "running") return;
                db.tournaments[db.tournaments.indexOf(event)] = A.checkedTournament({ ...event, phase, pauseReason });
            });
        }
        saveReview(record, review) {
            const cache = A.clone(review);
            return this.transact("review", db => {
                const match = db.matches.find(row => row.id === record.id);
                if (!match || match.status === "in_progress" || match.initialFen !== record.initialFen ||
                    match.moves.length !== record.moves.length ||
                    match.moves.some((move, index) => move.uci !== record.moves[index].uci)) return;
                match.review = A.preferredReview(match.review, cache);
            });
        }
    };
    A.exportableMatch = (match, ratings) => ({
        ...A.clone(match), kind: "szacharena-match", pgn: match.pgn || A.makePGN(match),
        ratingChanges: ratings?.changes.get(match.id) || null
    });

    A.store = new A.Store();
    A.players = () => A.store.data.players;
    const playerIndex = new WeakMap();
    A.playerById = id => {
        const players = A.players();
        if (!playerIndex.has(players)) playerIndex.set(players, new Map(players.map(p => [p.id, p])));
        return playerIndex.get(players).get(id);
    };
    A.categoryName = category => {
        const item = A.store.data.categories.find(row => row.id === category);
        return item?.name || A.t("category." + (item?.id || "other"));
    };
    A.playerExport = player => ({
        kind: "szacharena-player", ...A.clone(player),
        ratings: Object.fromEntries(A.ratedArenas.map(id => {
            const row = A.store.ratings.pools[id].get(A.ratingKey(A.snapshot(player)));
            if (!row) return [id, null];
            const { current, peak, ratedGames, wins, draws, losses, provisional } = row;
            return [id, { current, peak, ratedGames, wins, draws, losses, provisional }];
        })),
        matchIds: A.store.data.matches.filter(match => A.playerColor(match, player.id)).map(match => match.id)
    });
    A.savePlayer = (form, original) => A.store.transact("players", data => {
        const previous = original && data.players.find(item => item.id === original.id);
        if (original && (!previous || !A.same(previous, original))) A.fail("error.conflict");
        const player = A.checkedPlayer(form);
        if (!data.categories.some(category => category.id === player.category)) A.fail("error.category");
        if (!previous) data.players.push(player);
        else {
            const changed = !A.same(previous.engine, player.engine) || !A.same(previous.personality, player.personality);
            player.revision = previous.revision + (changed ? 1 : 0);
            if (changed) player.revisions.push({
                revision: previous.revision, engine: previous.engine, personality: previous.personality, updatedAt: previous.updatedAt
            });
            data.players[data.players.indexOf(previous)] = player;
        }
        return player;
    });
    A.duplicatePlayer = player => A.store.transact("players", db => {
        const name = A.t("player.copyName", { name: player.name.slice(0, 37) }).slice(0, 48);
        const now = new Date().toISOString();
        const duplicate = { ...A.clone(player), name, id: A.id(), revision: 1, revisions: [], archived: false, createdAt: now, updatedAt: now };
        db.players.push(duplicate);
        return duplicate;
    });
    A.archivePlayer = (id, archived) => A.store.transact("players", db => {
        const player = db.players.find(row => row.id === id);
        if (!player) A.fail("error.playerMissing");
        player.archived = archived;
        player.updatedAt = new Date().toISOString();
    });
})(Arena);
