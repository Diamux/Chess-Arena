(function (A) {
    "use strict";
    const tr = A.label;
    const eventFormat = (event) => A.t("tournament.format." + event.format);
    const eventPhase = (event, progress) => A.t("tournament.phase." + (progress.complete ? "finished" : event.phase));
    const eventLink = (event) => `<a href="${A.route("tournaments", event.id)}">${A.escape(event.name)}</a>`;
    const pair = (fixture) => [fixture.white, fixture.black].map((s) => A.dot(s) + A.escape(s.name));
    const countLabel = (done, total) =>
        total === null ? A.num(done) : A.num(done) + " / " + (total === Infinity ? "∞" : A.num(total));
    function lobby(root) {
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("nav.tournaments")}</h1>
            <div class="actions">${A.linkBtn("bulk.title", "#creator/bulk", "", "people")}
                ${A.linkBtn("nav.queues", "#queues", "", "play")}
                ${A.linkBtn("tournament.new", "#tournaments/new", "primary", "add")}</div></header>
            <p class="page-intro">${tr("tournament.intro")}</p>
            ${A.panel("tournament.list", "<div data-tournaments></div>", { icon: "cup", flush: true })}
            ${A.note("tournament.openTab")}`;
        const target = A.query(root, "[data-tournaments]");
        function render() {
            const list = [...A.store.data.tournaments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const rows = list.map((tournament) => {
                const progress = A.tournamentProgress(tournament);
                return [
                    eventLink(tournament),
                    A.escape(eventFormat(tournament)),
                    A.escape(A.arenaName(tournament.arenaId)),
                    countLabel(progress.results.size, progress.total),
                    tournament.prize ? A.num(tournament.prize.pool) : "·",
                    A.escape(eventPhase(tournament, progress)),
                ];
            });
            target.innerHTML = rows.length
                ? A.table(
                      [
                          "tournament.name",
                          "tournament.format",
                          "common.arena",
                          "stats.games",
                          "prize.poolColumn",
                          "history.status",
                      ],
                      rows
                  )
                : A.empty("tournament.empty");
        }
        render();
        return {
            language: render,
            store(reason) {
                if (
                    [
                        "tournament",
                        "tournament-delete",
                        "automation-stop",
                        "import",
                        "external",
                        "match",
                        "history",
                        "reset",
                    ].includes(reason)
                )
                    render();
            },
        };
    }

    const fixtureStage = A.fixtureStage;
    function roundMarkup(swiss, progress, live) {
        return swiss.rounds
            .map((round) => {
                const rows = round.fixtures.map((fixture) => {
                    const match = progress.results.get(fixture.index),
                        current = live.get(fixture.index);
                    const status = match
                        ? A.matchLink(match) + " · " + A.escape(match.result)
                        : current?.live
                          ? A.linkBtn("live.watch", A.route("battle", current.record.id), "small", "play")
                          : tr("tournament.fixture.queued");
                    return [...pair(fixture), status];
                });
                if (round.bye)
                    rows.push([A.profileLink(round.bye.name, round.bye.playerId), tr("tournament.bye"), "+1"]);
                return `<details class="info" data-swiss-round="${round.round}"><summary>${A.txt(
                    "tournament.roundLabel",
                    {
                        round: A.num(round.round),
                    }
                )}</summary><div class="details-body">${A.table(["common.white", "common.black", "history.result"], rows)}</div></details>`;
            })
            .join("");
    }
    const scrollPositions = new Map();
    function dashboard(root, id) {
        const initial = A.tournamentById(id);
        if (!initial) {
            root.innerHTML = `${A.empty("tournament.missing")}${A.linkBtn("nav.tournaments", "#tournaments")}`;
            return;
        }
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${A.escape(initial.name)}</h1>
            <div class="actions">${initial.prize ? A.btn("prize.jump", "show-prizes", "", "cup") : ""}
                ${A.linkBtn("nav.watch", "#live", "", "play")} ${A.linkBtn("nav.tournaments", "#tournaments", "", "archive")}</div></header>
            <div class="tournament-progress stack">
                <div data-event-meta></div><div class="metrics" data-event-metrics></div>
                <p class="note" data-event-winner hidden></p>
                <p class="note warn" data-event-warning role="status" hidden></p>
                <div class="actions">
                    ${A.btn("tournament.pause", "tournament-pause")}${A.btn("tournament.resume", "tournament-resume", "primary", "play")}
                    ${A.btn("automation.emergencyStop", "stop-tournament", "danger")}
                    ${A.btn("club.archive", "archive-event", "", "download")}
                    ${A.btn("tournament.delete", "delete-tournament", "danger")}
                </div>
            </div>
            <p class="inline-error" data-error role="alert" hidden></p>
            <div class="track-tools" ${A.hasBracket(initial.format) || A.hasSwissRounds(initial.format) ? "" : "hidden"}>
                ${initial.roster.length > 16 ? `<input type="search" data-track-search data-aria="player.find" data-placeholder="player.find">` : ""}
                <label>${tr("watch.follow")} <select data-tracked>${A.keyOption("", "watch.none", A.followed(id))}${initial.roster.map((side) => A.option(side.playerId, side.name, A.followed(id))).join("")}</select></label>
                <button class="btn small" type="button" data-find hidden>${tr("watch.find")}</button>
                <div data-trail hidden></div></div>
            ${A.panel("tournament.bracketTitle", A.tournamentBracketControls(), { id: "event-bracket", icon: "cup" })}
            ${A.panel("tournament.swissTitle", '<div class="stack" data-event-swiss></div>', { id: "event-swiss", icon: "people" })}
            ${A.panel("tournament.readyGames", "<div data-event-queue></div>", { icon: "timer", flush: true })}
            ${A.panel("tournament.table", "<div data-tournament-table></div>", { icon: "cup", flush: true })}
            ${A.panel("stats.games", "<div data-event-results></div>", { icon: "archive", flush: true })}
            ${A.panel("prize.results", '<div class="stack" data-event-prizes></div>', { id: "event-prizes", icon: "cup" })}
            ${A.panel("nav.statistics", "<div data-event-report></div>", { id: "event-stats", icon: "chart" })}
            ${A.note("tournament.openTab")}`;
        let warningTimer;
        function updateWarning(event) {
            clearTimeout(warningTimer);
            const warning = el("[data-event-warning]");
            const retry = event.phase === "running" && A.tournamentRetry(id);
            warning.hidden = !event.pauseReason && !retry;
            if (retry) {
                warning.textContent = A.t("tournament.retry", {
                    cause: A.t("end." + retry.ended),
                    seconds: Math.max(1, Math.ceil((retry.due - Date.now()) / 1000)),
                    attempt: retry.attempt,
                });
                warningTimer = setTimeout(() => updateWarning(event), 1000);
            } else warning.textContent = event.pauseReason ? A.t("tournament.pauseReason." + event.pauseReason) : "";
        }
        const el = (selector) => A.query(root, selector);
        const bracketView = A.hasBracket(initial.format)
            ? A.mountTournamentBracket(el("#event-bracket"), initial, follow)
            : null;
        const select = el("[data-tracked]");
        const search = el("[data-track-search]");
        if (search)
            search.oninput = () => {
                const term = search.value.trim().toLocaleLowerCase(A.i18n.locale);
                for (const option of select.options)
                    option.hidden =
                        !!option.value &&
                        !option.selected &&
                        !option.text.toLocaleLowerCase(A.i18n.locale).includes(term);
            };
        const trail = el("[data-trail]");
        const find = el("[data-find]");
        function locate() {
            const path = A.playerPath(A.tournamentProgress(A.tournamentById(id)), select.value);
            bracketView?.locate(path.pending || path.nodes.at(-1));
        }
        function follow(player) {
            A.follow(id, player === A.followed(id) ? "" : player);
            select.value = A.followed(id);
            if (search) {
                search.value = "";
                search.oninput();
            }
            render("live");
        }
        select.onchange = () => {
            follow(select.value);
            if (select.value) locate();
        };
        find.onclick = locate;
        function tracking(progress, live) {
            const player = select.value;
            trail.hidden = !player;
            find.hidden = true;
            if (!player) return;
            const path = A.playerPath(progress, player);
            find.hidden = !path.nodes.length;
            const top = trail.querySelector("ol")?.scrollTop || 0;
            const history = [];
            const record = { wins: 0, draws: 0, losses: 0 };
            for (const game of progress.results.values()) {
                const color = A.playerColor(game, player);
                if (color) record[A.outcomeFor(game, color)]++;
            }
            const watch = (f) => {
                const match = f && live.get(f.index);
                return match?.live ? A.linkBtn("live.watch", A.route("battle", match.record.id), "small", "play") : "";
            };
            for (const round of progress.swiss?.rounds || []) {
                const f = round.fixtures.find((f) => A.playerColor(f, player));
                const game = f && progress.results.get(f.index);
                const opponent = f && (f.white.playerId === player ? f.black : f.white);
                const result = game
                    ? `<a href="${A.route("history", game.id)}">${tr({ wins: "watch.win", losses: "watch.loss", draws: "battle.result.draw" }[A.outcomeFor(game, A.playerColor(game, player))])}</a>`
                    : watch(f);
                if (opponent || round.bye?.playerId === player)
                    history.push(
                        `<li>${A.txt("tournament.roundLabel", { round: round.round })} · ${opponent ? A.escape(opponent.name) : tr("tournament.bye")} ${result}</li>`
                    );
            }
            for (const n of path.nodes) {
                const index = n.slots.findIndex((s) => s.side?.playerId === player);
                const opponent = n.slots[1 - index].side;
                const status = n.done
                    ? n.games.length
                        ? n.winner.playerId === player
                            ? "watch.win"
                            : "watch.loss"
                        : "tournament.bye"
                    : "watch.pending";
                history.push(`<li>${A.escape(A.t("tournament.bracket." + n.group))} ${n.stage} · ${opponent ? A.escape(opponent.name) : ""}
                    <strong>${n.games.length ? A.num(n.points[index], 1) + "–" + A.num(n.points[1 - index], 1) : ""} ${tr(status)}</strong>
                    ${!n.done ? watch(path.waiting) : ""}</li>`);
            }
            const rank = progress.swiss?.standings.findIndex((row) => row.side.playerId === player);
            const place = A.tournamentPlacements(A.tournamentById(id), progress).find(
                (row) => row.side.playerId === player
            );
            const wins = path.nodes.filter((n) => n.winner?.playerId === player && n.games.length).length;
            const status = place
                ? A.placementLabel(place.place, place.lastPlace)
                : path.active
                  ? tr("watch.pending")
                  : tr("watch.out");
            trail.innerHTML = `<strong>${A.escape(select.selectedOptions[0].text)} · ${status}</strong>
                ${rank >= 0 ? " · Swiss " + (rank + 1) + " · " + A.num(progress.swiss.standings[rank].points, 1) + " " + tr("tournament.points") : ""}
                <div>${path.nodes.length ? A.txt("watch.seriesWins", { n: wins }) + " · " : ""}${Object.keys(record)
                    .map((k) => tr("stats." + k) + " " + record[k])
                    .join(" · ")}</div>
                <ol>${history.join("")}</ol>`;
            trail.querySelector("ol").scrollTop = top;
        }
        const prizePanel = el("#event-prizes"),
            prizeHeading = A.query(prizePanel, "h2");
        prizeHeading.tabIndex = -1;
        let busy = false,
            lastPrizes,
            page = 0,
            swissPage = -1,
            resultPage = 0,
            cached;
        el("#event-bracket").hidden = !bracketView;
        el("[data-event-swiss]").addEventListener("change", (e) => {
            if (e.target.matches("[data-round-select]")) {
                swissPage = Number(e.target.value);
                render();
            }
        });
        function render(part = "") {
            const event = A.tournamentById(id);
            if (!event) {
                location.hash = "#tournaments";
                return;
            }
            const progress = A.tournamentProgress(event);
            el("#event-swiss").hidden = !progress.swiss;
            if (cached?.progress !== progress || cached.lang !== A.i18n.language) {
                cached = {
                    progress,
                    lang: A.i18n.language,
                    report: A.eventReport(event, progress, A.store.ratings.changes),
                };
                el("[data-event-report]").innerHTML = A.eventMarkup(cached.report);
            }
            const active = A.currentMatches().filter(
                (match) => (match.live || match.saving) && match.record.event?.tournamentId === id
            );
            const byFixture = new Map(active.map((match) => [match.record.event.fixture, match]));
            const phase = eventPhase(event, progress);
            const expanded = el("[data-event-meta] details")?.open;
            if (!part) {
                el("[data-event-meta]").innerHTML = `<div class="actions tournament-meta">
                <strong>${A.escape(eventFormat(event))} · ${A.escape(A.arenaName(event.arenaId))} ${A.escape(A.controlLabel(event.control))}</strong>
                <span class="badge${event.rated ? " gold" : ""}">${tr(event.rated ? "mode.rated" : "mode.friendly")}</span>
                <span class="tournament-state">${A.escape(phase)}</span>
                ${event.rated ? `<a href="${A.route("leaderboard", event.arenaId)}">${tr("nav.leaderboard")}</a>` : ""}
            </div>`;
                if (event.entry) {
                    const meta = el("[data-event-meta]");
                    meta.insertAdjacentHTML(
                        "beforeend",
                        `<details class="info" ${expanded ? "open" : ""}><summary>${tr("club.admission")} · ${A.escape(A.arenaName(event.entry.arena))}</summary>
                    <div class="details-body">${Object.entries(event.entry)
                        .filter(([k, v]) => v && k !== "arena")
                        .map(([k, v]) => A.txt("club." + k) + (v === true ? "" : " " + A.num(v)))
                        .join(" · ")}
                    <div data-admission></div></div></details>`
                    );
                    const disclosure = A.query(meta, "details"),
                        area = A.query(meta, "[data-admission]");
                    const fill = () => {
                        if (disclosure.open && !area.childElementCount)
                            area.innerHTML = A.table(
                                ["common.player", "rating.arenaElo", "stats.games"],
                                event.qualified.map((s) => [
                                    A.profileLink(A.playerById(s.playerId)?.name || s.playerId, s.playerId),
                                    A.num(s.elo),
                                    A.num(s.games),
                                ])
                            );
                    };
                    disclosure.ontoggle = fill;
                    fill();
                }
            }
            if (part !== "table" && part !== "results") {
                el("[data-event-metrics]").innerHTML =
                    A.metric("tournament.done", countLabel(progress.results.size, progress.total)) +
                    A.metric("tournament.running", A.num(active.filter((match) => match.live).length)) +
                    A.metric("tournament.round", fixtureStage(progress.nextFixture)) +
                    A.metric("tournament.roster", A.num(event.roster.length));
                if (!part) {
                    const winner = el("[data-event-winner]");
                    winner.hidden = !progress.champion;
                    if (progress.champion)
                        winner.innerHTML = `${tr("tournament.winner")} <strong>${A.profileLink(progress.champion.name, progress.champion.playerId)}</strong>`;
                    updateWarning(event);
                    const pause = el('[data-action="tournament-pause"]'),
                        resume = el('[data-action="tournament-resume"]');
                    const stop = el('[data-action="stop-tournament"]'),
                        remove = el('[data-action="delete-tournament"]');
                    pause.hidden = progress.complete || event.phase !== "running";
                    resume.hidden = progress.complete || event.phase !== "paused";
                    stop.hidden = progress.complete || event.phase === "finished" || event.pauseReason === "emergency";
                    pause.disabled = resume.disabled = stop.disabled = remove.disabled = busy;
                    const prizes = el("[data-event-prizes]");
                    const budget = A.prizeBudget(event.prize, event.roster.length);
                    prizePanel.hidden = !event.prize && !progress.complete;
                    const prizeMarkup =
                        (event.prize
                            ? `<div class="prize-summary">
                ${A.metric("prize.poolColumn", A.num(event.prize.pool))}
                <div><strong>${tr("prize.option." + event.prize.split)}</strong>
                    <div class="subtle">${tr(A.prizeSplitHint(event.prize.split, event.roster.length))}</div></div></div>
                ${budget ? A.prizeBudgetMarkup(budget) : ""}
                ${progress.complete ? "" : `<p class="subtle">${tr("prize.pending")}</p>`}`
                            : "") + (progress.complete ? A.prizeTable(event, progress, budget) : "");
                    if (prizeMarkup !== lastPrizes) {
                        lastPrizes = prizeMarkup;
                        prizes.innerHTML = prizeMarkup;
                    }
                }
                const queue = progress.waiting.map((fixture) => {
                    const live = byFixture.get(fixture.index),
                        attempt = progress.attempts.get(fixture.index);
                    const status = live
                        ? live.live
                            ? "live"
                            : "saving"
                        : attempt?.status === "interrupted"
                          ? "retry"
                          : "queued";
                    const link = live
                        ? A.linkBtn("nav.watch", A.route("battle", live.record.id), "small", "play")
                        : attempt
                          ? A.linkBtn("history.replay", A.route("history", attempt.id), "small")
                          : "";
                    return [
                        A.escape(fixtureStage(fixture)) + (fixture.tiebreak ? " · " + tr("tournament.tiebreak") : ""),
                        ...pair(fixture),
                        A.txt("tournament.fixture." + status),
                        link,
                    ];
                });
                el("[data-event-queue]").innerHTML = queue.length
                    ? A.table(
                          ["tournament.round", "common.white", "common.black", "history.status", "history.match"],
                          queue
                      )
                    : A.empty("tournament.queueEmpty");
                const swiss = el("[data-event-swiss]");
                tracking(progress, byFixture);
                bracketView?.show(progress.bracket, byFixture);
                if (progress.swiss) {
                    const opened = new Set(
                        A.list(swiss, "details[open]").map((node) => Number(node.dataset.swissRound))
                    );
                    const lastRound = Number(A.list(swiss, "details").at(-1)?.dataset.swissRound || 0);
                    const rounds = progress.swiss.rounds;
                    const paged = event.roster.length > 64;
                    const pageRound = rounds[swissPage] || rounds.at(-1);
                    swiss.innerHTML = paged
                        ? A.field(
                              "tournament.round",
                              "<select data-round-select>" +
                                  rounds.map((r, i) => A.option(i, A.num(r.round), pageRound.round - 1)).join("") +
                                  "</select>"
                          ) + roundMarkup({ rounds: [pageRound] }, progress, byFixture)
                        : roundMarkup(progress.swiss, progress, byFixture);
                    for (const detail of A.list(swiss, "details")) {
                        const round = Number(detail.dataset.swissRound);
                        detail.open =
                            paged ||
                            opened.has(round) ||
                            (round > lastRound && round === progress.swiss.rounds.at(-1).round);
                    }
                }
            }
            if (part === "live") return;
            if (part !== "results") {
                const official = new Map(
                    A.tournamentPlacements(event, progress).map((r) => [r.side.playerId, r.place])
                );
                const knockout = progress.complete && A.hasBracket(event.format);
                const ordered = knockout
                    ? A.tournamentTable(event, progress.results).sort(
                          (a, b) => official.get(a.side.playerId) - official.get(b.side.playerId)
                      )
                    : progress.swiss?.standings || A.tournamentTable(event, progress.results);
                const pager = A.paginate(ordered, page, 64);
                page = pager.active;
                const standings = pager.rows.map((entry, i) => [
                    A.num(official.get(entry.side.playerId) || page * 64 + i + 1),
                    A.dot(entry.side) + A.profileLink(entry.side.name, entry.side.playerId),
                    "<strong>" + A.num(entry.points, 1) + "</strong>",
                    ...(progress.swiss && !knockout ? [A.num(entry.buchholz, 1), A.num(entry.byes)] : []),
                    A.num(entry.games),
                    A.num(entry.wins),
                    A.num(entry.draws),
                    A.num(entry.losses),
                    event.rated ? A.escape(A.ratingText(A.arenaElo(event.arenaId, entry.side))) : "·",
                ]);
                el("[data-tournament-table]").innerHTML =
                    A.table(
                        [
                            "rating.place",
                            "common.player",
                            "tournament.points",
                            ...(progress.swiss && !knockout ? ["tournament.buchholz", "tournament.byes"] : []),
                            "stats.games",
                            "stats.w",
                            "stats.d",
                            "stats.l",
                            "rating.arenaElo",
                        ],
                        standings
                    ) + pager.html;
                pager.enable(el("[data-tournament-table]"));
            }
            if (part === "table") return;
            const resultPager = A.paginate(
                [...progress.results.entries()].sort(([, a], [, b]) => A.byFinish(b, a)),
                resultPage,
                32
            );
            resultPage = resultPager.active;
            const results = resultPager.rows.map(([ordinal, record]) => [
                A.escape(fixtureStage(progress.fixtures.get(ordinal))),
                A.matchLink(record),
                A.escape(record.result),
                A.escape(A.date(record.endedAt, true)),
            ]);
            el("[data-event-results]").innerHTML = results.length
                ? A.table(["tournament.round", "history.match", "history.result", "common.date"], results) +
                  resultPager.html
                : A.empty("empty.matches");
            resultPager.enable(el("[data-event-results]"));
        }
        A.onAction(root, async (action, node) => {
            if (["event-xlsx", "event-csv", "event-html"].includes(action)) {
                node.disabled = true;
                try {
                    await A.exportEvent(action, A.tournamentById(id), cached.report);
                } catch (error) {
                    A.notice(A.errorText(error), "warn");
                } finally {
                    node.disabled = false;
                }
                return;
            }
            if (action === "previous" || action === "next") {
                if (node.closest("[data-event-results]")) resultPage += action === "next" ? 1 : -1;
                else page += action === "next" ? 1 : -1;
                render(node.closest("[data-event-results]") ? "results" : "table");
                return;
            }
            if (action === "archive-event") {
                A.exportJSON("chess-arena-" + id + ".json", await A.store.backup(id), 0);
                return;
            }
            if (action === "show-prizes") {
                render();
                prizeHeading.focus({ preventScroll: true });
                prizePanel.scrollIntoView({ block: "start" });
                return;
            }
            if (
                !["tournament-pause", "tournament-resume", "stop-tournament", "delete-tournament"].includes(action) ||
                busy
            )
                return;
            busy = true;
            render();
            try {
                if (action === "delete-tournament") {
                    if (!(await A.confirm("tournament.confirmDelete"))) return;
                    await A.store.deleteTournament(id);
                    A.notice("tournament.deleted");
                    if (root.isConnected) location.hash = "#tournaments";
                } else if (action === "stop-tournament") await A.store.emergencyStop("tournament", id);
                else await A.store.tournamentPhase(id, action === "tournament-pause" ? "paused" : "running");
                A.formError(root, null);
            } catch (error) {
                A.formError(root, A.errorText(error));
            } finally {
                busy = false;
                if (root.isConnected) render();
            }
        });
        let frame,
            full = false;
        function schedule(all) {
            full ||= all;
            frame ??= requestAnimationFrame(() => {
                frame = null;
                render(full ? "" : "live");
                full = false;
            });
        }
        render();
        if (scrollPositions.has(id))
            requestAnimationFrame(() => {
                if (root.isConnected) window.scrollTo(0, scrollPositions.get(id));
            });
        return {
            language: () => render(),
            active(match) {
                if (match?.record.event?.tournamentId === id) schedule(false);
            },
            destroy() {
                clearTimeout(warningTimer);
                scrollPositions.set(id, window.scrollY);
                cancelAnimationFrame(frame);
                bracketView?.destroy();
            },
            store(reason) {
                if (
                    [
                        "match",
                        "tournament",
                        "tournament-delete",
                        "automation-stop",
                        "external",
                        "import",
                        "history",
                        "reset",
                    ].includes(reason)
                ) {
                    const event = A.tournamentById(id);
                    if (
                        reason !== "match" ||
                        !event ||
                        initial.rated ||
                        A.tournamentProgress(event) !== cached?.progress
                    )
                        schedule(true);
                }
            },
        };
    }
    A.pages.tournaments = (root, id) =>
        id === "new" ? A.tournamentWizard(root) : id ? dashboard(root, id) : lobby(root);
})(Arena);
