(function (A) {
    "use strict";
    let task,
        scheduledFor,
        pumping = false,
        lease = false,
        requesting = false,
        unlock,
        leaseUnavailable = false;
    let lastEvent = null,
        lastQueue = null,
        suspended = false,
        queued = false;
    const retries = new Map();
    const fixtureRetries = new Map();
    A.tournamentRetry = (id) => {
        for (const retry of fixtureRetries.values())
            if (retry.id === id && retry.due > Date.now()) return retry;
    };
    const retryDelay = (attempt) => attempt * 5000;
    const pausing = new Set();
    const isActiveFixture = (match) => A.isAutomated(match.record) && (match.live || match.saving);
    const runningEvents = () =>
        A.store.data.tournaments.filter((event) => event.phase === "running" && !pausing.has(event.id));
    const runningQueues = () =>
        A.store.data.queues.filter((queue) => queue.enabled && !pausing.has("queue/" + queue.id));
    const canRun = () => !A.store.dirty && (runningQueues().length > 0 || runningEvents().length > 0);
    const rotate = (rows, id) => {
        const pivot = rows.findIndex((row) => row.id === id) + 1;
        return [...rows.slice(pivot), ...rows.slice(0, pivot)];
    };
    A.ownsAutomation = () => !navigator.locks?.request || leaseUnavailable || lease;
    A.autoplayRetryAt = (id) => retries.get(id)?.due || 0;
    const reportSaveError = () => A.notice?.("error.save", "warn");
    A.wakeAutomation = (delay = 0) => {
        if (suspended) return;
        if (pumping) {
            queued = true;
            return;
        }
        const due = Date.now() + delay;
        if (task !== undefined && scheduledFor <= due) return;
        clearTimeout(task);
        scheduledFor = due;
        task = setTimeout(() => {
            task = undefined;
            void pump().catch(reportSaveError);
        }, delay);
    };
    function tryLease() {
        if (A.ownsAutomation()) return true;
        if (requesting) return false;
        requesting = true;
        navigator.locks
            .request(
                A.simulation ? "SzachArena.sim.automation" : "SzachArena.automation",
                { ifAvailable: true },
                async (lock) => {
                    if (lock) await A.store.refresh();
                    requesting = false;
                    if (!lock) {
                        A.wakeAutomation(1500);
                        return;
                    }
                    if (suspended) return;
                    lease = true;
                    A.wakeAutomation();
                    return new Promise((resolve) => {
                        unlock = () => {
                            lease = false;
                            unlock = null;
                            resolve();
                        };
                    });
                }
            )
            .catch(() => {
                requesting = false;
                leaseUnavailable = true;
                A.wakeAutomation();
            });
        return false;
    }
    async function pump() {
        if (suspended) return;
        if (!canRun()) {
            if (!A.currentMatches().some(isActiveFixture)) unlock?.();
            return;
        }
        if (!tryLease() || A.engineStatus !== "ready") return;
        pumping = true;
        let nextPlayAt = Infinity;
        const batches = new Map();
        try {
            for (;;) {
                const running = runningEvents();
                const playing = runningQueues();
                if ((!running.length && !playing.length) || suspended) {
                    if (!A.currentMatches().some(isActiveFixture)) unlock?.();
                    break;
                }
                const active = A.currentMatches().filter((match) => match.live || match.saving);
                const bots = new Set(
                    active
                        .flatMap((match) => [match.record.white.playerId, match.record.black.playerId])
                        .filter(Boolean)
                );
                const scheduled = active.filter(isActiveFixture);
                const canStart = A.matchSlots() > 0 && scheduled.length < A.autoTableLimit();
                const tournamentBots = new Set();
                let plan;
                for (const event of rotate(running, lastEvent)) {
                    const progress = A.tournamentProgress(event);
                    if (progress.complete) {
                        await A.store.tournamentPhase(event.id, "finished");
                        continue;
                    }
                    for (const fixture of progress.waiting) {
                        tournamentBots.add(fixture.white.playerId);
                        tournamentBots.add(fixture.black.playerId);
                    }
                    const count = scheduled.filter((match) => match.record.event?.tournamentId === event.id).length;
                    if (!canStart || count >= event.parallel) continue;
                    const fixture = progress.waiting.find((row) => {
                        const retry = fixtureRetries.size && fixtureRetries.get(
                            A.fixtureKey({ event: { tournamentId: event.id, fixture: row.index } })
                        );
                        if (retry && retry.due > Date.now()) {
                            nextPlayAt = Math.min(nextPlayAt, retry.due);
                            return false;
                        }
                        return !bots.has(row.white.playerId) && !bots.has(row.black.playerId);
                    });
                    if (!fixture) continue;
                    plan = {
                        arenaId: event.arenaId,
                        control: event.control,
                        rated: event.rated,
                        white: fixture.white,
                        black: fixture.black,
                        event: { tournamentId: event.id, fixture: fixture.index },
                    };
                    break;
                }
                if (!plan && canStart) {
                    const now = Date.now();
                    const busy = new Set([...bots, ...tournamentBots]);
                    const records = scheduled.map((match) => match.record);
                    for (const config of rotate(playing, lastQueue)) {
                        const pending = scheduled.filter((match) => A.queueIdFor(match.record) === config.id).length;
                        if (pending >= config.parallel) continue;
                        if (config.goal) {
                            const finished = A.queuePlayed(config);
                            if (finished >= config.goal) {
                                await A.store.toggleQueue(config.id, false);
                                continue;
                            }
                            if (finished + pending >= config.goal) continue;
                        }
                        const retryAt = A.autoplayRetryAt(config.id);
                        if (retryAt > now) {
                            nextPlayAt = Math.min(nextPlayAt, retryAt);
                            continue;
                        }
                        const players = A.autoplayPlayers(config);
                        const modes = config.rotation.length ? [...config.rotation] : [config.arenaId];
                        let mode, pair;
                        while (modes.length) {
                            mode = A.nextQueueMode(
                                config.rotation.length ? { ...config, rotation: modes } : config,
                                records
                            );
                            const key = config.id + "/" + mode.arenaId;
                            const cached = batches.get(key);
                            if (cached?.state === A.store.data) {
                                pair = cached.pairs.find((rows) => rows.every((player) => !busy.has(player.id)));
                                if (pair) break;
                            }
                            const slots = Math.min(
                                config.parallel,
                                A.matchSlots(),
                                A.autoTableLimit() - scheduled.length
                            );
                            const result = A.queuePairs(
                                players,
                                busy,
                                A.openPlayHistory(mode.arenaId),
                                A.store.ratings.pools[mode.arenaId],
                                config.rest * 1000,
                                now,
                                config.matchmaking,
                                key,
                                slots
                            );
                            batches.set(key, { state: A.store.data, pairs: result.pairs });
                            if (result.waitUntil !== null) nextPlayAt = Math.min(nextPlayAt, result.waitUntil);
                            pair = result.pair;
                            if (pair) break;
                            modes.splice(modes.indexOf(mode.arenaId), 1);
                        }
                        if (!pair) continue;
                        plan = {
                            ...mode,
                            rated: config.rated,
                            white: A.snapshot(pair[0]),
                            black: A.snapshot(pair[1]),
                            source: "autoplay",
                            queueId: config.id,
                            pairing: A.pairingInfo.get(pair),
                            target50: Boolean(config.matchmaking?.target50),
                        };
                        break;
                    }
                }
                if (!plan || suspended) break;
                try {
                    await A.startMatch({
                        ...plan,
                        initialFen: A.startFen,
                        speed: A.store.data.settings.speed,
                        seed: "",
                    });
                    if (plan.event) lastEvent = plan.event.tournamentId;
                    else lastQueue = plan.queueId;
                } catch (error) {
                    if (["error.matchSlots", "error.playerBusy"].includes(error.message)) break;
                    if (plan.event) {
                        if (A.tournamentById(plan.event.tournamentId)?.phase === "running") {
                            await A.store.tournamentPhase(plan.event.tournamentId, "paused", "config");
                        }
                    } else if (A.queueById(plan.queueId)?.enabled)
                        await A.store.toggleQueue(plan.queueId, false, "config");
                }
            }
        } finally {
            pumping = false;
            if (queued) {
                queued = false;
                A.wakeAutomation();
            } else if (Number.isFinite(nextPlayAt)) A.wakeAutomation(Math.max(100, nextPlayAt - Date.now()));
        }
    }

    A.store.changed.on((reason) => {
        for (const [key, retry] of fixtureRetries)
            if (["reset", "import", "generation"].includes(reason) || A.tournamentById(retry.id)?.phase !== "running")
                fixtureRetries.delete(key);
        if (["queues", "automation-stop", "reset", "generation", "import", "external", "history"].includes(reason)) {
            A.clearQueueWindows();
            for (const id of retries.keys()) if (!A.queueById(id)?.enabled) retries.delete(id);
        }
        if (
            [
                "tournament",
                "tournament-delete",
                "queues",
                "automation-stop",
                "settings",
                "generation",
                "import",
                "external",
                "players",
                "history",
                "reset",
                "retry",
            ].includes(reason)
        )
            A.wakeAutomation();
    });
    A.engineChanged.on(A.wakeAutomation.bind(null, 0));
    A.gameChanged.on(({ kind, match }) => {
        const event = match.record.event;
        const queueId = A.queueIdFor(match.record);
        if (kind === "finish" && match.record.termination === "emergencyStop") {
            A.wakeAutomation();
            return;
        }
        const interrupted =
            kind === "finish" && match.record.status === "interrupted" && match.record.termination !== "reload";
        const saveFailed = kind === "save-failed" || (kind === "saved" && A.store.dirty);
        if (event && kind === "saved" && match.record.status === "finished")
            fixtureRetries.delete(A.fixtureKey(match.record));
        const ended = match.record.termination;
        if (event && interrupted && ["clockDisturbed", "engineError"].includes(ended)) {
            const id = event.tournamentId;
            const key = A.fixtureKey(match.record);
            const attempt = (fixtureRetries.get(key)?.attempt || 0) + 1;
            if (attempt <= 2 && A.tournamentById(id)?.phase === "running" && !pausing.has(id)) {
                fixtureRetries.set(key, { id, attempt, ended, due: Date.now() + retryDelay(attempt) });
                A.wakeAutomation();
                return;
            }
        }
        if (queueId && interrupted) {
            if (ended === "stopped" || !A.queueById(queueId)?.enabled) {
                A.wakeAutomation();
                return;
            }
            const now = Date.now();
            const retry = retries.get(queueId) || { due: 0, failedAt: [] };
            const { failedAt } = retry;
            while (failedAt.length && failedAt[0] < now - 90000) failedAt.shift();
            if (now >= retry.due) failedAt.push(now);
            if (failedAt.length < 3) {
                retry.due = Math.max(retry.due, now + retryDelay(failedAt.length));
                retries.set(queueId, retry);
                A.wakeAutomation();
                return;
            }
        }
        if (A.isAutomated(match.record) && (interrupted || saveFailed)) {
            const key = event?.tournamentId || "queue/" + queueId;
            if (pausing.has(key)) return;
            pausing.add(key);
            const specific = event && A.tournamentErrors.includes(ended);
            const reason = saveFailed ? "save" : specific ? ended : "interrupted";
            const pause = event
                ? A.store.tournamentPhase(key, "paused", reason)
                : A.store.toggleQueue(queueId, false, reason);
            void pause.catch(reportSaveError).finally(() => {
                pausing.delete(key);
                A.wakeAutomation();
            });
        } else if (["finish", "saved"].includes(kind)) A.wakeAutomation();
    });
    window.addEventListener("pagehide", () => {
        suspended = true;
        clearTimeout(task);
        task = undefined;
        unlock?.();
    });
    window.addEventListener("pageshow", () => {
        suspended = false;
        A.wakeAutomation();
    });
})(Arena);
