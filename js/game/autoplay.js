(function (A) {
    "use strict";
    A.gameSource = record => record.event ? "tournament" : record.source === "autoplay" ? "autoplay" : "manual";
    A.queueIdFor = record => record.source === "autoplay" ? record.queueId || A.legacyQueueId : null;
    A.queueById = id => A.store.data.queues.find(queue => queue.id === id);
    A.queueName = queue => queue?.name || A.t("queue.defaultName");
    const profileKey = player => player.id + "/" + player.revision;
    const pairingKey = (a, b) => [a, b].sort().join("/");
    const compatible = new WeakMap();
    A.autoplayPlayers = (config, players = A.store.data.players) => {
        let entry = compatible.get(players);
        if (!entry || entry.engine !== A.engineInfo) {
            const list = players.filter(player => !player.archived && A.same(player.engine, A.effectiveEngine(player.engine)));
            entry = { engine: A.engineInfo, list, byId: new Map(list.map(player => [player.id, player])) };
            compatible.set(players, entry);
        }
        return config.playerIds ? config.playerIds.map(id => entry.byId.get(id)).filter(Boolean) : entry.list;
    };
    A.autoplayControl = config => A.arenas[config.arenaId].controls.find(row => row.id === config.tempo);
    A.queueArenas = config => config.rotation?.length ? config.rotation : [config.arenaId];
    A.queueModeLabel = config => config.rotation?.length ? A.t("queue.mixedCount", { count: A.num(config.rotation.length) }) :
        A.arenaName(config.arenaId) + " · " + A.controlLabel(A.autoplayControl(config));
    A.autoplayStatus = config => {
        if (config.pauseReason) return A.t("tournament.pauseReason." + config.pauseReason);
        if (!config.enabled) return A.t("autoplay.off");
        const count = A.autoplayPlayers(config).length;
        if (count < 2) return A.t("autoplay.needPlayers");
        if (!A.ownsAutomation()) return A.t("autoplay.otherTab");
        if (A.autoplayRetryAt(config.id) > Date.now()) return A.t("autoplay.retrying");
        return A.t("autoplay.on", { count: A.num(count) });
    };
    A.queueSummary = () => {
        const enabled = A.store.data.queues.filter(queue => queue.enabled).length;
        if (!enabled) return A.t("queue.noneActive");
        if (!A.ownsAutomation()) return A.t("autoplay.otherTab");
        const games = A.liveMatches().filter(match => A.queueIdFor(match.record)).length;
        return A.t("queue.summary", { count: A.num(enabled), games: A.num(games) });
    };
    A.verifyAutoplayPlan = plan => {
        const config = A.queueById(plan.queueId);
        if (!config?.enabled) A.fail("autoplay.configError");
        const allowed = new Set(A.autoplayPlayers(config).map(player => player.id));
        const mode = config.rotation.length ? config.rotation.includes(plan.arenaId) && A.isOfficialControl(plan.arenaId, plan.control) :
            plan.arenaId === config.arenaId && A.same(plan.control, A.autoplayControl(config));
        if (!allowed.has(plan.white.playerId) || !allowed.has(plan.black.playerId) ||
            !mode || plan.rated !== config.rated || plan.initialFen !== A.startFen) A.fail("autoplay.configError");
        for (const side of [plan.white, plan.black]) {
            if (!A.same(side, A.snapshot(A.playerById(side.playerId)))) A.fail("autoplay.configError");
        }
    };

    function emptyStats() { return { games: 0, ratedGames: 0, players: new Set(), controls: new Map() }; }
    function historiesFor(matches) {
        const activity = new Map(), queues = new Map();
        const byArena = new Map(A.ratedArenas.map(arena => [arena, { activity, form: new Map(), meetings: new Map() }]));
        for (const match of [...matches].sort(A.byFinish)) {
            if (match.imported || !match.endedAt || A.isSelfPlay(match.white, match.black)) continue;
            const at = Date.parse(match.endedAt);
            const a = match.white.playerId, b = match.black.playerId;
            if (a) activity.set(a, at);
            if (b) activity.set(b, at);
            if (match.status !== "finished" || !byArena.has(match.arenaId)) continue;
            const { form, meetings } = byArena.get(match.arenaId);
            for (const [id, other, color] of [[a, b, "w"], [b, a, "b"]]) {
                if (!id) continue;
                const line = form.get(id) || { balance: 0, games: 0 };
                line.balance += color === "w" ? 1 : -1;
                line.games++;
                line.lastColor = color;
                line.lastOpponent = other;
                form.set(id, line);
            }
            if (a && b) {
                const key = pairingKey(a, b);
                meetings.set(key, (meetings.get(key) || 0) + 1);
            }
            const queueId = A.queueIdFor(match);
            if (!queueId) continue;
            if (!queues.has(queueId)) queues.set(queueId, new Map());
            const records = queues.get(queueId);
            if (!records.has(match.arenaId)) records.set(match.arenaId, emptyStats());
            const row = records.get(match.arenaId);
            row.games++;
            const tempo = match.control.id;
            row.controls.set(tempo, (row.controls.get(tempo) || 0) + 1);
            if (A.ratedFinish(match)) {
                row.ratedGames++;
                row.players.add(a);
                row.players.add(b);
            }
        }
        return { byArena, queues };
    }
    A.autoplayHistory = (matches, arenaId) => historiesFor(matches).byArena.get(arenaId);
    const histories = new WeakMap();
    function history() {
        const { matches } = A.store.data;
        if (!histories.has(matches)) histories.set(matches, historiesFor(matches));
        return histories.get(matches);
    }
    A.openPlayHistory = arenaId => history().byArena.get(arenaId);
    A.queueArenaStats = config => {
        const played = history().queues.get(config.id) || new Map();
        return [...new Set([...A.queueArenas(config), ...played.keys()])].map(arenaId =>
            ({ arenaId, ...(played.get(arenaId) || emptyStats()) }));
    };
    A.nextQueueMode = (config, active, saved) => {
        if (!config.rotation?.length) return { arenaId: config.arenaId, control: A.autoplayControl(config) };
        const statsByArena = saved || A.queueArenaStats(config);
        const games = active.filter(match => A.queueIdFor(match) === config.id);
        const arenas = config.rotation.map(arenaId => {
            const stats = statsByArena.find(row => row.arenaId === arenaId) || emptyStats();
            const playing = games.filter(match => match.arenaId === arenaId);
            return { arenaId, stats, playing, count: stats.games + playing.length };
        });
        arenas.sort((a, b) => a.count - b.count || a.stats.players.size - b.stats.players.size);
        const { arenaId, stats, playing } = arenas[0];
        const used = new Map(stats.controls);
        for (const game of playing) used.set(game.control.id, (used.get(game.control.id) || 0) + 1);
        const control = A.arenas[arenaId].controls.reduce((least, candidate) =>
            (used.get(candidate.id) || 0) < (used.get(least.id) || 0) ? candidate : least);
        return { arenaId, control };
    };
    A.autoplayPresence = config => {
        const liveByPlayer = new Map();
        for (const match of A.liveMatches()) {
            for (const side of [match.record.white, match.record.black]) liveByPlayer.set(side.playerId, match.record.id);
        }
        const now = Date.now(), activity = A.openPlayHistory(config.arenaId).activity, owners = A.ownsAutomation();
        return A.autoplayPlayers(config).map(player => {
            const game = liveByPlayer.get(player.id), until = (activity.get(player.id) || 0) + config.rest * 1000;
            const state = game ? "playing" : !config.enabled ? "paused" : !owners ? "external" : until > now ? "resting" : "waiting";
            return { player, game, state };
        });
    };

    A.autoplayPair = (players, busy, history, ratings, restMs, now, preferUnrated = false) => {
        const { activity, form, meetings } = history;
        const queue = players.filter(player => !busy.has(player.id)).map(player => ({
            player, at: activity.get(player.id) || 0, rating: ratings.get(profileKey(player))?.current ?? 1500,
            known: ratings.has(profileKey(player)),
            form: form.get(player.id) || { balance: 0, games: 0 }
        })).sort((a, b) => a.at - b.at || a.form.games - b.form.games || a.player.id.localeCompare(b.player.id));
        if (queue.length < 2) return { pair: null, waitUntil: null };
        if (queue[1].at + restMs > now) return { pair: null, waitUntil: queue[1].at + restMs };
        const eligible = queue.filter(row => row.at + restMs <= now);
        const unranked = preferUnrated && eligible.find(row => !row.known);
        const first = unranked || eligible[0];
        const gap = row => Math.abs(first.rating - row.rating);
        const repeated = row => Number(first.form.lastOpponent === row.player.id || row.form.lastOpponent === first.player.id);
        const played = row => meetings.get(pairingKey(first.player.id, row.player.id)) || 0;
        const compare = (a, b) => repeated(a) - repeated(b) ||
            (preferUnrated ? Number(a.known) - Number(b.known) : 0) ||
            Number(gap(a) > 200) - Number(gap(b) > 200) ||
            played(a) - played(b) || gap(a) - gap(b) || a.at - b.at || a.player.id.localeCompare(b.player.id);
        let second;
        for (const row of eligible) {
            if (row !== first && (!second || compare(row, second) < 0)) second = row;
        }
        const difference = first.form.balance - second.form.balance;
        const whiteFirst = difference ? difference < 0 : first.form.lastColor === "b" ||
            (first.form.lastColor !== "w" && second.form.lastColor !== "b");
        return { pair: whiteFirst ? [first.player, second.player] : [second.player, first.player], waitUntil: null };
    };
})(Arena);
