(function (A) {
    "use strict";
    function value(raw, min, max, error = "error.data") {
        if (!A.integer(raw, min, max)) A.fail(error);
        return raw;
    }
    function word(raw, max, empty = false) {
        if (typeof raw !== "string" || raw.length > max || (!empty && !raw.trim())) A.fail("error.data");
        if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(raw)) A.fail("error.data");
        return raw.trim();
    }
    function date(raw) {
        if (
            typeof raw !== "string" ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(raw) ||
            Number.isNaN(Date.parse(raw))
        )
            A.fail("error.data");
        const iso = new Date(raw).toISOString();
        if (iso !== raw) A.fail("error.data");
        return iso;
    }
    function id(raw) {
        if (!A.validId(raw)) A.fail("error.data");
        return raw;
    }
    function flag(raw) {
        if (typeof raw !== "boolean") A.fail("error.data");
        return raw;
    }
    function choice(raw, values) {
        if (!values.includes(raw)) A.fail("error.data");
        return raw;
    }
    function object(raw) {
        if (!A.isObject(raw)) A.fail("error.data");
        return raw;
    }
    function array(raw, max) {
        if (!Array.isArray(raw) || raw.length > max) A.fail("error.data");
        return raw;
    }
    A.checkedEngine = (raw) => {
        object(raw);
        if (raw.type !== "stockfish") A.fail("error.data");
        return {
            type: "stockfish",
            version: raw.version == null ? null : word(raw.version, 100),
            strengthMode: choice(raw.strengthMode, ["full", "elo", "skill", "rookie"]),
            targetElo: value(raw.targetElo, 0, 5000),
            skillLevel: value(raw.skillLevel, 0, 20),
            searchMode: choice(raw.searchMode, ["clock", "depth", "movetime", "nodes"]),
            depth: value(raw.depth, ...A.searchRanges.depth),
            moveTimeMs: value(raw.moveTimeMs, ...A.searchRanges.movetime),
            nodeLimit: value(raw.nodeLimit, ...A.searchRanges.nodes),
            threads: value(raw.threads, 1, 128),
            hashMB: value(raw.hashMB, 1, 16384),
            multiPV: value(raw.multiPV, 1, 500),
            ponder: flag(raw.ponder),
        };
    };
    A.checkedPersonality = (raw) => {
        object(raw);
        return {
            ...(raw.base == null
                ? {}
                : {
                      base: choice(raw.base, [...A.archetypes, "perfect"]),
                      focus: [...new Set(array(raw.focus, 2).map((k) => choice(k, A.specialties)))],
                      intensity: value(raw.intensity, 0, 100),
                      complexity: value(raw.complexity, 0, 100),
                      fight: value(raw.fight, 0, 100),
                  }),
            preset: choice(raw.preset, Object.keys(A.presets)),
            ...Object.fromEntries(A.traits.map((key) => [key, value(raw[key], 0, 100)])),
            maxEvaluationLossCp: value(raw.maxEvaluationLossCp, 0, 400),
        };
    };
    function config(source) {
        return { engine: A.checkedEngine(source.engine), personality: A.checkedPersonality(source.personality) };
    }
    function avatar(raw) {
        return raw === null ? null : choice(raw, A.avatars);
    }
    function color(raw) {
        return choice(raw, A.profileColors);
    }
    A.checkedPlayer = (raw, keepRevisions = true) => {
        object(raw);
        if (raw.schemaVersion !== A.schemaVersion) A.fail("error.version");
        const revision = value(raw.revision, 1, 10000);
        const revisions = keepRevisions
            ? array(raw.revisions ?? [], 1000).map((entry) => ({
                  revision: value(entry.revision, 1, revision - 1),
                  updatedAt: date(entry.updatedAt),
                  ...config(entry),
              }))
            : [];
        if (new Set(revisions.map((entry) => entry.revision)).size !== revisions.length) A.fail("error.conflict");
        return {
            schemaVersion: A.schemaVersion,
            id: id(raw.id),
            revision,
            name: word(raw.name, 48),
            description: word(raw.description, 1200, true),
            avatar: avatar(raw.avatar),
            ...(raw.favorite != null && flag(raw.favorite) ? { favorite: true } : {}),
            category: id(raw.category),
            color: color(raw.color ?? A.profileColors[0]),
            archived: flag(raw.archived ?? false),
            createdAt: date(raw.createdAt),
            updatedAt: date(raw.updatedAt),
            ...(raw.career ? { career: A.checkedCareer(raw.career) } : {}),
            ...(raw.growth ? { growth: choice(raw.growth, ["off", "light", "standard", "extended"]) } : {}),
            ...(raw.analysisMode
                ? { analysisMode: choice(raw.analysisMode, ["native", "economy", "balanced", "quality"]) }
                : {}),
            ...(raw.adaptive != null ? { adaptive: flag(raw.adaptive) } : {}),
            ...config(raw),
            revisions: revisions.sort((a, b) => a.revision - b.revision),
        };
    };
    A.checkedControl = (raw) => {
        object(raw);
        const control = { id: idForControl(raw.id) };
        if (raw.search != null) {
            const mode = choice(raw.search.mode, Object.keys(A.searchRanges));
            control.search = { mode, value: value(raw.search.value, ...A.searchRanges[mode]) };
        }
        const hasClock = raw.whiteMs != null || raw.blackMs != null;
        if (hasClock) {
            control.whiteMs = value(raw.whiteMs, 1000, 6 * 3600000);
            control.blackMs = value(raw.blackMs, 1000, 6 * 3600000);
            control.incrementMs = value(raw.incrementMs, 0, 600000);
        } else if (!control.search) A.fail("error.limit");
        if (raw.opening?.length) control.opening = array(raw.opening, 80).map(uci);
        const known = Object.values(A.arenas)
            .flatMap((arena) => arena.controls)
            .find(
                (x) =>
                    x.id === control.id &&
                    x.label &&
                    x.whiteMs === control.whiteMs &&
                    x.blackMs === control.blackMs &&
                    x.incrementMs === control.incrementMs
            );
        if (known) control.label = known.label;
        return control;
    };
    function idForControl(raw) {
        if (typeof raw !== "string" || !/^[a-zA-Z0-9+:-]{1,24}$/.test(raw)) A.fail("error.data");
        return raw;
    }
    function uci(raw) {
        if (typeof raw !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(raw)) A.fail("error.move");
        return raw;
    }
    function snapshot(raw) {
        object(raw);
        return {
            playerId: raw.playerId === null ? null : id(raw.playerId),
            revision: value(raw.revision, 1, 10000),
            name: word(raw.name, 90),
            avatar: avatar(raw.avatar),
            color: color(raw.color ?? A.profileColors[0]),
            ...config(raw),
        };
    }
    A.checkedEntry = (rules) => {
        if (!rules) return null;
        const { arena, established } = rules;
        const out = { arena: choice(arena, A.ratedArenas), established: flag(established) };
        for (const [k, max] of Object.entries({
            min: 5000,
            max: 5000,
            games: 1000000,
            top: 4000,
            wins: 100,
            skill: 20,
        }))
            out[k] = value(rules[k], 0, max);
        if (out.max && out.max < out.min) A.fail("club.rangeError");
        return out;
    };
    A.checkedPayout = (prize, count) => {
        const split = choice(prize.split, A.prizeSplits);
        const out = { pool: value(prize.pool, A.minimumPrizePool(split, count), A.maxPrizePool), split };
        if (split === "professional") out.paid = choice(prize.paid ?? 16, [8, 16, 32, 64]);
        if (split === "custom") {
            out.weights = array(prize.weights, 64).map((n) => value(n, 0, 100));
            if (!out.weights[0] || out.weights.length > count || out.weights.reduce((a, b) => a + b, 0) !== 100)
                A.fail("club.badSplit");
        }
        return out;
    };
    A.checkedTournament = (raw) => {
        object(raw);
        const arenaId = choice(raw.arenaId, A.ratedArenas);
        const control = A.checkedControl(raw.control);
        if (!A.isOfficialControl(arenaId, control)) A.fail("error.ratedControl");
        const roster = array(raw.roster, A.maxTournamentPlayers).map(snapshot);
        const format = choice(raw.format, A.tournamentFormats);
        if (
            roster.length > A.rosterLimit(format) ||
            roster.length < 2 ||
            roster.some((side) => !side.playerId) ||
            new Set(roster.map((side) => side.playerId)).size !== roster.length ||
            (format === "swiss-playoff" && roster.length < 4)
        ) {
            A.fail("tournament.playersError");
        }
        const series = raw.series == null ? null : object(raw.series);
        const prize = raw.prize == null ? null : object(raw.prize);
        if (raw.entry) {
            const ids = new Set(roster.map((side) => side.playerId));
            if (
                !Array.isArray(raw.qualified) ||
                raw.qualified.length !== ids.size ||
                raw.qualified.some((row) => !ids.delete(row?.playerId))
            )
                A.fail("error.data");
        }
        const thirdPlace = flag(raw.thirdPlace ?? false);
        if ((series && !A.hasBracket(format)) || (prize && format === "cycle")) A.fail("error.data");
        if (thirdPlace && (format !== "single-elimination" || roster.length < 4)) A.fail("error.data");
        return {
            id: id(raw.id),
            name: word(raw.name, 64),
            createdAt: date(raw.createdAt),
            arenaId,
            control,
            roster,
            ...(raw.seeding ? { seeding: choice(raw.seeding, ["classic", "near", "random", "qualified"]) } : {}),
            ...(raw.entry
                ? {
                      entry: A.checkedEntry(raw.entry),
                      qualified: array(raw.qualified, 1024).map((row) => ({
                          playerId: id(row.playerId),
                          elo: row.elo === null ? null : value(row.elo, -10000, 10000),
                          games: value(row.games, 0, 10000000),
                          rank: value(row.rank, 0, 100000),
                      })),
                  }
                : {}),
            ...(raw.startRatings != null
                ? {
                      startRatings: array(raw.startRatings, roster.length).map((n) =>
                          n == null ? null : value(n, -10000, 10000)
                      ),
                  }
                : {}),
            format,
            legs: value(raw.legs, 1, 4),
            ...(A.hasSwissRounds(format) ? { rounds: value(raw.rounds, 1, A.swissRoundLimit(roster.length)) } : {}),
            ...(series
                ? {
                      series: Object.fromEntries(
                          Object.keys(A.defaults.series).map((key) => [key, choice(series[key], A.seriesLengths)])
                      ),
                  }
                : {}),
            ...(thirdPlace ? { thirdPlace } : {}),
            ...(prize ? { prize: A.checkedPayout(prize, roster.length) } : {}),
            parallel: value(raw.parallel, 1, A.maxTables - 1),
            rated: flag(raw.rated),
            phase: choice(raw.phase, ["running", "paused", "finished"]),
            pauseReason: raw.pauseReason == null ? null : choice(raw.pauseReason, [...A.pauseReasons, ...A.tournamentErrors]),
        };
    };
    A.checkedQueue = (raw) => {
        object(raw);
        const matchmaking = {};
        for (const [key, fallback] of Object.entries(A.matchDefaults)) {
            const item = raw.matchmaking?.[key] ?? fallback;
            matchmaking[key] = typeof fallback === "boolean" ? flag(item) : value(item, 0, 3000);
        }
        if (matchmaking.target50) {
            matchmaking.byElo = true;
            matchmaking.random = false;
        }
        if (matchmaking.byElo && matchmaking.initial > matchmaking.maximum) A.fail("club.rangeError");
        const queueId = id(raw.id);
        const arenaId = choice(raw.arenaId, A.ratedArenas);
        const tempo = choice(
            raw.tempo,
            A.arenas[arenaId].controls.map((row) => row.id)
        );
        const rotation = array(raw.rotation ?? [], A.ratedArenas.length).map((id) => choice(id, A.ratedArenas));
        if (new Set(rotation).size !== rotation.length) A.fail("error.data");
        const playerIds = raw.playerIds == null ? null : array(raw.playerIds, A.maxBulkPlayers).map(id);
        if (playerIds && new Set(playerIds).size !== playerIds.length) A.fail("error.data");
        return {
            id: queueId,
            name: queueId === A.legacyQueueId && raw.name == null ? null : word(raw.name, 64),
            arenaId,
            tempo,
            rotation,
            playerIds,
            matchmaking,
            ...(raw.weights == null
                ? {}
                : { weights: Object.fromEntries(rotation.map((id) => [id, value(raw.weights[id] ?? 1, 1, 100)])) }),
            ...(raw.goal == null ? {} : { goal: value(raw.goal, 1, 50000) }),
            parallel: value(raw.parallel, 1, A.maxTables - 1),
            enabled: flag(raw.enabled),
            rated: flag(raw.rated),
            rest: value(raw.rest, 0, 120),
            pauseReason: raw.pauseReason == null ? null : choice(raw.pauseReason, A.pauseReasons),
        };
    };
    A.checkedQueues = (queues, oldQueue) => {
        const records =
            queues ??
            (oldQueue == null ? [] : [{ ...A.defaults.queue, ...object(oldQueue), id: A.legacyQueueId, name: null }]);
        const result = array(records, A.maxQueues).map(A.checkedQueue);
        if (new Set(result.map((queue) => queue.id)).size !== result.length) A.fail("error.conflict");
        return result;
    };
    function measured(raw, max = 10 ** 12) {
        if (raw == null) return null;
        if (!Number.isFinite(raw) || raw < 0 || raw > max) A.fail("error.data");
        return raw;
    }
    function clocks(raw, control) {
        object(raw);
        if (!control.whiteMs) {
            if (raw.w !== null || raw.b !== null) A.fail("error.data");
            return { w: null, b: null };
        }
        if (raw.w == null || raw.b == null) A.fail("error.data");
        return { w: measured(raw.w), b: measured(raw.b) };
    }
    function score(raw) {
        if (raw == null) return null;
        return {
            kind: choice(raw.kind, ["cp", "mate"]),
            value: value(raw.value, -100000, 100000),
            bound: raw.bound == null ? null : choice(raw.bound, ["lowerbound", "upperbound"]),
        };
    }
    function info(raw) {
        if (!raw) return null;
        const clean = {};
        for (const key of ["depth", "seldepth", "nodes", "nps", "time", "hashfull", "multipv"]) {
            if (raw[key] != null) clean[key] = measured(raw[key]);
        }
        if (raw.score) clean.score = score(raw.score);
        if (raw.pv) clean.pv = array(raw.pv, 255).map(uci);
        if (raw.wdl) {
            clean.wdl = array(raw.wdl, 3).map((entry) => value(entry, 0, 1000));
            if (clean.wdl.length !== 3 || clean.wdl.reduce((s, p) => s + p, 0) !== 1000) A.fail("error.data");
        }
        return clean;
    }
    function explanation(raw, selected) {
        if (!raw) return null;
        if (raw.uci !== selected) A.fail("error.move");
        if (raw.decision && raw.decision.observed?.length !== 8) A.fail("error.data");
        const traits = {};
        for (const trait of A.traits) {
            if (raw.traits?.[trait] != null) traits[trait] = value(raw.traits[trait], -1000, 1000);
        }
        return {
            ...(raw.decision
                ? {
                      decision: {
                          plan: choice(raw.decision.plan, A.plans),
                          ...Object.fromEntries(
                              ["legal", "rows", "choices", "philosophy", "strategy", "specialty", "learned"].map(
                                  (k) => [k, value(raw.decision[k], -500, 500)]
                              )
                          ),
                          observed: array(raw.decision.observed, 8).map((n) => value(n, -100000, 100000)),
                      },
                  }
                : {}),
            ...(raw.single == null ? {} : { single: flag(raw.single) }),
            uci: selected,
            best: uci(raw.best),
            bestScore: score(raw.bestScore),
            selectedScore: score(raw.selectedScore),
            loss: measured(raw.loss),
            reason: choice(raw.reason, ["perfect", "personality", "fallback", "limited", "kept", "rookie"]),
            bonus: value(raw.bonus, -10000, 10000),
            risk: value(raw.risk, 0, 10000),
            noise: value(raw.noise, -1000, 1000),
            traits,
            candidates: array(raw.candidates, 50).map((row) => ({
                uci: uci(row.uci),
                score: score(row.score),
                loss: measured(row.loss),
                ...(row.final == null ? {} : { final: value(row.final, -10000, 10000) }),
                reason: choice(row.reason, ["chosen", "lower", "loss", "mate", "strengthGuard"]),
            })),
        };
    }
    A.checkedReview = (raw, match) => {
        object(raw);
        const method = A.reviewMethod;
        if (
            match.status === "in_progress" ||
            !(
                (raw.methodVersion === 1 && raw.depth === 12) ||
                (raw.methodVersion === method.version && method.levels.includes(raw.depth))
            )
        )
            A.fail("error.data");
        const rows = array(raw.rows, match.moves.length).map((entry, index) => {
            if (entry === null) return null;
            object(entry);
            const fen = index ? match.moves[index - 1].fen : match.initialFen;
            const best = uci(entry.best),
                line = array(entry.line, 12).map(uci);
            if (line[0] !== best || !A.reviewLine(fen, line)) A.fail("error.move");
            const bestScore = score(entry.bestScore),
                playedScore = score(entry.playedScore);
            const verdict = A.judgeReviewMove(bestScore, playedScore);
            if (!verdict) A.fail("error.data");
            let depth = raw.depth;
            const context = {};
            if (raw.methodVersion === 2) {
                for (const key of ["expected", "playedExpected", "alternative"]) {
                    context[key] = entry[key] == null ? null : value(entry[key], 0, 2000);
                }
                if (entry.grade === "brilliant" ? entry.depth === 20 : entry.depth === 18) depth = 18;
                const legal = new Chess(fen).moves();
                if (entry.grade !== "brilliant") verdict.grade = A.contextGrade(verdict, context, legal.length === 1);
            }
            if (entry.grade === "brilliant") {
                const sacrifice = A.reviewSacrifice(fen, line, raw.methodVersion === 2);
                if (
                    best !== match.moves[index].uci ||
                    verdict.grade !== "best" ||
                    bestScore.kind !== "cp" ||
                    bestScore.value < -80 ||
                    sacrifice < 220
                )
                    A.fail("error.data");
                Object.assign(verdict, { grade: "brilliant", reason: "sacrifice", sacrificeCp: sacrifice });
                depth = Math.max(14, depth + 2);
            }
            if (entry.grade !== verdict.grade || entry.depth !== depth) A.fail("error.data");
            return { ...verdict, ...context, best, bestScore, playedScore, depth, line };
        });
        return {
            methodVersion: raw.methodVersion,
            engineVersion: word(raw.engineVersion, 100),
            depth: raw.depth,
            rows,
        };
    };
    A.preferredReview = (saved, incoming) =>
        incoming &&
        (!Array.isArray(saved?.rows) ||
            incoming.methodVersion > saved.methodVersion ||
            (incoming.methodVersion === saved.methodVersion &&
                incoming.rows.filter(Boolean).length > saved.rows.filter(Boolean).length))
            ? incoming
            : saved;
    A.checkedMatch = (raw, summaryOnly = false) => {
        object(raw);
        if (raw.schemaVersion !== A.schemaVersion) A.fail("error.version");
        const initialFen = raw.initialFen === A.startFen ? A.startFen : A.validFen(raw.initialFen);
        const arenaId = choice(raw.arenaId, Object.keys(A.arenas));
        const control = A.checkedControl(raw.control);
        const sample = raw.sample == null ? null : A.lines[value(raw.sample, 0, A.lines.length - 1)];
        const quick = sample && summaryOnly === true && raw.review == null;
        if (sample) {
            if (
                raw.seed !== "arena-" + raw.sample ||
                initialFen !== A.startFen ||
                raw.status !== "finished" ||
                raw.engineVersion !== A.engineBuild ||
                arenaId !== "unlimited" ||
                !A.same(control, A.communityControl()) ||
                !A.librarySide(raw.white, sample.w) ||
                !A.librarySide(raw.black, sample.b) ||
                raw.termination !== sample.termination ||
                raw.result !== sample.result
            )
                A.fail("sim.invalid");
            if (!quick)
                raw = {
                    ...raw,
                    moves: A.decodeMoves(sample.line).map((uci) => ({ uci, clocks: { w: null, b: null } })),
                };
        }
        const game = quick ? null : new Chess(initialFen);
        const positions = quick ? null : new Map([[A.positionKey(game), 1]]);
        let ended = quick ? sample : A.endedPosition(game, 1);
        let last = { w: control.whiteMs ?? null, b: control.blackMs ?? null };
        const moves = quick
            ? { length: sample.length }
            : array(raw.moves, A.maxPlies).map((entry, i) => {
                  if (ended) A.fail("error.move");
                  const code = uci(entry.uci),
                      why = explanation(entry.why, code);
                  if (why) {
                      const legal = new Set(game.moves({ verbose: true }).map(A.uciMove));
                      if (!legal.has(why.best) || why.candidates.some((row) => !legal.has(row.uci)))
                          A.fail("error.move");
                  }
                  const move = A.playUci(game, code);
                  if (!move || (entry.san != null && entry.san !== move.san)) A.fail("error.move");
                  const key = A.positionKey(game),
                      occurrence = (positions.get(key) || 0) + 1;
                  positions.set(key, occurrence);
                  ended = A.endedPosition(game, occurrence);
                  const book = i < (control.opening?.length || 0);
                  if (book && code !== control.opening[i]) A.fail("error.opening");
                  const ms = measured(entry.analysisMs),
                      clock = clocks(entry.clocks, control);
                  if (control.whiteMs && !book) {
                      const active = move.color,
                          other = A.opponent(active);
                      if (
                          ms == null ||
                          last[active] <= ms ||
                          Math.abs(clock[active] - (last[active] - ms + control.incrementMs)) > 2 ||
                          Math.abs(clock[other] - last[other]) > 2
                      )
                          A.fail("error.clockData");
                  } else if (book && (ms !== null || !A.same(last, clock))) A.fail("error.clockData");
                  last = clock;
                  return {
                      uci: code,
                      san: move.san,
                      fen: game.fen(),
                      color: move.color,
                      from: move.from,
                      to: move.to,
                      captured: move.captured || null,
                      analysisMs: ms,
                      clocks: clock,
                      info: info(entry.info),
                      why,
                      variations: array(entry.variations ?? [], 12).map(info),
                  };
              });
        if (moves.length < (control.opening?.length || 0)) A.fail("error.opening");
        const status = choice(raw.status, ["in_progress", "finished", "interrupted"]);
        const result =
            status === "finished"
                ? choice(raw.result, ["1-0", "0-1", "1/2-1/2"])
                : status === "interrupted"
                  ? "*"
                  : null;
        const termination =
            status === "in_progress"
                ? null
                : choice(raw.termination, [
                      ...A.finishedTerminations,
                      "flagUnresolved",
                      "clockDisturbed",
                      "engineError",
                      "illegal",
                      "stopped",
                      "restarted",
                      "moveLimit",
                      "reload",
                      "emergencyStop",
                  ]);
        const finalClocks = clocks(raw.finalClocks ?? last, control);
        if (status === "finished") {
            if (termination === "flag" || termination === "flagDraw") {
                if (ended || finalClocks[game.turn()] !== 0 || !control.whiteMs) A.fail("error.clockData");
                ended = A.flagResult(game, game.turn());
            }
            if (!ended || ended.result !== result || ended.termination !== termination) A.fail("error.result");
        }
        const startedAt = date(raw.startedAt),
            endedAt = status === "in_progress" ? null : date(raw.endedAt);
        if (endedAt !== null && endedAt < startedAt) A.fail("error.data");
        const match = {
            schemaVersion: A.schemaVersion,
            id: id(raw.id),
            arenaId,
            rated: flag(raw.rated),
            control,
            initialFen,
            white: snapshot(raw.white),
            black: snapshot(raw.black),
            engineVersion: word(raw.engineVersion, 100),
            seed: word(raw.seed, 96),
            startedAt,
            endedAt,
            status,
            result,
            termination,
            moves,
            finalClocks,
            ...(raw.evolution
                ? {
                      evolution: {
                          ...(raw.evolution.round != null ? { round: value(raw.evolution.round, 0, 1e9) } : {}),
                          version: choice(raw.evolution.version, [2]),
                          fast: flag(raw.evolution.fast),
                          w: value(raw.evolution.w, 0, 1e12),
                          b: value(raw.evolution.b, 0, 1e12),
                      },
                  }
                : {}),
            imported: flag(raw.imported ?? false),
        };
        if (raw.event != null) {
            object(raw.event);
            match.event = {
                tournamentId: id(raw.event.tournamentId),
                fixture: value(raw.event.fixture, 0, Number.MAX_SAFE_INTEGER),
            };
        }
        if (raw.source != null) {
            if (match.event || !match.white.playerId || !match.black.playerId || A.isSelfPlay(match.white, match.black))
                A.fail("error.data");
            match.source = choice(raw.source, ["autoplay"]);
        }
        if (raw.target50 != null) {
            if (match.source !== "autoplay") A.fail("error.data");
            match.target50 = flag(raw.target50);
        }
        if (raw.queueId != null) {
            if (match.source !== "autoplay") A.fail("error.data");
            match.queueId = id(raw.queueId);
        }
        if (sample) Object.assign(match, A.sampleFields(raw.sample));
        if (raw.batch === true) {
            if (sample) A.fail("sim.invalid");
            match.batch = true;
        }
        if (
            !sample &&
            raw.compact === true &&
            moves.every((m) => !m.why?.candidates.length && !m.info && !m.variations.length)
        )
            match.compact = true;
        if (!sample && match.compact && raw.styleTotals) {
            match.styleTotals = {};
            for (const color of ["w", "b"]) {
                const row = object(raw.styleTotals[color]);
                const samples = value(row.samples, 0, moves.length),
                    changes = value(row.changes, 0, samples);
                match.styleTotals[color] = {
                    samples,
                    changes,
                    lossesCp: value(row.lossesCp, 0, changes),
                    loss: measured(row.loss) ?? 0,
                };
            }
        }
        if (raw.pairing != null && match.source === "autoplay") {
            match.pairing = {
                waitMs: value(raw.pairing.waitMs, 0, Number.MAX_SAFE_INTEGER),
                range: raw.pairing.range == null ? null : value(raw.pairing.range, 0, 3000),
            };
        }
        if (raw.runtime != null) {
            object(raw.runtime);
            const backend = choice(raw.runtime.backend, ["portable", "threaded"]);
            match.runtime = {
                backend,
                threads: value(raw.runtime.threads, 1, backend === "portable" ? 1 : A.maxSearchThreads),
            };
            if (raw.runtime.hashMB != null) match.runtime.hashMB = value(raw.runtime.hashMB, 1, 128);
        }
        if (!quick && match.status !== "in_progress") match.pgn = A.makePGN(match);
        if (raw.review != null) match.review = A.checkedReview(raw.review, match);
        return match;
    };
    A.checkedCategory = (raw) => ({
        id: id(raw.id),
        name: raw.name === null ? null : word(raw.name, 36),
    });
    A.checkedPreset = (raw) => ({
        id: id(raw.id),
        name: word(raw.name, 36),
        personality: A.checkedPersonality(raw.personality),
    });
    A.checkedSettings = (raw) => {
        object(raw);
        const settings = { ...A.defaults.settings };
        for (const key of [
            "tint",
            "outside",
            "outline",
            "underline",
            "strongFocus",
            "symbols",
            "snowfall",
            "ornaments",
            "autosave",
            "animation",
            "highlight",
            "checkHighlight",
            "coordinates",
            "soundMove",
            "soundCapture",
            "soundCheck",
            "soundEnd",
        ]) {
            if (A.own(raw, key)) settings[key] = flag(raw[key]);
        }
        for (const k of ["freeze", "bookMemory", "errorMemory", "adapt", "autoStudy"])
            if (raw[k] != null) settings[k] = flag(raw[k]);
        if (raw.memory != null) settings.memory = choice(raw.memory, ["economy", "standard", "extended"]);
        if (raw.evolutionMode != null)
            settings.evolutionMode = choice(raw.evolutionMode, ["round", "frozen", "continuous"]);
        if (raw.detail != null) settings.detail = choice(raw.detail, ["eco", "standard", "full"]);
        if (raw.profileName) settings.profileName = word(raw.profileName, 48);
        settings.lang = raw.lang == null ? null : choice(raw.lang, A.i18n.languages());
        if (raw.arena != null) settings.arena = choice(raw.arena, Object.keys(A.arenas));
        if (raw.tempo != null) settings.tempo = idForControl(raw.tempo);
        if (raw.switchDelay != null) settings.switchDelay = choice(raw.switchDelay, [0, 1, 3, 5, 10]);
        if (raw.fastMoves != null) settings.fastMoves = flag(raw.fastMoves);
        if (raw.speed != null) settings.speed = choice(raw.speed, A.speeds);
        if (raw.season != null) settings.season = choice(raw.season, A.seasons);
        for (const [key, choices] of Object.entries(A.looks)) {
            if (raw[key] != null) settings[key] = choice(raw[key], choices);
        }
        for (const key of ["lightField", "darkField"]) {
            if (raw[key] == null) continue;
            if (typeof raw[key] !== "string" || !/^#[a-f0-9]{6}$/i.test(raw[key])) A.fail("error.data");
            settings[key] = raw[key];
        }
        if (raw.motion != null) settings.motion = choice(raw.motion, ["system", "reduce"]);
        for (const [key, min, max] of [
            ["boardSize", 260, 640],
            ["animationMs", 0, 450],
            ["volume", 0, 100],
            ["tables", 0, A.maxTables],
            ["searchThreads", 1, A.maxSearchThreads],
        ]) {
            if (raw[key] != null) settings[key] = value(raw[key], min, max);
        }
        if (raw.engine != null) settings.engine = A.checkedEngine(raw.engine);
        if (raw.folders != null)
            settings.folders = {
                arenas: flag(raw.folders.arenas),
                players: flag(raw.folders.players),
                stars: flag(raw.folders.stars ?? true),
            };
        return settings;
    };
})(Arena);
