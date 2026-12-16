(function (A) {
    "use strict";
    const tr = A.label;
    const eventFormat = event => A.t("tournament.format." + event.format);
    const eventPhase = (event, progress) => A.t("tournament.phase." + (progress.complete ? "finished" : event.phase));
    const eventLink = event => `<a href="${A.route("tournaments", event.id)}">${A.escape(event.name)}</a>`;
    const pair = fixture => [A.escape(fixture.white.name), A.escape(fixture.black.name)];
    const countLabel = (done, total) => total === null ? A.num(done) : A.num(done) + " / " + (total === Infinity ? "∞" : A.num(total));
    const formatOptions = selected => A.tournamentFormats.map(id =>
        A.keyOption(id, "tournament.format." + id, selected)).join("");
    const seriesName = length => A.t("tournament.seriesLabel", { length: A.num(length) });
    const seriesFields = () => Object.entries(A.defaults.series).map(([stage, length]) =>
        A.field("tournament.series." + stage, `<select name="series-${stage}">${A.seriesLengths.map(value =>
            A.option(value, seriesName(value), length)).join("")}</select>`)).join("");
    const splitHint = (split, participants) => "prize.split." + (split === "podium" && participants === 2 ? "two" : split);
    const prizeOptions = (splits, group) => `<optgroup label="${A.txt(group)}" data-group-label="${group}">${splits.map(split =>
        A.keyOption(split, "prize.option." + split, "balanced")).join("")}</optgroup>`;
    const prizeBudgetMarkup = budget => `<div class="metrics prize-budget">${A.prizeComponents.map(key =>
        A.metric("prize.part." + key, A.num(budget[key]))).join("")}</div>`;

    function legacyPrizeRows(rows, prize) {
        const byPlace = new Map();
        for (const row of rows) {
            if (!byPlace.has(row.place)) byPlace.set(row.place, []);
            byPlace.get(row.place).push(row);
        }
        return [...byPlace.values()].map(group => {
            const first = group[0];
            const perPlayer = group.every(row => row.earnings === first.earnings);
            const players = group.map(row => {
                const link = A.profileLink(row.side.name, row.side.playerId);
                return prize && !perPlayer ? link + " (" + A.num(row.earnings) + ")" : link;
            }).join(", ");
            let credits = "";
            if (prize) {
                if (!perPlayer) credits = A.txt("prize.groupTotal", { amount: A.num(group.reduce((sum, row) => sum + row.earnings, 0)) });
                else credits = group.length > 1 ? A.txt("prize.each", { amount: A.num(first.earnings) }) : A.num(first.earnings);
            }
            return [A.placementLabel(first.place, first.lastPlace), players, ...(prize ? [credits] : [])];
        });
    }
    function prizeTable(event, progress, budget) {
        const rows = A.tournamentPlacements(event, progress);
        const headers = ["rating.place", "common.player", ...(event.prize ? ["prize.earnings"] : [])];
        if (!budget) return A.table(headers, legacyPrizeRows(rows, event.prize));
        const components = A.prizeComponents.filter(key => budget[key]);
        const detailed = components.length > 1;
        const showRate = A.prizePresets[event.prize.split][2] > 0;
        const result = rows.map((row, index) => {
            const placement = A.placementLabel(row.place, row.lastPlace);
            const rate = row.score === null ? A.txt("common.na") : A.percent(row.score / 1000);
            const details = [
                ...(showRate ? [["prize.score", rate]] : []),
                ...(detailed ? components.map(key => ["prize.part." + key, A.num(row.breakdown[key])]) : [])
            ];
            const mobile = details.length ? `<details class="prize-mobile-detail"><summary>${tr("prize.details")}</summary>
                <dl>${details.map(([key, value]) => `<dt>${tr(key)}</dt><dd>${value}</dd>`).join("")}</dl></details>` : "";
            return [
                rows[index - 1]?.place === row.place ? `<span class="sr-only">${placement}</span>` : placement,
                A.profileLink(row.side.name, row.side.playerId) + mobile,
                `<strong class="prize-total">${A.num(row.earnings)}</strong>`,
                ...details.map(([, value]) => value)
            ];
        });
        return A.table([...headers, ...(showRate ? ["prize.score"] : []),
            ...(detailed ? components.map(key => "prize.part." + key) : [])], result, "prize-table");
    }

    function wizard(root) {
        const picked = A.pendingTournamentPlayers;
        A.pendingTournamentPlayers = null;
        const eligible = () => A.players().filter(player => !player.archived);
        const selected = new Set(picked || eligible().slice(0, 6).map(player => player.id));
        const settings = A.store.data.settings;
        const arenaId = A.ratedArenas.includes(settings.arena) ? settings.arena : "blitz";
        const parallel = A.autoTableLimit();
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("tournament.new")}</h1>
            ${A.linkBtn("nav.tournaments", "#tournaments", "", "archive")}</header>
            <form class="stack" id="tournament-form">
                ${A.panel("tournament.options", `<div class="stack">
                    ${A.field("tournament.name", `<input name="name" maxlength="64" required
                        value="${A.txt("tournament.autoName", { number: A.store.data.tournaments.length + 1 })}">`)}
                    <div class="form-grid three">
                        ${A.field("tournament.format", `<select name="format">${formatOptions("round-robin")}</select>`)}
                        ${A.field("common.arena", `<select name="arena">${A.arenaOptions(arenaId, false)}</select>`)}
                        ${A.field("common.tempo", '<select name="tempo"></select>')}
                    </div>
                    <div class="form-grid three">
                        <div data-legs>${A.numberField("legs", "tournament.legs", 1, 1, 4)}</div>
                        <div data-swiss-rounds>${A.numberField("rounds", "tournament.swissRounds", 3, 1, 9)}</div>
                        ${A.numberField("parallel", "tournament.parallel", parallel, 1, parallel)}
                        ${A.toggle("rated", "tournament.rated", true)}
                    </div>
                    <p class="note" data-format-hint></p>
                    <fieldset class="fieldset stack" data-series-options><legend>${tr("tournament.series")}</legend>
                        <div class="form-grid three">${seriesFields()}</div>
                        <p class="subtle">${tr("tournament.seriesHint")}</p>
                    </fieldset>
                </div>`, { icon: "cog" })}
                <fieldset class="fieldset stack" data-prize-options><legend>${tr("prize.title")}</legend>
                    <div class="form-grid two">
                        ${A.numberField("prizePool", "prize.poolField", 0, 0, A.maxPrizePool)}
                        ${A.field("prize.distribution", `<select name="prizeSplit">${prizeOptions(Object.keys(A.prizePresets), "prize.group.new")}
                            ${prizeOptions(A.prizeSplits.filter(split => !A.own(A.prizePresets, split)), "prize.group.classic")}</select>`)}
                    </div>
                    <p class="subtle" data-prize-hint></p>
                    <div class="stack" data-prize-preview hidden></div>
                </fieldset>
                ${A.panel("tournament.roster", `<div class="stack">
                    <div class="actions">
                        ${A.btn("tournament.selectAll", "select-all", "small")}
                        ${A.btn("tournament.selectNone", "select-none", "small")}
                        ${A.linkBtn("bulk.title", "#creator/bulk", "small", "add")}
                    </div>
                    <div class="roster-picks" data-picks></div>
                    <p class="subtle" data-count></p>
                </div>`, { icon: "people" })}
                <p class="inline-error" data-error role="alert" hidden></p>
                <div class="actions"><button type="submit" class="btn primary">${A.icon("play")}${tr("tournament.start")}</button>
                    ${A.linkBtn("common.cancel", "#tournaments")}</div>
            </form>`;
        const form = A.query(root, "form"), fields = form.elements;
        const panel = A.query(form, "[data-picks]");
        const seriesOptions = A.query(form, "[data-series-options]"), prizeFieldset = A.query(form, "[data-prize-options]");
        const preview = A.query(form, "[data-prize-preview]");
        let submitting = false;
        function syncControl(keep) {
            const controls = A.arenas[fields.arena.value].controls;
            const preferred = keep || fields.tempo.value || settings.tempo;
            fields.tempo.innerHTML = controls.map(control =>
                A.option(control.id, A.controlLabel(control), preferred)).join("");
        }
        function syncRoster() {
            const players = eligible();
            const known = new Set(players.map(player => player.id));
            for (const id of selected) if (!known.has(id)) selected.delete(id);
            panel.innerHTML = players.length ? players.map(player => `<label class="roster-pick">
                <input type="checkbox" name="entrant" value="${A.escape(player.id)}"${selected.has(player.id) ? " checked" : ""}>
                ${A.avatar(player.avatar, 22, player.color)}
                <span><strong>${A.escape(player.name)}</strong><small>${A.escape(A.styleName(player.personality.preset))}</small></span>
            </label>`).join("") : A.empty("empty.players");
        }
        function update() {
            const format = fields.format.value, roundRobin = format === "round-robin", swiss = A.hasSwissRounds(format);
            A.query(form, "[data-legs]").hidden = !roundRobin;
            fields.legs.disabled = !roundRobin;
            const count = selected.size;
            seriesOptions.hidden = seriesOptions.disabled = !A.hasBracket(format);
            prizeFieldset.hidden = prizeFieldset.disabled = format === "cycle";
            const pool = Number(fields.prizePool.value), split = fields.prizeSplit.value;
            fields.prizeSplit.disabled = !pool;
            const needsMore = !prizeFieldset.disabled && pool > 0 && pool < A.minimumPrizePool(split, count);
            const error = needsMore ? A.t("prize.minimumAll", { count: A.num(count) }) : "";
            fields.prizePool.setCustomValidity(error);
            A.query(form, "[data-prize-hint]").textContent = error || A.t(pool ? splitHint(split, count) : "prize.optional");
            preview.hidden = prizeFieldset.disabled || !pool || count < 2 || !fields.prizePool.validity.valid;
            if (!preview.hidden) {
                const budget = A.prizeBudget({ pool, split }, count);
                let markup;
                if (budget) {
                    markup = prizeBudgetMarkup(budget) + `<p class="subtle">${A.txt("prize.minimumPerPlayer", {
                        amount: A.num(Math.floor(budget.participation / count))
                    })}</p>`;
                } else {
                    const awards = A.prizesByPlace({ pool, split }, count);
                    markup = `<p class="subtle">${A.txt("prize.allPreview", {
                        first: A.num(awards[0]), last: A.num(awards[count - 1] ?? 0)
                    })}</p>`;
                }
                if (preview.innerHTML !== markup) preview.innerHTML = markup;
            }
            fields.rounds.disabled = !swiss;
            A.query(form, "[data-swiss-rounds]").hidden = !swiss;
            fields.rounds.max = String(A.swissRoundLimit(count));
            if (Number(fields.rounds.value) > Number(fields.rounds.max)) fields.rounds.value = fields.rounds.max;
            const games = roundRobin ? count * (count - 1) / 2 * Number(fields.legs.value) :
                swiss ? Math.floor(count / 2) * Number(fields.rounds.value) : null;
            A.query(form, "[data-count]").textContent = A.t(games || format === "cycle" ? "tournament.preview" : "tournament.playersPreview", {
                players: A.num(count), games: games === null ? "∞" : A.num(games)
            });
            A.query(form, "[data-format-hint]").textContent = A.t("tournament.hint." + format) +
                (format === "single-elimination" && count >= 4 ? " " + A.t("tournament.bronzeHint") : "");
            A.query(form, "[type=submit]").disabled = submitting || count < (format === "swiss-playoff" ? 4 : 2);
            for (const input of A.list(panel, "input")) input.disabled = count >= A.maxTournamentPlayers && !input.checked;
        }
        form.addEventListener("change", event => {
            const field = event.target;
            if (field.name === "entrant") {
                if (field.checked && selected.size < A.maxTournamentPlayers) selected.add(field.value);
                else selected.delete(field.value);
            }
            if (field.name === "arena") syncControl();
            update();
        });
        form.addEventListener("input", update);
        A.onAction(form, action => {
            if (action !== "select-all" && action !== "select-none") return;
            selected.clear();
            if (action === "select-all") for (const player of eligible().slice(0, A.maxTournamentPlayers)) selected.add(player.id);
            syncRoster();
            update();
        });
        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (submitting) return;
            submitting = true;
            update();
            A.formError(form, null);
            try {
                const arenaId = fields.arena.value;
                const tournament = await A.createTournament({
                    name: fields.name.value, arenaId, control: A.arenas[arenaId].controls.find(control => control.id === fields.tempo.value),
                    ids: [...selected], format: fields.format.value, legs: Number(fields.legs.value), rounds: Number(fields.rounds.value),
                    series: seriesOptions.disabled ? null : Object.fromEntries(Object.keys(A.defaults.series).map(stage =>
                        [stage, Number(fields["series-" + stage].value)])),
                    prize: prizeFieldset.disabled || !Number(fields.prizePool.value) ? null :
                        { pool: Number(fields.prizePool.value), split: fields.prizeSplit.value },
                    parallel: Number(fields.parallel.value), rated: fields.rated.checked
                });
                location.hash = A.route("tournaments", tournament.id);
            } catch (error) { A.formError(form, A.errorText(error)); }
            finally { submitting = false; update(); }
        });
        syncControl();
        syncRoster();
        update();
        return {
            language() { syncControl(); syncRoster(); update(); },
            store(reason) { if (["import", "external", "players"].includes(reason)) { syncRoster(); update(); } }
        };
    }

    function lobby(root) {
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("nav.tournaments")}</h1>
            <div class="actions">${A.linkBtn("bulk.title", "#creator/bulk", "", "people")}
                ${A.linkBtn("nav.queues", "#queues", "", "play")}
                ${A.linkBtn("tournament.new", "#tournaments/new", "primary", "add")}</div></header>
            <p class="page-intro">${tr("tournament.intro")}</p>
            ${A.panel("nav.tournaments", '<div data-tournaments></div>', { icon: "cup", flush: true })}
            ${A.note("tournament.openTab")}`;
        const target = A.query(root, "[data-tournaments]");
        function render() {
            const list = [...A.store.data.tournaments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const rows = list.map(tournament => {
                const progress = A.tournamentProgress(tournament);
                return [eventLink(tournament), A.escape(eventFormat(tournament)), A.escape(A.arenaName(tournament.arenaId)),
                    countLabel(progress.results.size, progress.total), tournament.prize ? A.num(tournament.prize.pool) : "·",
                    A.escape(eventPhase(tournament, progress))];
            });
            target.innerHTML = rows.length ? A.table(["tournament.name", "tournament.format", "common.arena", "stats.games",
                "prize.poolColumn", "history.status"], rows)
                : A.empty("tournament.empty");
        }
        render();
        return { language: render, store(reason) {
            if (["tournament", "tournament-delete", "automation-stop", "import", "external", "match", "history", "reset"].includes(reason)) render();
        } };
    }

    function fixtureStage(fixture) {
        if (fixture?.bracket === "bronze") return A.t("tournament.bracket.bronze");
        return fixture?.bracket ? A.t("tournament.bracket." + fixture.bracket) + " · " + A.num(fixture.round) :
            A.num(fixture?.round ?? null);
    }
    function roundMarkup(swiss, progress, live) {
        return swiss.rounds.map(round => {
            const rows = round.fixtures.map(fixture => {
                const match = progress.results.get(fixture.index), current = live.get(fixture.index);
                const status = match ? A.matchLink(match) + " · " + A.escape(match.result) : current?.live ?
                    A.linkBtn("live.watch", A.route("battle", current.record.id), "small", "play") : tr("tournament.fixture.queued");
                return [...pair(fixture), status];
            });
            if (round.bye) rows.push([A.profileLink(round.bye.name, round.bye.playerId), tr("tournament.bye"), "+1"]);
            return `<details class="info" data-swiss-round="${round.round}"><summary>${A.txt("tournament.roundLabel", {
                round: A.num(round.round)
            })}</summary><div class="details-body">${A.table(["common.white", "common.black", "history.result"], rows)}</div></details>`;
        }).join("");
    }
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
                <p class="note warn" data-event-warning hidden></p>
                <div class="actions">
                    ${A.btn("tournament.pause", "tournament-pause")}${A.btn("tournament.resume", "tournament-resume", "primary", "play")}
                    ${A.btn("automation.emergencyStop", "stop-tournament", "danger")}
                    ${A.btn("tournament.delete", "delete-tournament", "danger")}
                </div>
            </div>
            <p class="inline-error" data-error role="alert" hidden></p>
            ${A.panel("tournament.bracketTitle", A.tournamentBracketControls(), { id: "event-bracket", icon: "cup" })}
            ${A.panel("tournament.swissTitle", '<div class="stack" data-event-swiss></div>', { id: "event-swiss", icon: "people" })}
            ${A.panel("prize.results", '<div class="stack" data-event-prizes></div>', { id: "event-prizes", icon: "cup" })}
            ${A.panel("tournament.readyGames", '<div data-event-queue></div>', { icon: "timer", flush: true })}
            ${A.panel("tournament.table", '<div data-tournament-table></div>', { icon: "cup", flush: true })}
            ${A.panel("tournament.recent", '<div data-event-results></div>', { icon: "archive", flush: true })}
            ${A.note("tournament.openTab")}`;
        const el = selector => A.query(root, selector);
        const bracketView = A.hasBracket(initial.format) ? A.mountTournamentBracket(el("#event-bracket")) : null;
        const prizePanel = el("#event-prizes"), prizeHeading = A.query(prizePanel, "h2");
        prizeHeading.tabIndex = -1;
        let busy = false, lastPrizes;
        function render() {
            const event = A.tournamentById(id);
            if (!event) { location.hash = "#tournaments"; return; }
            const progress = A.tournamentProgress(event);
            const active = A.currentMatches().filter(match =>
                (match.live || match.saving) && match.record.event?.tournamentId === id);
            const byFixture = new Map(active.map(match => [match.record.event.fixture, match]));
            const phase = eventPhase(event, progress);
            el("[data-event-meta]").innerHTML = `<div class="actions tournament-meta">
                <strong>${A.escape(eventFormat(event))} · ${A.escape(A.arenaName(event.arenaId))} ${A.escape(A.controlLabel(event.control))}</strong>
                <span class="badge${event.rated ? " gold" : ""}">${tr(event.rated ? "mode.rated" : "mode.friendly")}</span>
                <span class="tournament-state">${A.escape(phase)}</span>
                ${event.rated ? `<a href="${A.route("leaderboard", event.arenaId)}">${tr("nav.leaderboard")}</a>` : ""}
            </div>`;
            el("[data-event-metrics]").innerHTML =
                A.metric("tournament.done", countLabel(progress.results.size, progress.total)) +
                A.metric("tournament.running", A.num(active.filter(match => match.live).length)) +
                A.metric("tournament.round", fixtureStage(progress.nextFixture)) +
                A.metric("tournament.roster", A.num(event.roster.length));
            const winner = el("[data-event-winner]");
            winner.hidden = !progress.champion;
            if (progress.champion) winner.innerHTML = `${tr("tournament.winner")} <strong>${A.profileLink(progress.champion.name, progress.champion.playerId)}</strong>`;
            const warning = el("[data-event-warning]");
            warning.hidden = !event.pauseReason;
            warning.textContent = event.pauseReason ? A.t("tournament.pauseReason." + event.pauseReason) : "";
            const pause = el('[data-action="tournament-pause"]'), resume = el('[data-action="tournament-resume"]');
            const stop = el('[data-action="stop-tournament"]'), remove = el('[data-action="delete-tournament"]');
            pause.hidden = progress.complete || event.phase !== "running";
            resume.hidden = progress.complete || event.phase !== "paused";
            stop.hidden = progress.complete || event.phase === "finished" || event.pauseReason === "emergency";
            pause.disabled = resume.disabled = stop.disabled = remove.disabled = busy;
            const prizes = el("[data-event-prizes]");
            const budget = A.prizeBudget(event.prize, event.roster.length);
            prizePanel.hidden = !event.prize && !progress.complete;
            const prizeMarkup = (event.prize ? `<div class="prize-summary">
                ${A.metric("prize.poolColumn", A.num(event.prize.pool))}
                <div><strong>${tr("prize.option." + event.prize.split)}</strong>
                    <div class="subtle">${tr(splitHint(event.prize.split, event.roster.length))}</div></div></div>
                ${budget ? prizeBudgetMarkup(budget) : ""}
                ${progress.complete ? "" : `<p class="subtle">${tr("prize.pending")}</p>`}` : "") +
                (progress.complete ? prizeTable(event, progress, budget) : "");
            if (prizeMarkup !== lastPrizes) { lastPrizes = prizeMarkup; prizes.innerHTML = prizeMarkup; }
            const queue = progress.waiting.map(fixture => {
                const live = byFixture.get(fixture.index), attempt = progress.attempts.get(fixture.index);
                const status = live ? (live.live ? "live" : "saving") :
                    attempt?.status === "interrupted" ? "retry" : "queued";
                const link = live ? A.linkBtn("nav.watch", A.route("battle", live.record.id), "small", "play") :
                    attempt ? A.linkBtn("history.replay", A.route("history", attempt.id), "small") : "";
                return [A.escape(fixtureStage(fixture)) + (fixture.tiebreak ? " · " + tr("tournament.tiebreak") : ""),
                    ...pair(fixture), A.txt("tournament.fixture." + status), link];
            });
            el("[data-event-queue]").innerHTML = queue.length ?
                A.table(["tournament.round", "common.white", "common.black", "history.status", "history.match"], queue) : A.empty("tournament.queueEmpty");
            const swiss = el("[data-event-swiss]");
            el("#event-bracket").hidden = !A.hasBracket(event.format);
            el("#event-swiss").hidden = !progress.swiss;
            bracketView?.show(progress.bracket, byFixture);
            if (progress.swiss) {
                const opened = new Set(A.list(swiss, "details[open]").map(node => Number(node.dataset.swissRound)));
                const lastRound = Number(A.list(swiss, "details").at(-1)?.dataset.swissRound || 0);
                swiss.innerHTML = roundMarkup(progress.swiss, progress, byFixture);
                for (const detail of A.list(swiss, "details")) {
                    const round = Number(detail.dataset.swissRound);
                    detail.open = opened.has(round) || round > lastRound && round === progress.swiss.rounds.at(-1).round;
                }
            }
            const standings = (progress.swiss?.standings || A.tournamentTable(event, progress.results)).map((entry, i) => [
                A.num(i + 1), A.profileLink(entry.side.name, entry.side.playerId), "<strong>" + A.num(entry.points, 1) + "</strong>",
                ...(progress.swiss ? [A.num(entry.buchholz, 1), A.num(entry.byes)] : []),
                A.num(entry.games), A.num(entry.wins), A.num(entry.draws), A.num(entry.losses),
                event.rated ? A.escape(A.ratingText(A.arenaElo(event.arenaId, entry.side))) : "·"
            ]);
            el("[data-tournament-table]").innerHTML = A.table(["rating.place", "common.player", "tournament.points",
                ...(progress.swiss ? ["tournament.buchholz", "tournament.byes"] : []),
                "stats.games", "stats.w", "stats.d", "stats.l", "rating.arenaElo"], standings);
            const results = [...progress.results.entries()].sort(([, a], [, b]) => A.byFinish(b, a)).slice(0, 20).map(([ordinal, record]) => [
                A.escape(fixtureStage(progress.fixtures.get(ordinal))),
                A.matchLink(record), A.escape(record.result), A.escape(A.date(record.endedAt, true))
            ]);
            el("[data-event-results]").innerHTML = results.length ?
                A.table(["tournament.round", "history.match", "history.result", "common.date"], results) : A.empty("empty.matches");
        }
        A.onAction(root, async action => {
            if (action === "show-prizes") {
                prizeHeading.focus({ preventScroll: true });
                prizePanel.scrollIntoView({ block: "start" });
                return;
            }
            if (!["tournament-pause", "tournament-resume", "stop-tournament", "delete-tournament"].includes(action) || busy) return;
            busy = true;
            render();
            try {
                if (action === "delete-tournament") {
                    if (!await A.confirm("tournament.confirmDelete")) return;
                    await A.store.deleteTournament(id);
                    A.notice("tournament.deleted");
                    if (root.isConnected) location.hash = "#tournaments";
                } else if (action === "stop-tournament") await A.store.emergencyStop("tournament", id);
                else await A.store.tournamentPhase(id, action === "tournament-pause" ? "paused" : "running");
                A.formError(root, null);
            } catch (error) { A.formError(root, A.errorText(error)); }
            finally { busy = false; if (root.isConnected) render(); }
        });
        render();
        return {
            language: render, active: render, engine: render,
            destroy() { bracketView?.destroy(); },
            store(reason) { if (["match", "tournament", "tournament-delete", "automation-stop", "external", "import", "history",
                "reset"].includes(reason)) render(); }
        };
    }
    A.pages.tournaments = (root, id) => id === "new" ? wizard(root) : id ? dashboard(root, id) : lobby(root);
})(Arena);
