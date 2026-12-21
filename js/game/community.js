(function (A) {
    "use strict";
    const styles = [
        "aggressive",
        "defensive",
        "gambit",
        "positional",
        "tactical",
        "king_hunter",
        "balanced",
        "simplifier",
    ];
    A.simStyles = A.archetypes;
    const day = 86400000;
    A.communityControl = () => A.arenas.unlimited.controls.find((c) => c.id === "depth4");
    A.librarySide = (side, key) =>
        side &&
        styles.includes(key) &&
        A.same(side.personality, A.presets[key]) &&
        A.same(side.engine, { ...A.defaults.engine, version: A.engineBuild });
    A.sampleFields = (sample) => {
        const { opening, totals } = A.lines[sample];
        const style = ({ samples, changes, lossesCp, loss }) => ({ samples, changes, lossesCp, loss });
        return { sample, opening, compact: true, styleTotals: { w: style(totals.w), b: style(totals.b) } };
    };
    A.originLabel = (m) => (m.sample != null ? "sim.library" : m.batch ? "sim.fresh" : "sim.live");
    A.originFilter = () =>
        A.field(
            "sim.origin",
            '<select name="origin">' +
                A.keyOption("", "common.all", "") +
                ["computed", "library", "fresh", "live"].map((k) => A.keyOption("sim." + k, "sim." + k, "")).join("") +
                "</select>"
        );
    A.matchesOrigin = (m, key) =>
        !key || (key === "sim.computed" ? m.sample == null && !m.imported : A.originLabel(m) === key);
    const iso = (ms) => new Date(ms).toISOString();
    const alias = [
        "Amber",
        "Ivory",
        "North",
        "Onyx",
        "Silver",
        "Royal",
        "Iron",
        "Pine",
        "Red",
        "White",
        "Blue",
        "Grey",
        "Jade",
        "Black",
        "Gold",
        "Green",
    ];
    const piece = [
        "Fox",
        "Rook",
        "Knight",
        "Bishop",
        "Pawn",
        "Lynx",
        "Owl",
        "Bear",
        "Wolf",
        "Hawk",
        "King",
        "Queen",
        "Gale",
        "Oak",
        "Lake",
        "Hill",
    ];
    const names = {
        classic: [alias, piece],
        chess: [
            "Quiet Open Deep Sharp Wild Dark Royal Endgame Tempo Hidden Rapid Lone Bold Calm Swift Silent",
            "Knight Gambit Rook Bishop Pawn Fork Mate Castle File Rank Zugzwang Pin Check Trap Queen King",
        ],
        cosmic: [
            "Solar Nova Night Lunar Astro Orion Vega Polar Comet Star Red Ion Pulsar Neon Deep Blue",
            "Orbit Sky Dust Ray Void Flare Eclipse Meteor Wave Planet Sun Moon Nebula Cross Wind Light",
        ],
        forest: [
            "Moss Pine Lake Fern River Amber Snow Autumn Night Stone Storm Frost Cedar Ash Rain Dawn",
            "Lynx Owl Fox Wren Wolf Hawk Oak Elk Bear Hare Raven Otter Finch Robin Badger Deer",
        ],
    };
    A.nickOptions = () => ["random", ...Object.keys(names)].map((k) => A.keyOption(k, "nick." + k, "random")).join("");
    A.nickName = (preset, seed, index) => {
        const id = (Math.floor(A.seeded(seed, "nick") * 65536) + index * 40503) % 65536;
        const key = preset === "random" ? Object.keys(names)[id % 4] : preset;
        const [left, right] = names[key] || names.classic;
        const n = preset === "random" ? id >> 2 : id;
        const word = (words, i) => (Array.isArray(words) ? words[i] : words.split(" ")[i]);
        return word(left, n % 16) + word(right, (n >> 4) % 16) + (n >> 8 || "");
    };
    A.cupCount = (size, format) =>
        format === "swiss"
            ? Math.floor(size / 2) * Math.min(5, A.swissRoundLimit(size))
            : ((size * (size - 1)) / 2) * (format === "return" ? 2 : 1);
    function player(i, when, options, seed) {
        const name =
            options.names?.[i] ||
            (options.prefix ? options.prefix + " " + (i + 1) : A.nickName(options.nick || "random", seed, i));
        const available = options.fresh ? A.simStyles : styles;
        let style =
            options.style && options.style !== "mixed" ? options.style : available[(i + (i >> 4)) % available.length];
        if (style === "weighted") {
            let at = A.seeded(seed, "style" + i) * options.mix.slice(0, available.length).reduce((a, b) => a + b, 0);
            style = available[options.mix.findIndex((w) => (at -= w) < 0)];
        }
        const custom = A.store.data.presets?.find((x) => "user:" + x.id === style);
        const engine = options.distribution ? A.drawEngine(options.distribution, seed, i) : {};
        const p = A.makePlayer(name, custom ? "custom" : style, engine);
        if (options.fresh && options.randomTemper && !custom && style !== "perfect") {
            const identity = A.identity(p.personality);
            const pick = Math.floor(A.seeded(seed, "focus" + i) * A.specialties.length);
            Object.assign(p.personality, identity, {
                focus: [...new Set([...identity.focus, A.specialties[pick]])].slice(0, 2),
                intensity: 55 + Math.floor(A.seeded(seed, "intensity" + i) * 46),
            });
        }
        if (options.growth) p.growth = options.growth;
        if (options.fresh && [100, 500, 1000].includes(options.startXP) && style !== "perfect")
            p.career = A.startCareer(options.startXP * 100);
        if (options.category) p.category = options.category;
        if (custom) p.personality = A.clone(custom.personality);
        p.createdAt = p.updatedAt = iso(when);
        p.avatar =
            A.avatars[
                options.randomLook
                    ? Math.floor(A.seeded(seed, "avatar" + i) * A.avatars.length)
                    : (i * 7) % A.avatars.length
            ];
        p.color =
            A.profileColors[
                options.randomLook
                    ? Math.floor(A.seeded(seed, "color" + i) * A.profileColors.length)
                    : (i * 5) % A.profileColors.length
            ];
        return A.checkedPlayer(p);
    }
    function libraryMatch(white, black, cursors) {
        const pair = styles.indexOf(white.personality.preset) + 8 * styles.indexOf(black.personality.preset);
        const sample = pair + 64 * (cursors[pair]++ % (A.lines.length / 64));
        const { result, termination, length } = A.lines[sample];
        return { ...A.sampleFields(sample), seed: "arena-" + sample, result, termination, moves: { length } };
    }
    // Each timed game runs its own clock, independent of other workers.
    async function play(engine, white, black, signal, control, seed, detail, fast, players, settings) {
        const minds = A.minds(white, black, players, settings, fast);
        const clock = new A.ChessClock(control);
        const game = new Chess(),
            positions = new Map([[A.positionKey(game), 1]]);
        const moves = [],
            history = [];
        const profiles = A.searchProfiles(white, black),
            reset = !A.same(profiles.w, profiles.b);
        const runtime = { threads: 1, backend: "portable", hashMB: profiles.w.hashMB };
        await engine.configure(profiles.w, 1, true);
        for (let ply = 0; ply < A.maxPlies; ply++) {
            signal.throwIfAborted();
            const side = game.turn() === "w" ? white : black;

            const color = game.turn();
            const legal = game.moves().length;
            const multiPV = A.searchWidth(side.engine, minds[color], game, legal);
            await engine.configure({ ...profiles[color], multiPV }, 1, !!(reset && ply));
            const request = A.goCommand(
                control,
                clock,
                clock.snapshot(),
                side.engine,
                color,
                ply,
                legal,
                fast,
                minds[color]
            );
            clock.start(color);
            const analysis = await engine.analyze({
                position: "position startpos" + (ply ? " moves " + history.join(" ") : ""),
                ...request,
                generation: ply,
                expected: Math.min(multiPV, legal),
                timeout: 120000,
            });
            const why = A.selectMove(game, analysis, side.personality, seed, ply, positions, side.engine, minds[color]);
            const { used, flagged } = clock.stop(undefined, true);
            if (flagged)
                return {
                    batch: true,
                    evolution: A.recordEvolution(minds, fast),
                    seed,
                    runtime,
                    ...A.flagResult(game, color),
                    moves,
                    finalClocks: clock.snapshot(),
                };
            const move = why && A.playUci(game, why.uci);
            if (!move) A.fail("error.move");
            history.push(why.uci);
            moves.push({
                uci: why.uci,
                san: move.san,
                color: move.color,
                why,
                ...(detail === "full" ? { info: analysis.info, variations: analysis.rows } : {}),
                analysisMs: used,
                clocks: clock.snapshot(),
            });
            const key = A.positionKey(game),
                n = (positions.get(key) || 0) + 1;
            positions.set(key, n);
            const end = A.endedPosition(game, n);
            if (end) {
                const styleTotals = A.compactStyles({ moves });
                const record = {
                    batch: true,
                    evolution: A.recordEvolution(minds, fast),
                    seed,
                    runtime,
                    ...end,
                    moves,
                    finalClocks: clock.snapshot(),
                };
                if (detail !== "full") {
                    record.compact = true;
                    if (detail === "standard") record.styleTotals = styleTotals;
                    for (const move of moves) move.why = A.shortWhy(move.why);
                }
                return record;
            }
        }
        A.fail("error.move");
    }
    const busy = (db) =>
        db.queues.some((q) => q.enabled) ||
        db.tournaments.some((t) => t.phase === "running") ||
        A.currentMatches().some((m) => m.live || m.saving) ||
        A.reviewActive();
    A.communityBusy = busy;
    A.drawEngine = (spec, seed, i) => {
        const { engine, mode, low, high, weights } = spec;
        if (mode === "fixed") return engine;
        const roll = A.seeded(seed, "strength/" + i);
        if (mode === "weighted") {
            let at = roll * weights.reduce((a, b) => a + b, 0);
            const index = weights.findIndex((w) => (at -= w) < 0);
            return { ...engine, strengthMode: "skill", skillLevel: [1, 4, 8, 12, 16, 19, 20][index] };
        }
        const u = mode === "bell" ? (roll + A.seeded(seed, "other/" + i)) / 2 : roll;
        const value = low + Math.floor(u * (high - low + 1));
        return mode === "elo"
            ? { ...engine, strengthMode: "elo", targetElo: value }
            : { ...engine, strengthMode: "skill", skillLevel: value };
    };
    A.workerCount = (mode, players) =>
        Math.min(
            Math.floor(players / 2),
            A.tableLimit(),
            mode === "eco" ? 1 : mode === "fast" ? 8 : Math.max(1, Math.floor(A.hardware.automatic / 2))
        );
    // A monotone calendar maps each completed fixture to one unique interval.
    function calendar(start, end, games, { calendar: pattern, fromHour, toHour }) {
        const uniform = (i) => Math.floor(start + ((end - start) * i) / games);
        if (!pattern || pattern === "flat") return uniform;
        const hours = [0];
        for (let at = start; at < end; at += 3600000) {
            const d = new Date(at);
            const busy =
                pattern === "hours"
                    ? d.getHours() >= fromHour && d.getHours() < toHour
                    : pattern === "evening"
                      ? d.getHours() >= 17 && d.getHours() < 23
                      : pattern === "season"
                        ? d.getDate() <= 7
                        : [0, 6].includes(d.getDay());
            hours.push(hours.at(-1) + (busy ? 4 : 1) * Math.min(1, (end - at) / 3600000));
        }
        return (i) => {
            if (i === games) return end;
            const x = (hours.at(-1) * i) / games;
            let l = 0,
                r = hours.length - 1;
            while (l + 1 < r) {
                const mid = (l + r) >> 1;
                if (hours[mid] <= x) l = mid;
                else r = mid;
            }
            const fraction = (x - hours[l]) / (hours[r] - hours[l]);
            return Math.floor(start + l * 3600000 + fraction * Math.min(3600000, end - start - l * 3600000));
        };
    }
    function remember(history, m) {
        const { white, black } = m,
            key = [white.playerId, black.playerId].sort().join("/");
        history.meetings.set(key, (history.meetings.get(key) || 0) + 1);
        for (const [a, b, color] of [
            [white, black, "w"],
            [black, white, "b"],
        ]) {
            const prev = history.form.get(a.playerId) || { games: 0, balance: 0 };
            history.form.set(a.playerId, {
                games: prev.games + 1,
                balance: prev.balance + (color === "w" ? 1 : -1),
                lastOpponent: b.playerId,
                lastColor: color,
            });
            history.activity.set(a.playerId, Date.parse(m.endedAt));
            if (!m.source) continue;
            const k = A.ratingKey(a),
                scores = history.recent.get(k) || [];
            scores.push(m.result === "1/2-1/2" ? 0.5 : Number(m.result === A.win(color)));
            if (scores.length > 20) scores.shift();
            history.recent.set(k, scores);
        }
    }
    A.buildCommunity = async (options, progress, signal, save, resume) => {
        const { players, games, days, cups, queues, size, live = false, fresh = false, useRoster = false } = options;
        const db = A.store.data;
        signal.throwIfAborted();
        if (A.store.issue || busy(db)) A.fail("sim.busy");
        const base =
            resume?.base ||
            Object.fromEntries(["players", "matches", "queues", "tournaments"].map((k) => [k, db[k].length]));
        const liveOnly = options.liveOnly,
            cupGames = A.cupCount(size, options.format),
            ordinary = games - cups * cupGames;
        if (
            !A.integer(games, 1, 50000) ||
            !A.integer(days, 1, 3650) ||
            !A.integer(players, 2, 1024) ||
            !A.integer(cups, 0, 100) ||
            !A.integer(queues, 1, 32) ||
            !A.integer(size, 2, 32) ||
            base.queues + queues > A.maxQueues ||
            base.tournaments + cups > 1000 ||
            base.matches + games > 50000 ||
            ordinary < queues
        )
            A.fail("sim.bounds");
        const source = options.source || (useRoster ? "active" : "new");
        if (!["new", "active", "copy", "mix"].includes(source)) A.fail("sim.bounds");
        const end = resume?.end ?? Date.now() - 1,
            seed = resume?.seed || A.id();
        const last = db.matches.reduce((at, m) => Math.max(at, Date.parse(m.endedAt || m.startedAt)), 0);
        const start = resume?.start ?? Math.max(end - days * day, last + 1);
        if (!liveOnly && end - start < games * 8) A.fail("sim.period");
        // The first checkpoint appends only new profiles. Resume from that exact
        // slice, even if the main club has since been edited or removed.
        const active = db.players.slice(0, base.players).filter((p) => !p.archived);
        const includeActive = source === "active" || source === "mix";
        const added = resume ? db.players.slice(base.players) : [];
        if (!resume && source !== "active") {
            const count = players - (includeActive ? active.length : 0);
            if (count < 1 || base.players + count > 4000) A.fail("sim.bounds");
            const names = new Set(db.players.map((p) => p.name.toLowerCase()));
            if (source === "copy" && options.copies?.length !== count) A.fail("sim.pick");
            for (let i = 0; i < count; i++) {
                const row =
                    source === "copy"
                        ? A.checkedPlayer({
                              ...options.copies[i],
                              career: null,
                              id: A.id(),
                              revision: 1,
                              revisions: [],
                              category: "other",
                              archived: false,
                              createdAt: iso(start),
                              updatedAt: iso(start),
                          })
                        : player(i, start, options, seed);
                const name = row.name;
                for (let n = 2; names.has(row.name.toLowerCase()); n++) {
                    const suffix = " (" + n + ")";
                    row.name = name.slice(0, 48 - suffix.length) + suffix;
                }
                names.add(row.name.toLowerCase());
                added.push(row);
            }
        }
        const roster = includeActive ? active.concat(added) : added;
        if (options.source && roster.length !== players) A.fail("sim.bounds");
        if (roster.length < 2 * queues || roster.length > 1024 || (cups && size > roster.length)) A.fail("sim.bounds");
        if (!fresh && roster.some((p) => !A.librarySide(p, p.personality.preset))) A.fail("sim.custom");
        const arenaId = "unlimited",
            control = A.arenas.unlimited.controls.find((c) => c.id === ((fresh && options.tempo) || "depth4"));
        if (control?.id === "depth80" && roster.some((p) => p.engine.searchMode === "clock")) A.fail("sim.manualLimit");
        if (!control) A.fail("error.limit");
        const training = roster.map((p) => ({ ...p, career: p.career ? A.clone(p.career) : undefined }));
        const sides = new Map(roster.map((p) => [p.id, A.snapshot(p)]));
        const ratings = A.getRatingIndex(db.matches);
        const rotation = fresh && options.rotation?.length ? options.rotation : [];
        const modes = rotation.flatMap((id) => Array(options.weights?.[id] ?? 1).fill(id));
        if (rotation.length && !modes.length) A.fail("dist.invalid");
        function mode(index) {
            if (!modes.length) return { arenaId, control };
            const id = modes[index % modes.length],
                choices = A.arenas[id].controls;
            return {
                arenaId: id,
                control: id === "unlimited" ? control : choices[Math.floor(index / modes.length) % choices.length],
            };
        }
        let pool = ratings.pools[arenaId];
        const elo = (side) => pool.get(A.ratingKey(side))?.current ?? 1500;
        const cursors =
            resume?.cursors.slice() ||
            Array.from({ length: 64 }, (_, i) => Math.floor(A.seeded(seed, i + "") * (A.lines.length / 64)));
        const tournaments = db.tournaments.slice(base.tournaments).map((t) => ({ ...t }));
        const matches = [],
            groups = Array.from({ length: queues }, () => []);
        const byId = new Map(roster.map((p) => [p.id, p]));
        if (resume) db.queues.slice(base.queues).forEach((q, i) => (groups[i] = q.playerIds.map((id) => byId.get(id))));
        else A.shuffleRoster([...roster]).forEach((p, i) => groups[i % queues].push(p));
        const configs = resume
            ? db.queues.slice(base.queues)
            : groups.map((group, i) =>
                  A.checkedQueue({
                      ...A.defaults.queue,
                      id: A.id(),
                      arenaId,
                      tempo: control.id,
                      name: "SIM · " + A.t("nav.queues") + " " + (base.queues + i + 1),
                      parallel: liveOnly ? A.autoTableLimit() : 1,
                      rest: 0,
                      enabled: live,
                      rotation,
                      weights: options.weights,
                      ...(liveOnly && !options.forever
                          ? { goal: Math.floor(ordinary / queues) + Number(i < ordinary % queues) }
                          : {}),
                      playerIds: group.map((p) => p.id),
                      matchmaking: { ...A.matchDefaults, initial: 250, ...options.matchmaking },
                  })
              );
        function tournament(t, at) {
            const selected = mode(t);
            pool = ratings.pools[selected.arenaId];
            const ranked = [...sides.values()].sort((a, b) => elo(b) - elo(a));
            const from = Math.floor(A.seeded(seed, "cup" + t) * (ranked.length - size + 1));
            const entrants = ranked.slice(from, from + size);
            return A.checkedTournament({
                id: A.id(),
                name: "SIM · " + A.t("nav.tournaments") + " " + (base.tournaments + t + 1),
                ...selected,
                format: options.format === "swiss" ? "swiss" : "round-robin",
                rounds: Math.min(5, A.swissRoundLimit(size)),
                createdAt: iso(at),
                legs: options.format === "return" ? 2 : 1,
                parallel: liveOnly ? A.autoTableLimit() : 1,
                roster: entrants,
                startRatings: entrants.map((s) => Math.round(elo(s))),
                rated: true,
                phase: liveOnly ? "running" : "paused",
                pauseReason: null,
                prize: { pool: 10000, split: "major" },
            });
        }
        if (liveOnly) {
            for (let t = 0; t < cups; t++) tournaments.push(tournament(t, Date.now()));
            const batch = { players: added, matches, tournaments, queues: configs };
            if (save) await save({ base, done: 0 }, batch);
            return batch;
        }
        const histories = new Map();
        function history(id) {
            if (!histories.has(id)) histories.set(id, A.autoplayHistory(db.matches, id));
            return histories.get(id);
        }
        const batches = groups.map(() => []);

        const instant = calendar(start, end, games, options);
        const detail = resume?.detail || db.settings?.detail || "standard";
        const width = fresh ? A.workerCount(options.power, roster.length) : 1;
        const engines = [],
            stop = () => engines.forEach((e) => e.close());
        const chunk = fresh ? (control.search.value >= 9 ? 6 : 20) : 960;
        let done = resume?.done || 0,
            next = 0,
            savedAt = performance.now();
        const { copies, names, pause, ...savedOptions } = options;
        const state = { options: savedOptions, base, seed, start, end, cursors, detail };
        if (fresh && includeActive)
            state.beforeTraining = resume?.beforeTraining || active.map((p) => [p.id, p.career || null]);
        async function checkpoint() {
            if (!save) return;
            signal.throwIfAborted();
            await save({ ...state, done }, { matches, queues: configs, tournaments, players: added, training });
            matches.length = 0;
            savedAt = performance.now();
        }
        async function wave(plans, resultsForCup) {
            signal.throwIfAborted();
            const results = await Promise.all(
                plans.map(({ white, black, control }, i) =>
                    fresh
                        ? play(
                              engines[i],
                              white,
                              black,
                              signal,
                              control,
                              seed + "-" + (done + i),
                              detail,
                              options.fast,
                              training,
                              db.settings
                          )
                        : libraryMatch(white, black, cursors)
                )
            );
            for (const [i, plan] of plans.entries()) {
                const record = {
                    schemaVersion: A.schemaVersion,
                    id: A.id(),
                    initialFen: A.startFen,
                    arenaId,
                    control,
                    status: "finished",
                    rated: true,
                    imported: false,
                    engineVersion: A.engineBuild,
                    finalClocks: { w: null, b: null },
                    startedAt: iso(instant(done)),
                    endedAt: iso(instant(done + 1) - 1),
                    ...plan,
                    ...results[i],
                };
                if (fresh && (!plan.event || db.settings?.evolutionMode !== "frozen"))
                    A.learn(training, db.settings, record);
                if (fresh && detail === "eco") for (const m of record.moves) m.why = null;
                matches.push(record);
                resultsForCup?.push(record);
                remember(history(record.arenaId), record);
                A.getRatingIndex([record], ratings);
                done++;
                if (plan.event?.fixture === cupGames - 1) tournaments.at(-1).phase = "finished";
            }
            if (fresh || performance.now() >= next || done === games) {
                progress(done, width);
                await new Promise((resolve) => setTimeout(resolve, 0));
                next = performance.now() + 50;
            }
            signal.throwIfAborted();
            if (
                done === games ||
                matches.length >= chunk ||
                performance.now() - savedAt >= 15000 ||
                options.pause?.()
            ) {
                await checkpoint();
                if (done < games && options.pause?.()) return false;
            }
            return true;
        }
        try {
            if (fresh) {
                signal.addEventListener("abort", stop, { once: true });
                for (let i = 0; i < width; i++) engines.push(new A.Stockfish(false));
                const infos = await Promise.all(engines.map((e) => e.init()));
                if (infos.some((info) => info.name !== A.engineBuild)) A.fail("error.engineResponse");
                if (roster.some((p) => !A.same(p.engine, A.effectiveEngine(p.engine)))) A.fail("error.updateEngine");
            }
            if (!resume) await checkpoint();
            if (options.pause?.()) return;
            for (let t = 0; t <= cups; t++) {
                const until = Math.round((ordinary * (t + 1)) / (cups + 1)) + t * cupGames;
                while (done < until) {
                    const plans = [],
                        used = new Set();
                    while (done + plans.length < until && plans.length < width) {
                        const j = (done + plans.length - t * cupGames) % queues,
                            config = configs[j];
                        const selected = mode(done + plans.length - t * cupGames);
                        pool = ratings.pools[selected.arenaId];
                        const batch = batches[j];
                        if (!batch.length)
                            batch.push(
                                ...A.queuePairs(
                                    groups[j],
                                    used,
                                    history(selected.arenaId),
                                    pool,
                                    0,
                                    instant(done),
                                    config.matchmaking,
                                    "",
                                    rotation.length || config.matchmaking.target50 ? 1 : 64
                                ).pairs
                            );
                        const pair = batch.pop();
                        if (!pair) {
                            if (plans.length) break;
                            if (matches.length) await checkpoint();
                            A.fail("sim.gap");
                        }
                        const [white, black] = pair.map((p) => {
                            used.add(p.id);
                            return sides.get(p.id);
                        });
                        plans.push({
                            ...selected,
                            white,
                            black,
                            source: "autoplay",
                            queueId: config.id,
                            target50: config.matchmaking.target50,
                        });
                    }
                    if (!(await wave(plans))) return;
                }
                if (t === cups || done >= until + cupGames) continue;
                batches.forEach((b) => (b.length = 0));
                if (!tournaments[t]) tournaments.push(tournament(t, instant(done)));
                const cup = tournaments[t];
                const results =
                    cup.format === "swiss" ? db.matches.filter((m) => m.event?.tournamentId === cup.id) : null;
                while (done < until + cupGames) {
                    const plans = [],
                        used = new Set();
                    const waiting = results && A.tournamentProgress(cup, results).waiting;
                    for (let fixture = done - until; fixture < cupGames && plans.length < width; fixture++) {
                        const row = waiting ? waiting[plans.length] : A.tournamentFixture(cup, fixture);
                        if (!row) break;
                        if (
                            db.settings?.evolutionMode === "round" &&
                            plans.length &&
                            !waiting &&
                            A.tournamentFixture(cup, plans[0].event.fixture).round !== row.round
                        )
                            break;
                        const { white, black } = row;
                        if (used.has(white.playerId) || used.has(black.playerId)) break;
                        used.add(white.playerId);
                        used.add(black.playerId);
                        plans.push({
                            white,
                            black,
                            arenaId: cup.arenaId,
                            control: cup.control,
                            event: { tournamentId: cup.id, fixture: row.index },
                        });
                    }
                    if (!plans.length) A.fail("sim.bounds");
                    if (!(await wave(plans, results))) return;
                }
            }
        } finally {
            signal.removeEventListener("abort", stop);
            stop();
        }
        return { players: training.slice(training.length - added.length), matches, tournaments, queues: configs };
    };
    async function locked(action) {
        if (!navigator.locks?.request) return action();
        return navigator.locks.request("SzachArena.sim.generator", { ifAvailable: true }, (lock) => {
            if (!lock) A.fail("sim.busy");
            return action();
        });
    }
    A.generateCommunity = (options, progress, signal) =>
        locked(async () => {
            const resume = A.store.data.pending;
            if ((options && resume) || (!options && !resume)) A.fail("error.conflict");
            const config = options || resume.options;
            let previous = resume;
            const initial = A.store.saved;
            const save = async (state, batch) => {
                signal.throwIfAborted();
                const { base, done } = state,
                    final = config.liveOnly || done === config.games;
                await A.store.transact("generation", (db) => {
                    signal.throwIfAborted();
                    if (
                        A.store.dirty ||
                        busy(db) ||
                        (!previous && A.store.saved !== initial) ||
                        db.pending?.seed !== previous?.seed ||
                        db.pending?.done !== previous?.done ||
                        db.matches.length !== base.matches + done - batch.matches.length
                    )
                        A.fail("error.conflict");
                    if (!previous) db.players.push(...batch.players);
                    if (config.fresh && batch.training) {
                        const updates = new Map(batch.training.map((p) => [p.id, p]));
                        for (const p of db.players) {
                            const trained = updates.get(p.id);
                            if (trained?.career) p.career = A.clone(trained.career);
                        }
                    }
                    db.queues = db.queues
                        .slice(0, base.queues)
                        .concat(batch.queues.map((q) => ({ ...q, enabled: final && !!config.live })));
                    db.tournaments = db.tournaments
                        .slice(0, base.tournaments)
                        .concat(batch.tournaments.map((t) => ({ ...t })));
                    db.matches = db.matches.concat(batch.matches);
                    db.pending = final ? null : A.clone(state);
                    return batch.matches;
                });
                if (A.store.dirty) A.fail(A.store.issue);
                previous = state;
            };
            return A.buildCommunity({ ...config, pause: () => A.pauseRequested }, progress, signal, save, resume);
        });
    A.finishCommunity = (discard) =>
        locked(async () => {
            const prior = A.store.data.pending;
            await A.store.transact("generation", (db) => {
                if (!prior || db.pending?.seed !== prior.seed || db.pending.done !== prior.done)
                    A.fail("error.conflict");
                if (discard && prior.beforeTraining) {
                    const priorCareers = new Map(prior.beforeTraining);
                    for (const p of db.players)
                        if (priorCareers.has(p.id)) {
                            const c = priorCareers.get(p.id);
                            if (c) p.career = A.checkedCareer(c);
                            else delete p.career;
                        }
                }
                if (discard) for (const [key, n] of Object.entries(prior.base)) db[key] = db[key].slice(0, n);
                db.pending = null;
            });
            if (A.store.dirty) A.fail(A.store.issue);
        });
})(Arena);
