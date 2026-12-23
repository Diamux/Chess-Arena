(function (A) {
    "use strict";
    const sideName = (color) => (color === "w" ? "white" : "black");
    const nowISO = () => new Date().toISOString();
    const searchValue = { depth: "depth", movetime: "moveTimeMs", nodes: "nodeLimit" };
    A.effectiveEngine = (source) => {
        const engine = { ...A.defaults.engine, ...source, version: A.engineInfo?.name || A.engineBuild };
        const options = A.engineInfo?.options;
        const clamp = (key, name, fallback) => {
            engine[key] = A.clamp(engine[key], ...A.engineRange(name, fallback));
        };
        clamp("hashMB", "Hash", [1, 128]);
        clamp("multiPV", "MultiPV", [1, 12]);
        if (options?.UCI_Elo) clamp("targetElo", "UCI_Elo", [1320, 3190]);
        else if (options && engine.strengthMode === "elo") engine.strengthMode = "full";
        if (options?.["Skill Level"]) clamp("skillLevel", "Skill Level", [0, 20]);
        else if (options && engine.strengthMode === "skill") engine.strengthMode = "full";
        engine.threads = 1;
        engine.ponder = false;
        return engine;
    };
    A.timedSearchBudget = (baseMs, remainingMs, incrementMs, ply) => {
        const opening = A.clamp(Math.round(1200 * Math.sqrt(baseMs / 600000)), 110, 1500);
        const middleGame = A.clamp(Math.round(baseMs / 70), 260, 8500);
        const reserve = Math.max(12, Math.floor(remainingMs / 26 + incrementMs * 0.6));
        return Math.max(1, Math.min(ply < 16 ? opening : middleGame, reserve, Math.floor(remainingMs) - 5));
    };
    // Give Stockfish both clocks. Cap long searches by phase and keep time for later moves.
    A.clockBudget = (base, left, inc, ply, legal) => {
        const safe = Math.max(1, Math.floor(left - Math.min(120, left * 0.12)));
        const share = left / Math.max(22, 46 - ply / 3) + inc * 0.72;
        const complexity = A.clamp(legal / 28, 0.45, 1.55);
        const opening = [420, 510, 640, 760, 930, 1100, 1400, 1650];
        const pace = A.clamp(Math.sqrt(base / 600000), 0.18, 1.25);
        const limit =
            legal === 1
                ? 95
                : ply < opening.length
                  ? opening[ply] * pace
                  : share * complexity * Math.min(1.7, (ply - 6) / 8);
        return Math.max(1, Math.floor(Math.min(safe, left / 8, share * 2, limit)));
    };
    A.goCommand = (control, clock, remaining, engine, color = "w", ply = 0, legal = 20, fast = false, mind) => {
        const limits = Object.create(null);
        if (control.search) limits[control.search.mode] = control.search.value;
        if (engine.searchMode !== "clock") {
            const mode = engine.searchMode,
                value = engine[searchValue[mode]];
            limits[mode] = Math.min(limits[mode] ?? Infinity, value);
        }
        if (fast || engine.strengthMode === "rookie") limits.depth = Math.min(3, limits.depth ?? 3);
        const tokens = ["go"];
        let softStop = null;
        if (clock.timed) {
            tokens.push(
                "wtime",
                Math.max(0, Math.floor(remaining.w)),
                "btime",
                Math.max(0, Math.floor(remaining.b)),
                "winc",
                clock.increment,
                "binc",
                clock.increment
            );
            const base = control[color === "w" ? "whiteMs" : "blackMs"] || remaining[color];
            const cap =
                engine.searchMode === "clock"
                    ? A.clockBudget(base, remaining[color], clock.increment, ply, legal)
                    : A.timedSearchBudget(base, remaining[color], clock.increment, ply);
            // Experienced clock players keep a small extra reserve in time trouble.
            const reserve =
                engine.searchMode === "clock" && remaining[color] < base / 5 && mind?.career
                    ? Math.min(0.1, mind.career.skills[6] / 5000) * Math.min(1, mind.progress)
                    : 0;
            limits.movetime = Math.min(limits.movetime || Infinity, Math.max(1, Math.floor(cap * (1 - reserve))));
            softStop = limits.movetime + 100;
        }
        for (const [mode, value] of Object.entries(limits)) tokens.push(mode, value);
        return { go: tokens.join(" "), softStop };
    };
    A.isSelfPlay = (white, black) => Boolean(white?.playerId && white.playerId === black?.playerId);
    A.isAutomated = (record) => Boolean(record.event || record.source === "autoplay");
    function verifyPlan(plan) {
        if (!A.own(A.arenas, plan.arenaId)) A.fail("error.data");
        plan.initialFen = A.validFen(plan.initialFen);
        plan.control = A.checkedControl(plan.control);
        if (!plan.white || !plan.black) A.fail("error.players");
        if (A.isSelfPlay(plan.white, plan.black)) A.fail("error.selfPlay");
        if (plan.event) A.verifyTournamentPlan(plan);
        if (plan.source === "autoplay") A.verifyAutoplayPlan(plan);
        if (plan.rated) {
            const white = A.playerById(plan.white.playerId),
                black = A.playerById(plan.black.playerId);
            if (!white || !black || (!plan.event && (white.archived || black.archived))) A.fail("error.ratedPlayers");
            if (plan.initialFen !== A.startFen || !A.isOfficialControl(plan.arenaId, plan.control))
                A.fail("error.ratedControl");
            for (const [side, player] of [
                [plan.white, white],
                [plan.black, black],
            ]) {
                const config =
                    side.revision === player.revision
                        ? player
                        : plan.event
                          ? player.revisions.find((entry) => entry.revision === side.revision)
                          : null;
                if (
                    !config ||
                    !A.same(side.engine, A.effectiveEngine(config.engine)) ||
                    !A.same(side.engine, config.engine) ||
                    !A.same(side.personality, config.personality)
                )
                    A.fail("error.updateEngine");
            }
        }
        if (typeof plan.seed !== "string" || plan.seed.length > 96 || /[\u0000-\u001f]/.test(plan.seed))
            A.fail("error.seed");
        return plan;
    }
    A.searchProfiles = (white, black) => {
        const hashMB = Math.min(white.engine.hashMB, black.engine.hashMB, A.sharedHashLimit());
        return { w: { ...white.engine, hashMB }, b: { ...black.engine, hashMB } };
    };
    class Match {
        constructor(plan, threads) {
            this.plan = verifyPlan(A.clone(plan));
            this.epoch = A.store.data.gameEpoch;
            const { arenaId, rated, control, initialFen, white, black } = this.plan;
            this.viewer = {
                mode: this.plan.control.whiteMs ? "live" : "watch",
                cursor: 0,
                speed: A.speeds.includes(plan.speed) ? plan.speed : 1,
            };
            this.game = new Chess(initialFen);
            this.positionCommand = "position fen " + initialFen;
            this.clock = new A.ChessClock(control);
            this.positions = new Map([[A.positionKey(this.game), 1]]);
            this.phase = "loading";
            this.engine = null;
            this.generation = 0;
            this.countedUse = 0;
            this.pending = null;
            this.liveInfo = null;
            this.liveColor = null;
            this.liveVariations = [];
            this.lastInfoAt = -Infinity;
            this.error = null;
            this.draftTime = -Infinity;
            this.autosave = Boolean(A.store.data.settings.autosave || rated || A.isAutomated(plan));
            this.saving = false;
            this.record = {
                schemaVersion: A.schemaVersion,
                id: A.id(),
                arenaId,
                rated,
                control,
                initialFen,
                white,
                black,
                seed: plan.seed.trim() || A.id(),
                engineVersion: A.engineInfo?.name || A.engineBuild,
                startedAt: nowISO(),
                endedAt: null,
                status: "in_progress",
                result: null,
                termination: null,
                moves: [],
                finalClocks: this.clock.snapshot(),
                imported: false,
            };
            this.minds = A.minds(
                white,
                black,
                A.store.data.players,
                A.store.data.settings,
                A.isAutomated(plan) && A.store.data.settings.fastMoves
            );
            this.record.evolution = A.recordEvolution(this.minds, this.minds.w.fast);
            if (plan.event) this.record.event = plan.event;
            if (plan.source === "autoplay") {
                this.record.source = plan.source;
                this.record.queueId = plan.queueId;
                if (plan.pairing) this.record.pairing = plan.pairing;
                this.record.target50 = Boolean(plan.target50);
            }
            this.searchProfiles = A.searchProfiles(white, black);
            this.record.runtime = {
                threads,
                backend: threads > 1 ? "threaded" : "portable",
                hashMB: this.searchProfiles.w.hashMB,
            };
            this.resetBetweenSides = !A.same(this.searchProfiles.w, this.searchProfiles.b);
            for (const code of control.opening || []) {
                if (this.outcome()) A.fail("error.opening");
                const move = A.playUci(this.game, code);
                if (!move) A.fail("error.opening");
                this.recordMove(move, null, null, null);
            }
        }
        get live() {
            return this.record.status === "in_progress";
        }
        get canPause() {
            return !A.isAutomated(this.record) && (!this.record.rated || !this.clock.timed);
        }
        emit(kind) {
            A.gameChanged.emit({ kind, match: this });
        }
        async start(onePly = false) {
            const gen = ++this.generation;
            this.phase = "loading";
            this.emit("phase");
            const ended = this.outcome();
            if (ended) {
                this.finish(ended);
                return;
            }
            try {
                const color = this.game.turn();
                this.engine = new A.Stockfish(this.record.runtime.backend === "threaded");
                this.width = this.searchProfiles[color].multiPV;
                const info = await this.engine.init(this.searchProfiles[color], this.record.runtime.threads);
                if (gen !== this.generation || !this.live) return;
                if (info.name !== this.record.engineVersion) A.fail("error.engineResponse");
                this.engineSide = color;
                this.phase = "playing";
                this.singlePly = onePly;
                this.lastPulse = { wall: Date.now(), monotonic: performance.now() };
                if (this.clock.timed) this.clock.start(this.game.turn(), this.lastPulse.monotonic);
                this.heartbeat = setInterval(() => this.pulse(), 250);
                this.scheduleTurn();
                this.emit("phase");
            } catch (error) {
                if (gen === this.generation && this.live) this.interrupt("engineError", error.message);
            }
        }
        outcome() {
            return A.endedPosition(this.game, this.positions.get(A.positionKey(this.game)) || 1);
        }
        scheduleTurn() {
            this.nextTurn = setTimeout(() => {
                this.nextTurn = null;
                void this.turn();
            }, 0);
        }
        pulse() {
            if (this.phase !== "playing" || !this.clock.timed || !this.lastPulse) return false;
            const now = { wall: Date.now(), monotonic: performance.now() };
            const time = now.monotonic - this.lastPulse.monotonic;
            const wall = now.wall - this.lastPulse.wall;
            const disturbed = time > 5500 || Math.abs(wall - time) > 1800;
            this.lastPulse = now;
            if (disturbed) this.interrupt("clockDisturbed");
            return disturbed;
        }
        async turn() {
            if (this.phase !== "playing" || this.pending || !this.live || this.pulse()) return;
            const color = this.game.turn(),
                engine = this.engine,
                profile = this.record[sideName(color)];
            const generation = ++this.generation;
            const position = this.positionCommand;
            const legal = this.game.moves().length;
            const started = performance.now();
            if (!this.clock.active) this.clock.start(color, started);
            const left = this.clock.read(color, started);
            this.liveInfo = null;
            this.liveVariations = [];
            this.liveColor = color;
            this.pending = { color, generation };
            this.emit("turn");
            if (left !== null) {
                const checkDeadline = () => {
                    if (generation !== this.generation || this.pulse()) return;
                    const remaining = this.clock.read(color);
                    if (remaining <= 0) this.flag(color);
                    else this.deadline = setTimeout(checkDeadline, Math.ceil(remaining));
                };
                this.deadline = setTimeout(checkDeadline, Math.ceil(left));
            }
            try {
                const multiPV = A.searchWidth(profile.engine, this.minds[color], this.game, legal);
                if ((this.engineSide !== color && this.resetBetweenSides) || this.width !== multiPV) {
                    await engine.configure(
                        { ...this.searchProfiles[color], multiPV },
                        this.record.runtime.threads,
                        this.engineSide !== color && this.resetBetweenSides
                    );
                    this.width = multiPV;
                    if (generation !== this.generation || !this.live || this.pulse()) return;
                    this.engineSide = color;
                }
                const remaining = this.clock.snapshot(),
                    timeLeft = remaining[color];
                if (timeLeft === 0) {
                    this.flag(color);
                    return;
                }
                const request = A.goCommand(
                    this.record.control,
                    this.clock,
                    remaining,
                    profile.engine,
                    color,
                    this.record.moves.length,
                    legal,
                    this.minds[color].fast,
                    this.minds[color]
                );
                const reply = await engine.analyze({
                    position,
                    ...request,
                    expected: Math.min(multiPV, legal),
                    generation,
                    timeout: timeLeft === null ? 120000 : Math.min(Math.ceil(timeLeft) + 1000, request.softStop + 1200),
                    onInfo: (info) => {
                        if (this.generation !== generation || !info.score || !info.pv) return;
                        const index = (info.multipv || 1) - 1;
                        if (index === 0) {
                            this.liveInfo = info;
                            this.liveVariations = [];
                        }
                        if (info.depth === this.liveInfo?.depth) this.liveVariations[index] = info;
                        const now = performance.now();
                        if (now - this.lastInfoAt < 120) return;
                        this.lastInfoAt = now;
                        this.emit("info");
                    },
                });
                if (this.generation !== reply.generation || !this.live || this.pulse()) return;
                if (this.clock.read(color) === 0) {
                    this.flag(color);
                    return;
                }
                const selected = A.selectMove(
                    this.game,
                    reply,
                    profile.personality,
                    this.record.seed,
                    this.record.moves.length,
                    this.positions,
                    profile.engine,
                    this.minds[color]
                );
                if (!selected) {
                    this.interrupt("illegal");
                    return;
                }
                const settledAt = performance.now();
                if (this.clock.read(color, settledAt) === 0) {
                    this.flag(color);
                    return;
                }
                const move = A.playUci(this.game, selected.uci);
                if (!move) {
                    this.interrupt("illegal");
                    return;
                }
                const measured = this.clock.stop(settledAt, true);
                clearTimeout(this.deadline);
                this.pending = null;
                this.liveInfo = null;
                this.recordMove(move, this.countedUse + measured.used, reply.info, selected, reply.rows);
                this.countedUse = 0;
                const outcome = this.outcome();
                if (!outcome && this.clock.timed && !this.singlePly && this.record.moves.length < A.maxPlies) {
                    this.clock.start(this.game.turn(), settledAt);
                }
                this.emit("move");
                if (outcome) {
                    this.finish(outcome);
                    return;
                }
                if (this.record.moves.length >= A.maxPlies) {
                    this.interrupt("moveLimit");
                    return;
                }
                this.saveDraft();
                if (this.singlePly) {
                    this.pause();
                    return;
                }
                this.scheduleTurn();
            } catch (error) {
                if (generation !== this.generation || !this.live) return;
                if (this.pulse()) return;
                if (this.clock.read(color) === 0) this.flag(color);
                else this.interrupt("engineError", error.message);
            }
        }
        recordMove(move, analysisMs, info, why, variations = []) {
            const key = A.positionKey(this.game);
            this.positions.set(key, (this.positions.get(key) || 0) + 1);
            this.record.finalClocks = this.clock.snapshot();
            const uci = A.uciMove(move),
                automated = A.isAutomated(this.record);
            this.positionCommand += (this.record.moves.length ? " " : " moves ") + uci;
            this.record.moves.push({
                uci,
                san: move.san,
                fen: this.game.fen(),
                color: move.color,
                from: move.from,
                to: move.to,
                captured: move.captured || null,
                analysisMs,
                clocks: this.record.finalClocks,
                info: info ? { ...info, pv: info.pv?.slice(0, automated ? 10 : 32) } : null,
                why,
                variations: variations.slice(0, automated ? 3 : 12).map((row) => ({
                    depth: row.depth,
                    multipv: row.multipv || 1,
                    score: row.score,
                    pv: row.pv.slice(0, automated ? 5 : 8),
                })),
            });
        }
        flag(color) {
            this.clock.stop();
            this.finish(A.flagResult(this.game, color));
        }
        closeEngines() {
            this.generation++;
            clearTimeout(this.deadline);
            clearTimeout(this.nextTurn);
            clearInterval(this.heartbeat);
            this.nextTurn = null;
            this.pending = null;
            this.engine?.close();
            this.engine = null;
        }
        pause() {
            if (!this.canPause || !["playing", "loading"].includes(this.phase)) return;
            if (this.pulse()) return;
            const color = this.clock.active,
                stopped = this.clock.stop();
            if (stopped.flagged) {
                this.flag(color);
                return;
            }
            this.countedUse += stopped.used;
            this.phase = "paused";
            this.closeEngines();
            this.emit("phase");
        }
        resume(step) {
            if (this.phase === "paused") void this.start(step);
        }
        interrupt(termination, error = null, persist = true) {
            if (!this.live) return;
            this.error = error;
            this.finish({ result: "*", termination }, persist);
        }
        finish({ result, termination }, persist = true) {
            if (!this.live) return;
            this.clock.stop();
            this.closeEngines();
            this.phase = result === "*" ? "interrupted" : "finished";
            Object.assign(this.record, {
                status: this.phase,
                result,
                termination,
                endedAt: new Date(Math.max(Date.now(), Date.parse(this.record.startedAt))).toISOString(),
                finalClocks: this.clock.snapshot(),
            });
            if (persist) this.record.pgn = A.makePGN(this.record);
            this.saving = this.autosave && persist;
            this.emit("finish");
            if (this.saving) void this.save();
        }
        saveDraft() {
            const time = performance.now();
            if (A.isAutomated(this.record) || !this.autosave || time - this.draftTime < 15000) return;
            this.draftTime = time;
            void A.store.saveMatch(this.record, this.epoch).catch(() => A.notice?.("error.save", "warn"));
        }
        async save() {
            try {
                const saved = await A.store.saveMatch(this.record, this.epoch);
                this.saving = false;
                if (saved !== false && this.epoch === A.store.data.gameEpoch) this.emit("saved");
                else A.wakeAutomation?.();
            } catch {
                this.saving = false;
                this.emit("save-failed");
                A.notice?.("error.save", "warn");
            }
        }
    }
    A.gameChanged = A.createSignal();
    const matches = new Map();
    A.activeMatch = null;
    A.matchById = (id) => matches.get(id);
    A.liveMatches = () => [...matches.values()].filter((match) => match.live);
    A.currentMatches = () => [...matches.values()];
    const launching = new Set();
    A.playerBusy = (id) =>
        Boolean(
            id &&
            [...A.liveMatches().map((match) => match.record), ...launching].some(
                (plan) => plan.white?.playerId === id || plan.black?.playerId === id
            )
        );
    A.allocatedThreads = () => A.liveMatches().reduce((sum, match) => sum + match.record.runtime.threads, 0);
    A.freeSearchThreads = () =>
        A.hardware.cpu - A.allocatedThreads() - launching.size - Number(A.reviewActive?.() || false);
    A.matchSlots = () =>
        Math.max(0, Math.min(A.tableLimit() - A.liveMatches().length - launching.size, A.freeSearchThreads()));
    let epoch = A.store?.data.gameEpoch;
    A.store?.changed.on((reason) => {
        if (
            !["queues", "tournament", "tournament-delete", "automation-stop", "external", "history", "reset"].includes(
                reason
            )
        )
            return;
        const nextEpoch = A.store.data.gameEpoch;
        if (epoch !== nextEpoch) A.cancelGameReview();
        epoch = nextEpoch;
        for (const [id, match] of matches) {
            const event = match.record.event && A.tournamentById(match.record.event.tournamentId);
            const queueId = A.queueIdFor(match.record);
            const queue = queueId && A.queueById(queueId);
            const discard =
                match.epoch !== epoch || (match.record.event && !event) || (match.live && queueId && !queue);
            if (discard) {
                matches.delete(id);
                match.interrupt("emergencyStop", null, false);
            } else if (event?.pauseReason === "emergency" || queue?.pauseReason === "emergency") {
                match.interrupt("emergencyStop");
            }
        }
        if (A.activeMatch && !matches.has(A.activeMatch.record.id))
            A.activeMatch = [...matches.values()].at(-1) || null;
    });
    function pruneFinished() {
        const finished = [...matches.entries()].filter(([, match]) => !match.live && !match.saving && match.autosave);
        const viewed = A.currentRoute?.()?.id;
        for (const [id, match] of finished.slice(0, -8)) {
            if (id !== viewed && match !== A.activeMatch) matches.delete(id);
        }
    }
    A.startMatch = async (plan) => {
        if (A.store.data.pending || A.generatorJob) A.fail("sim.locked");
        if (!A.matchSlots()) A.fail("error.matchSlots");
        if (A.isSelfPlay(plan.white, plan.black)) A.fail("error.selfPlay");
        if ([plan.white, plan.black].some((side) => A.playerBusy(side?.playerId))) A.fail("error.playerBusy");
        launching.add(plan);
        const startEpoch = A.store.data.gameEpoch;
        let match;
        try {
            await A.probeIfNeeded();
            if (startEpoch !== A.store.data.gameEpoch) A.fail("error.activeMatch");
            const settings = A.store.data.settings;
            const manualReserve = Number(
                A.isAutomated(plan) &&
                    A.tableLimit(settings) > 1 &&
                    !A.liveMatches().some((row) => !A.isAutomated(row.record))
            );
            const available = A.freeSearchThreads() + 1 - manualReserve;
            if (available < 1) A.fail("error.matchSlots");
            match = new Match(plan, Math.min(A.preferredThreads(settings), available));
        } finally {
            launching.delete(plan);
        }
        A.activeMatch = match;
        matches.set(match.record.id, match);
        pruneFinished();
        void match.start();
        return match;
    };
    A.probeIfNeeded = async () => {
        if (["loading", "idle"].includes(A.engineStatus) && !A.engineInfo) await A.probeEngine();
        if (A.engineStatus !== "ready") A.fail(A.engineError || "error.engineUnavailable");
        return A.engineInfo;
    };
    A.restartMatch = async (match = A.activeMatch) => {
        if (!match) return;
        if (A.isAutomated(match.record)) A.fail("tournament.managedGame");
        const plan = verifyPlan(A.clone({ ...match.plan, speed: match.viewer.speed }));
        if (match.live) match.interrupt("restarted");
        return A.startMatch(plan);
    };
    document.addEventListener("visibilitychange", () => A.liveMatches().forEach((match) => match.pulse()));
    window.addEventListener("pagehide", (event) => {
        A.cancelGameReview();
        for (const match of A.liveMatches()) {
            if (event.persisted) match.interrupt("reload");
            else match.closeEngines();
        }
    });
})(Arena);
