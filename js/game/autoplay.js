(function (A) {
    "use strict";
    A.gameSource = (record) => (record.event ? "tournament" : record.source === "autoplay" ? "autoplay" : "manual");
    A.targetState = (match) =>
        match.source !== "autoplay" ? "na" : match.target50 == null ? "unknown" : match.target50 ? "on" : "off";
    A.targetNote = (match) => (match.source === "autoplay" ? " · " + A.label("target." + A.targetState(match)) : "");
    A.queueIdFor = (record) => (record.source === "autoplay" ? record.queueId || A.legacyQueueId : null);
    A.queueById = (id) => A.store.data.queues.find((queue) => queue.id === id);
    A.queueName = (queue) => queue?.name || A.t("queue.defaultName");
    const profileKey = (player) => player.id + "/" + player.revision;
    const pairingKey = (a, b) => [a, b].sort().join("/");
    const compatible = new WeakMap();
    A.autoplayPlayers = (config, players = A.store.data.players) => {
        let entry = compatible.get(players);
        if (!entry || entry.engine !== A.engineInfo) {
            const list = players.filter(
                (player) => !player.archived && A.same(player.engine, A.effectiveEngine(player.engine))
            );
            entry = { engine: A.engineInfo, list, byId: new Map(list.map((player) => [player.id, player])) };
            compatible.set(players, entry);
        }
        return config.playerIds ? config.playerIds.map((id) => entry.byId.get(id)).filter(Boolean) : entry.list;
    };
    A.autoplayControl = (config) => A.arenas[config.arenaId].controls.find((row) => row.id === config.tempo);
    A.queueArenas = (config) => (config.rotation?.length ? config.rotation : [config.arenaId]);
    A.queueModeLabel = (config) =>
        config.rotation?.length
            ? A.t("queue.mixedCount", { count: A.num(config.rotation.length) })
            : A.arenaName(config.arenaId) + " · " + A.controlLabel(A.autoplayControl(config));
    A.queuePlayed = (config) => A.queueArenaStats(config).reduce((n, row) => n + row.games, 0);
    A.autoplayStatus = (config) => {
        if (config.pauseReason) return A.t("tournament.pauseReason." + config.pauseReason);
        if (config.goal && A.queuePlayed(config) >= config.goal) return A.t("sim.reached");
        if (!config.enabled) return A.t("autoplay.off");
        const count = A.autoplayPlayers(config).length;
        if (count < 2) return A.t("autoplay.needPlayers");
        if (!A.ownsAutomation()) return A.t("autoplay.otherTab");
        if (A.autoplayRetryAt(config.id) > Date.now()) return A.t("autoplay.retrying");
        const gap = A.queueWindows.get(config.id);
        if (gap != null) return A.t("club.wait", { gap: A.num(gap) });
        return A.t("autoplay.on", { count: A.num(count) });
    };
    A.queueSummary = () => {
        const enabled = A.store.data.queues.filter((queue) => queue.enabled).length;
        if (!enabled) return A.t("queue.noneActive");
        if (!A.ownsAutomation()) return A.t("autoplay.otherTab");
        const games = A.liveMatches().filter((match) => A.queueIdFor(match.record)).length;
        return A.t("queue.summary", { count: A.num(enabled), games: A.num(games) });
    };
    // Use the entire queue, including busy players. Never split equal ratings by player ID.
    function bands(sorted) {
        const n = sorted.length,
            size = Math.max(1, Math.floor(n / 4));
        const low = sorted[size - 1]?.rating,
            high = sorted[n - size]?.rating;
        if (n < 3) return () => 0;
        if (low === high) {
            const min = sorted[0].rating,
                max = sorted[n - 1].rating;
            return (elo) => (min === max ? 0 : elo === min ? -1 : elo === max ? 1 : 0);
        }
        return (elo) => (elo <= low ? -1 : elo >= high ? 1 : 0);
    }
    const ceiling = (options) => (options.target50 ? Math.min(options.maximum, 100) : options.maximum);
    A.verifyAutoplayPlan = (plan) => {
        const config = A.queueById(plan.queueId);
        if (!config?.enabled) A.fail("autoplay.configError");
        const allowed = new Set(A.autoplayPlayers(config).map((player) => player.id));
        const mode = config.rotation.length
            ? config.rotation.includes(plan.arenaId) && A.isOfficialControl(plan.arenaId, plan.control)
            : plan.arenaId === config.arenaId && A.same(plan.control, A.autoplayControl(config));
        if (config.matchmaking?.byElo) {
            const pool = A.store.ratings.pools[plan.arenaId];
            const elo = (side) => pool.get(A.ratingKey(side))?.current ?? 1500;
            const w = elo(plan.white),
                b = elo(plan.black);
            if (Math.abs(w - b) > ceiling(config.matchmaking)) A.fail("autoplay.configError");
            if (config.matchmaking.target50) {
                const band = ratingIndex(A.autoplayPlayers(config), pool).band;
                if (band(w) * band(b) === -1) A.fail("autoplay.configError");
            }
        }
        if (
            !allowed.has(plan.white.playerId) ||
            !allowed.has(plan.black.playerId) ||
            !mode ||
            plan.rated !== config.rated ||
            plan.initialFen !== A.startFen
        )
            A.fail("autoplay.configError");
        for (const side of [plan.white, plan.black]) {
            if (!A.same(side, A.snapshot(A.playerById(side.playerId)))) A.fail("autoplay.configError");
        }
    };

    function emptyStats() {
        return { games: 0, ratedGames: 0, players: new Set(), controls: new Map() };
    }
    function historiesFor(matches, previous) {
        const activity = previous?.activity || new Map(),
            queues = previous?.queues || new Map();
        const byArena =
            previous?.byArena ||
            new Map(
                A.ratedArenas.map((arena) => [
                    arena,
                    { activity, form: new Map(), recent: new Map(), meetings: new Map() },
                ])
            );
        const ordered = previous ? matches : A.chronological(matches);
        for (const match of ordered) {
            if (match.imported || !match.endedAt || A.isSelfPlay(match.white, match.black)) continue;
            const at = Date.parse(match.endedAt);
            const a = match.white.playerId,
                b = match.black.playerId;
            if (a) activity.set(a, at);
            if (b) activity.set(b, at);
            if (match.status !== "finished" || !byArena.has(match.arenaId)) continue;
            const { form, meetings, recent } = byArena.get(match.arenaId);
            for (const [id, other, color] of [
                [a, b, "w"],
                [b, a, "b"],
            ]) {
                if (!id) continue;
                const line = form.get(id) || { balance: 0, games: 0 };
                line.balance += color === "w" ? 1 : -1;
                line.games++;
                line.lastColor = color;
                line.lastOpponent = other;
                form.set(id, line);
                if (match.source === "autoplay") {
                    const key = A.ratingKey(color === "w" ? match.white : match.black);
                    const scores = recent.get(key) || [];
                    scores.push(match.result === "1/2-1/2" ? 0.5 : Number(match.result === A.win(color)));
                    if (scores.length > 20) scores.shift();
                    recent.set(key, scores);
                }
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
        return { byArena, queues, activity, last: ordered.at(-1) };
    }
    A.autoplayHistory = (matches, arenaId) => historiesFor(matches).byArena.get(arenaId);
    const histories = new WeakMap();
    A.extendAutoplayHistory = (before, after) => {
        const prior = histories.get(before),
            last = after.at(-1);
        if (!prior || (prior.last && A.byFinish(prior.last, last) > 0)) return;
        histories.delete(before);
        histories.set(after, historiesFor([last], prior));
    };
    function history() {
        const { matches } = A.store.data;
        if (!histories.has(matches)) histories.set(matches, historiesFor(matches));
        return histories.get(matches);
    }
    A.openPlayHistory = (arenaId) => history().byArena.get(arenaId);
    A.queueArenaStats = (config) => {
        const played = history().queues.get(config.id) || new Map();
        return [...new Set([...A.queueArenas(config), ...played.keys()])].map((arenaId) => ({
            arenaId,
            ...(played.get(arenaId) || emptyStats()),
        }));
    };
    A.nextQueueMode = (config, active, saved) => {
        if (!config.rotation?.length) return { arenaId: config.arenaId, control: A.autoplayControl(config) };
        const statsByArena = saved || A.queueArenaStats(config);
        const games = active.filter((match) => A.queueIdFor(match) === config.id);
        const arenas = config.rotation.map((arenaId) => {
            const stats = statsByArena.find((row) => row.arenaId === arenaId) || emptyStats();
            const playing = games.filter((match) => match.arenaId === arenaId);
            return {
                arenaId,
                stats,
                playing,
                count: (stats.games + playing.length) / (config.weights?.[arenaId] || 1),
            };
        });
        arenas.sort((a, b) => a.count - b.count || a.stats.players.size - b.stats.players.size);
        const { arenaId, stats, playing } = arenas[0];
        const used = new Map(stats.controls);
        for (const game of playing) used.set(game.control.id, (used.get(game.control.id) || 0) + 1);
        const control = A.arenas[arenaId].controls.reduce((least, candidate) =>
            (used.get(candidate.id) || 0) < (used.get(least.id) || 0) ? candidate : least
        );
        return { arenaId, control };
    };
    A.autoplayPresence = (config) => {
        const liveByPlayer = new Map();
        for (const match of A.liveMatches()) {
            for (const side of [match.record.white, match.record.black])
                liveByPlayer.set(side.playerId, match.record.id);
        }
        const now = Date.now(),
            activity = A.openPlayHistory(config.arenaId).activity,
            owners = A.ownsAutomation();
        return A.autoplayPlayers(config).map((player) => {
            const game = liveByPlayer.get(player.id),
                until = (activity.get(player.id) || 0) + config.rest * 1000;
            const state = game
                ? "playing"
                : !config.enabled
                  ? "paused"
                  : !owners
                    ? "external"
                    : until > now
                      ? "resting"
                      : "waiting";
            return { player, game, state };
        });
    };

    // Four neutral results temper short streaks. Positive form seeks stronger opponents.
    A.formOffset = (scores) =>
        !scores || scores.length < 5
            ? 0
            : (80 * scores.reduce((sum, score) => sum + score - 0.5, 0)) / (scores.length + 4);
    const indexes = new WeakMap(),
        waiting = new Map();
    A.pairingInfo = new WeakMap();
    A.queueWindows = new Map();
    A.clearQueueWindows = () => {
        waiting.clear();
        A.queueWindows.clear();
    };
    function ratingIndex(players, ratings) {
        let index = indexes.get(ratings);
        if (!index || index.players !== players || index.version !== ratings.version) {
            const sorted = players
                .map((player) => {
                    const entry = ratings.get(profileKey(player));
                    return { player, rating: entry?.current ?? 1500, rookie: !entry || entry.ratedGames < 10 };
                })
                .sort((a, b) => a.rating - b.rating);
            index = { sorted, players, band: bands(sorted), version: ratings.version };
            indexes.set(ratings, index);
        }
        return index;
    }
    A.queuePairs = (players, busy, history, ratings, restMs, now, options = A.matchDefaults, key = "", limit = 1) => {
        const index = ratingIndex(players, ratings),
            maximum = ceiling(options);
        const { activity, form, meetings } = history;
        const starts = waiting.get(key) || new Map();
        if (key) waiting.set(key, starts);
        const rows = [],
            pairs = [],
            used = new Set();
        let wake = Infinity,
            widest = 0;
        for (const entry of index.sorted) {
            const id = entry.player.id,
                at = activity.get(id) || 0;
            if (busy.has(id) || at + restMs > now) {
                starts.delete(id);
                if (!busy.has(id)) wake = Math.min(wake, at + restMs);
                continue;
            }
            const start = Math.max(starts.get(id) ?? now, at + restMs);
            starts.set(id, start);
            let range = options.byElo ? Math.min(options.initial, maximum) : Infinity;
            if (options.byElo && options.expand) {
                for (const time of [10000, 30000, 60000, 120000]) {
                    if (range >= maximum) break;
                    if (now < start + time) {
                        wake = Math.min(wake, start + time);
                        break;
                    }
                    range = time === 120000 ? maximum : Math.min(maximum, range + 50);
                }
            }
            widest = Math.max(widest, range);
            const offset = options.target50 ? A.formOffset(history.recent?.get(profileKey(entry.player))) : 0;
            rows.push({
                ...entry,
                offset,
                at,
                start,
                range,
                index: rows.length,
                form: form.get(id) || { balance: 0, games: 0 },
            });
        }
        const ordered = [...rows].sort(
            (a, b) =>
                a.start - b.start ||
                a.at - b.at ||
                (options.newcomers && Number(b.rookie) - Number(a.rookie)) ||
                a.form.games - b.form.games ||
                a.player.id.localeCompare(b.player.id)
        );
        for (const first of ordered) {
            if (used.has(first)) continue;
            let second,
                best = Infinity;
            for (const direction of [-1, 1]) {
                for (let i = first.index + direction; rows[i]; i += direction) {
                    const row = rows[i],
                        gap = Math.abs(row.rating - first.rating);
                    if (gap > first.range) break;
                    if (used.has(row)) continue;
                    if (options.target50 && index.band(first.rating) * index.band(row.rating) === -1) continue;
                    const repeated =
                        first.form.lastOpponent === row.player.id || row.form.lastOpponent === first.player.id;
                    const played = meetings.get(pairingKey(first.player.id, row.player.id)) || 0;
                    const desired = A.clamp(first.offset - row.offset, -30, 30);
                    const distance = options.target50
                        ? Math.abs(row.rating - first.rating - desired)
                        : options.byElo
                          ? gap
                          : 0;
                    const cost = options.random
                        ? Math.random()
                        : distance +
                          (options.avoid ? Number(repeated) * 35 + Math.min(played, 10) * 2 : 0) +
                          (options.newcomers && row.rookie !== first.rookie ? 80 : 0);
                    if (cost < best) {
                        best = cost;
                        second = row;
                    }
                    if (!best) break;
                }
            }
            if (!second) continue;
            used.add(first);
            used.add(second);
            if (pairs.length === 0) {
                starts.delete(first.player.id);
                starts.delete(second.player.id);
            }
            const pair = assignColors(first, second, options.balance);
            A.pairingInfo.set(pair, {
                waitMs: Math.max(0, now - first.start),
                range: Number.isFinite(first.range) ? first.range : null,
            });
            pairs.push(pair);
            if (pairs.length >= limit) break;
        }
        if (key)
            A.queueWindows.set(
                key.split("/")[0],
                !pairs.length && rows.length && Number.isFinite(widest) ? widest : null
            );
        return { pairs, pair: pairs[0] || null, waitUntil: Number.isFinite(wake) ? wake : null };
    };
    A.autoplayPair = (players, busy, history, ratings, restMs, now, preferUnrated = false) =>
        A.queuePairs(players, busy, history, ratings, restMs, now, { ...A.matchDefaults, newcomers: preferUnrated });
    function assignColors(first, second, balance) {
        if (!balance) return [first.player, second.player];
        const difference = first.form.balance - second.form.balance;
        const whiteFirst = difference
            ? difference < 0
            : first.form.lastColor === "b" || (first.form.lastColor !== "w" && second.form.lastColor !== "b");
        return whiteFirst ? [first.player, second.player] : [second.player, first.player];
    }
})(Arena);
