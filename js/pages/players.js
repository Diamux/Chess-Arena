(function (A) {
    "use strict";
    const tr = A.label;
    function careerDetails(p) {
        const c = p.career,
            xp = (c?.xp || 0) / 100;
        const rows = [
            ["evo.growth", A.t("evo." + (p.growth || "standard"))],
            ["evo.level", A.num(A.levels.filter((n) => xp >= n).length)],
            ["evo.xp", A.num(xp, 2)],
            ["stats.games", A.num(c?.games || 0)],
        ];
        if (c?.start) rows.push(["evo.start", A.num(c.start / 100)]);
        if (c)
            rows.push(
                ["evo.bookMemory", A.num(c.book.length)],
                ["evo.errorMemory", A.num(c.errors.length)],
                ["evo.adapt", A.num(c.rivals.length)],
                ["evo.pending", A.num(c.queue.length)],
                ["evo.avoided", A.num(c.avoided)],
                ["evo.aligned", c.choices >= 30 ? A.percent(c.aligned / c.choices) : A.t("evo.few")]
            );
        return `<details class="info"><summary>${tr("evo.title")}</summary><div class="details-body stack">
            ${A.detailList(rows)}
            ${
                c
                    ? `<details><summary>${tr("evo.progress")}</summary><canvas class="chart" data-xp width="480" height="160" role="img" data-aria="evo.progress"></canvas></details>
                ${
                    c.choices
                        ? `<details><summary>${tr("evo.observed")}</summary>${A.detailList(
                              ["pressure", "safety", "center", "forcing", "offer", "counter", "material", "trade"].map(
                                  (k, i) => ["observed." + k, A.num(c.observed[i] / (100 * c.choices), 2)]
                              )
                          )}</details>`
                        : ""
                }
                <details><summary>${tr("evo.skills")}</summary>${A.detailList(A.skills.map((k, i) => ["skill." + k, A.num(c.skills[i])]))}</details>
                <details><summary>${tr("evo.recent")}</summary>${A.detailList([
                    ...c.book.slice(0, 4).map((r) => ["evo.bookMemory", r[1] + " × " + r[2]]),
                    ...c.errors.slice(0, 4).map((r) => ["evo.errorMemory", r[1] + " −" + r[2] + " cp"]),
                    ...c.rivals.slice(0, 4).map((r) => ["evo.adapt", (A.playerById(r[0])?.name || "—") + " × " + r[1]]),
                ])}</details>
                ${A.btn("evo.reset", "reset-career", "small")}`
                    : A.btn("evo.rebuild", "rebuild-career", "small")
            }
        </div></details>`;
    }
    const playerFiles = () => `<label class="btn button-file">${A.icon("archive")}${tr("player.import")}
        <input type="file" accept=".json,application/json" data-aria="player.import" data-player-import></label>`;
    const allCategories = (selected) =>
        A.keyOption("", "common.all", selected) +
        A.store.data.categories
            .map((category) => A.option(category.id, A.categoryName(category.id), selected))
            .join("");
    const header = (name, buttons) =>
        `<header class="page-title"><h1>${A.icon("people")}${name}</h1><div class="actions">${buttons}</div></header>`;
    function actionsFor(player) {
        return [
            A.linkBtn("player.edit", A.route("creator", player.id), "", "pen"),
            A.btn(player.favorite ? "groups.unstar" : "groups.star", "favorite"),
            A.btn("player.duplicate", "duplicate"),
            A.btn("player.export", "export", "", "download"),
            A.btn(player.archived ? "player.restore" : "player.archive", "archive"),
            player.archived ? "" : A.btn("setup.newMatch", "match", "primary", "play"),
            A.btn("stats.compare", "compare"),
            A.btn("nav.history", "show-history"),
        ].join("");
    }
    function leaderRows(player, revision) {
        return A.ratedArenas.map((arenaId) => {
            const row = A.arenaElo(arenaId, { playerId: player.id, revision });
            return [
                `<a href="#leaderboard/${arenaId}">${A.escape(A.arenaName(arenaId))}</a>`,
                A.escape(A.ratingText(row)),
                A.num(row?.ratedGames || 0),
                A.num(row?.wins || 0),
                A.num(row?.draws || 0),
                A.num(row?.losses || 0),
                A.num(row?.peak === undefined ? null : Math.round(row.peak)),
            ];
        });
    }
    function opponents(player, games) {
        const played = new Map();
        for (const match of games) {
            const color = A.playerColor(match, player.id);
            const opponent = match[color === "w" ? "black" : "white"];
            const key = opponent.playerId || opponent.name + "/" + A.identity(opponent.personality).base;
            const row = played.get(key) || {
                name: opponent.name,
                id: opponent.playerId,
                games: 0,
                wins: 0,
                draws: 0,
                losses: 0,
            };
            row.games++;
            row[A.outcomeFor(match, color)]++;
            played.set(key, row);
        }
        return [...played.values()].sort((a, b) => b.games - a.games).slice(0, 10);
    }
    A.ratingSeries = (id, player, revision) => ({
        name: A.arenaName(id),
        points: (A.arenaElo(id, { playerId: player.id, revision })?.history || []).map((row, i) => ({
            x: i + 1,
            y: row.rating,
        })),
    });
    function profilePage(root, id) {
        let player = A.playerById(id);
        if (!player) {
            root.innerHTML = A.empty("error.playerMissing");
            return;
        }
        let revision = player.revision,
            eventPage = 0;
        root.innerHTML = `<div data-profile-head></div>
            ${A.panel("player.profile", '<div class="profile-banner" data-profile-intro></div>', { icon: "people" })}
            <div class="columns">
                ${A.panel(
                    "player.configuration",
                    `<div class="stack">
                    ${A.field("player.revision", '<select name="profile-revision"></select>')}
                    <div data-config></div></div>`,
                    { icon: "cog" }
                )}
                ${A.panel("nav.statistics", '<div class="stack" data-profile-stats></div>', { icon: "chart" })}
            </div>
            ${A.panel("prize.playerEvents", '<div class="stack" data-profile-events></div>', { icon: "cup" })}
            ${A.panel("stats.gameDetails", "<div data-profile-insights></div>", { icon: "chart" })}
            ${A.panel("rating.byArena", "<div data-profile-rating></div>", { icon: "cup", flush: true })}
            ${A.panel(
                "rating.history",
                `<canvas class="chart" data-profile-chart width="720" height="170" role="img" data-aria="rating.history"></canvas>
                <div data-profile-legend></div>`,
                { icon: "chart" }
            )}
            ${A.panel("player.opponents", "<div data-opponents></div>", { icon: "people", flush: true })}
            ${A.panel("home.recentMatches", "<div data-profile-history></div>", { icon: "archive", flush: true })}`;
        const el = (selector) => A.query(root, selector);
        const selector = el('[name="profile-revision"]');
        function renderEvents() {
            const results = A.playerTournamentResults(id);
            const area = el("[data-profile-events]");
            if (!results.length) {
                area.innerHTML = A.empty("prize.noEvents");
                A.localize(area);
                return;
            }
            const earned = results.reduce((sum, row) => sum + row.earnings, 0);
            const pager = A.paginate(results, eventPage, 12);
            eventPage = pager.active;
            area.innerHTML =
                `<div class="metrics">
                ${A.metric("prize.earnings", A.num(earned))}
                ${A.metric("prize.titles", A.num(results.filter((row) => row.place === 1).length))}
                ${A.metric("prize.podiums", A.num(results.filter((row) => row.place && row.place <= 3).length))}
                </div>` +
                A.table(
                    [
                        "tournament.name",
                        "common.date",
                        "rating.place",
                        "stats.w",
                        "stats.d",
                        "stats.l",
                        "prize.earnings",
                    ],
                    pager.rows.map(({ event, place, lastPlace, complete, wins, draws, losses, earnings }) => [
                        `<a href="${A.route("tournaments", event.id)}"><strong>${A.escape(event.name)}</strong></a>
                    <small class="profile-event-meta">${A.txt("tournament.format." + event.format)} · ${A.escape(A.arenaName(event.arenaId))}</small>`,
                        A.date(event.createdAt),
                        place
                            ? A.placementLabel(place, lastPlace)
                            : A.txt("tournament.phase." + (complete ? "finished" : event.phase)),
                        A.num(wins),
                        A.num(draws),
                        A.num(losses),
                        A.num(earnings),
                    ])
                ) +
                pager.html;
            pager.enable(area);
            A.localize(area);
        }
        function render() {
            player = A.playerById(id);
            if (!player) {
                A.refreshRoute();
                return;
            }
            const known = [player, ...player.revisions.slice().reverse()];
            if (!known.some((row) => row.revision === revision)) revision = player.revision;
            const config = known.find((entry) => entry.revision === revision);
            selector.innerHTML = known
                .map((entry) =>
                    A.option(
                        entry.revision,
                        A.t("player.revOption", {
                            number: A.num(entry.revision),
                            date: A.date(entry.updatedAt),
                        }),
                        revision
                    )
                )
                .join("");
            el("[data-profile-head]").innerHTML = header(A.escape(player.name), actionsFor(player));
            el("[data-profile-intro]").style.setProperty("--team", A.tint(player.color));
            el("[data-profile-intro]").innerHTML = `${A.avatar(player.avatar, 51, player.color)}
                <div><h3>${A.escape(player.name)} ${player.archived ? '<span class="badge">' + tr("player.archived") + "</span>" : ""}</h3>
                <div class="subtle">${A.escape(A.categoryName(player.category))} · ${A.escape(A.styleLabel(config.personality))}
                    · ${A.txt("player.createdOn", { date: A.date(player.createdAt) })}
                    · ${A.txt("player.updatedOn", { date: A.date(player.updatedAt) })}</div>
                ${player.description ? '<p class="profile-description">' + A.escape(player.description) + "</p>" : ""}</div>`;
            const games = A.completed(A.store.data.matches).filter((match) => A.playerColor(match, player.id));
            const revGames = games.filter(
                (match) => match[A.playerColor(match, player.id) === "w" ? "white" : "black"].revision === revision
            );
            const rows = [
                ["common.style", A.styleLabel(config.personality)],
                ...A.configurationList(config.engine),
                ["creator.lossLimit", A.num(config.personality.maxEvaluationLossCp)],
            ];
            const samples = revGames.map((m) => A.moveTotals(m)[A.playerColor(m, player.id)]);
            const sum = (key) => samples.reduce((n, r) => n + r[key], 0);
            if (sum("samples"))
                rows.push(
                    ["club.samples", A.num(sum("samples"))],
                    ["club.changed", A.percent(sum("changes") / sum("samples"))],
                    ["lab.loss", A.num(sum("loss") / sum("lossesCp"), 2)]
                );
            el("[data-config]").innerHTML = A.detailList(rows) + (config === player ? careerDetails(player) : "");
            const chart = el("[data-xp]");
            if (chart) {
                const played = revGames.filter((m) => m.evolution && !m.imported && m.sample == null).sort(A.byFinish);
                const points = played.map((m, x) => ({ x, y: m.evolution[A.playerColor(m, player.id)] / 100 }));
                points.push({ x: points.length, y: player.career.xp / 100 });
                A.drawChart(chart, [{ points }], { low: 0 });
            }
            const stats = A.statsFor(revGames, (match) => A.playerColor(match, player.id));
            const insights = A.gameInsights(revGames, (match) => A.playerColor(match, player.id));
            el("[data-profile-stats]").innerHTML = `<div class="metrics">
                ${A.metric("stats.games", A.num(stats.games))}${A.metric("stats.wins", A.num(stats.wins))}
                ${A.metric("stats.draws", A.num(stats.draws))}${A.metric("stats.losses", A.num(stats.losses))}</div>
                ${A.detailList([
                    ["stats.winRate", A.percent(stats.wins / stats.games)],
                    ["report.score", A.percent((stats.wins + stats.draws / 2) / stats.games)],
                    ["stats.winStreak", A.num(stats.winStreak)],
                    ["stats.unbeaten", A.num(stats.unbeaten)],
                    ["stats.avgMoves", A.num(stats.averagePlies === null ? null : stats.averagePlies / 2, 1)],
                    ["stats.avgDuration", A.num(insights.averageSeconds, 1)],
                    ["stats.avgAnalysis", A.num(stats.averageMs, 1)],
                ])}${A.formPanel(revGames, id)}`;
            el("[data-profile-insights]").innerHTML = insights.recent.length
                ? A.gameInsightsMarkup(insights, true)
                : A.empty("empty.matches");
            el("[data-profile-rating]").innerHTML =
                A.table(
                    ["common.arena", "rating.arenaElo", "stats.games", "stats.w", "stats.d", "stats.l", "rating.peak"],
                    leaderRows(player, revision)
                ) +
                '<p class="table-note">' +
                tr("rating.provisionalNote") +
                "</p>";
            const chartSeries = A.ratedArenas
                .map((arena) => A.ratingSeries(arena, player, revision))
                .filter((line) => line.points.length);
            A.drawChart(el("[data-profile-chart]"), chartSeries);
            el("[data-profile-legend]").innerHTML = A.chartLegend(chartSeries);
            const rivals = opponents(player, revGames);
            el("[data-opponents]").innerHTML = rivals.length
                ? A.table(
                      ["common.player", "stats.games", "stats.w", "stats.d", "stats.l"],
                      rivals.map((row) => [
                          A.profileLink(row.name, row.id),
                          A.num(row.games),
                          A.num(row.wins),
                          A.num(row.draws),
                          A.num(row.losses),
                      ])
                  )
                : A.empty("empty.matches");
            el("[data-profile-history]").innerHTML = A.matchRows(
                [...revGames].sort(A.byFinish).reverse(),
                "empty.matches",
                12
            );
            renderEvents();
            A.localize(root);
        }
        selector.addEventListener("change", () => {
            revision = Number(selector.value);
            render();
        });
        A.onAction(root, async (action, node) => {
            try {
                if (["previous", "next"].includes(action) && node.closest("[data-profile-events]")) {
                    eventPage += action === "next" ? 1 : -1;
                    renderEvents();
                } else if (action === "favorite") {
                    await A.setAppearance(new Set([id]), "favorite", !player.favorite);
                } else if (action === "rebuild-career") {
                    if (await A.confirm("evo.rebuildConfirm")) await A.store.rebuildCareer(id);
                } else if (action === "reset-career") {
                    if (await A.confirm("evo.confirm"))
                        await A.store.transact("players", (db) => {
                            const p = db.players.find((x) => x.id === player.id);
                            if (p) delete p.career;
                        });
                } else if (action === "duplicate") {
                    const duplicate = await A.duplicatePlayer(player);
                    A.notice("notice.duplicated");
                    location.hash = A.route("players", duplicate.id);
                } else if (action === "export") A.exportJSON("player-" + player.id + ".json", A.playerExport(player));
                else if (action === "archive") {
                    if (player.archived || (await A.confirm("player.archiveConfirm"))) {
                        await A.archivePlayer(player.id, !player.archived);
                        A.notice("notice.playerSaved");
                    }
                } else if (action === "match") {
                    A.pendingSetup = { whiteId: player.id };
                    location.hash = "#battle";
                } else if (action === "compare") {
                    A.compareSelection = [player.id, ""];
                    location.hash = "#statistics/compare";
                } else if (action === "show-history") {
                    A.historyFilter = player.id;
                    location.hash = "#history";
                }
            } catch (error) {
                A.notice(A.errorText(error), "warn");
            }
        });
        render();
        return {
            language: render,
            store(reason) {
                if (reason !== "settings") render();
            },
        };
    }
    function categoryEditor() {
        const fields = A.store.data.categories
            .map(
                (category) => `<div class="category-row" data-category="${category.id}">
            <input type="text" maxlength="36" value="${A.escape(A.categoryName(category.id))}" data-aria="player.category">
            <div class="actions">${A.btn("common.save", "rename-category", "small")}
                ${category.id === "other" ? "" : A.btn("common.delete", "delete-category", "small")}</div>
            </div>`
            )
            .join("");
        return `<details class="info" data-category-editor><summary>${tr("player.categories")}</summary><div class="details-body">
            <div class="category-manager" data-category-rows>${fields}</div>
            <form class="actions" data-category-create>
                ${A.field("player.newCategory", '<input name="category" maxlength="36" required>')}
                <button class="btn" type="submit">${A.icon("add")}${tr("common.add")}</button>
            </form></div></details>`;
    }
    function listPage(root, initial, smart = "") {
        let filtered = [];
        let page = 0;
        root.innerHTML = `${header(
            tr("nav.players"),
            A.linkBtn("home.create", "#creator", "primary", "add") +
                A.linkBtn("bulk.title", "#creator/bulk", "", "people") +
                playerFiles() +
                A.linkBtn("stats.compare", "#statistics/compare", "", "chart")
        )}
            <p class="page-intro">${smart ? `<strong data-folder-title></strong> · ${A.linkBtn("player.all", "#players", "small")}` : tr("player.intro")}</p>
            ${A.panel(
                "player.all",
                `<div class="form-grid" data-filters>
                ${A.field("common.search", '<input name="filter-search" type="search" data-placeholder="player.find">')}
                ${A.field("player.category", `<select name="filter-category">${allCategories(initial)}</select>`)}
                ${A.field("common.style", `<select name="filter-style">${A.styleOptions("", true)}</select>`)}
                ${A.field(
                    "common.sort",
                    `<select name="filter-sort">${A.keyOption("name", "player.name", "name")}
                    ${A.keyOption("new", "player.newest", "name")}${A.keyOption("revision", "player.revision", "name")}</select>`
                )}
                ${A.toggle("filter-archived", "player.showArchived", false)}
                </div><details class="info" data-group-tools><summary>${tr("groups.actions")} (<span data-group-count></span>)</summary>
                    <div class="details-body stack"><div class="actions">
                    ${A.btn("queue.new", "group-queue", "small")}${A.btn("tournament.new", "group-event", "small")}
                    ${A.btn("nav.statistics", "group-stats", "small", "chart")}${A.btn("groups.star", "group-star", "small")}
                    ${A.btn("groups.unstar", "group-unstar", "small")}</div>
                    <div class="actions">${A.field("player.color", `<select name="group-theme">${A.colorOptions(A.profileColors[0])}</select>`)}
                    ${A.btn("groups.apply", "group-color", "small")}</div></div></details><div class="results" data-player-list></div>`,
                { icon: "people" }
            )}
            <div data-categories>${categoryEditor()}</div>`;
        const el = (selector) => A.query(root, selector);
        const value = (key) => el('[name="filter-' + key + '"]').value;
        const selected = new Set();
        if (smart) el('[name="filter-archived"]').closest("label").hidden = true;
        function render() {
            const search = value("search").trim().toLocaleLowerCase(A.i18n.locale);
            const category = value("category"),
                style = value("style");
            const archive = el('[name="filter-archived"]').checked;
            const sort = value("sort");
            const order =
                sort === "new"
                    ? (a, b) => b.createdAt.localeCompare(a.createdAt)
                    : sort === "revision"
                      ? (a, b) => b.revision - a.revision
                      : (a, b) => a.name.localeCompare(b.name, A.i18n.locale);
            if (smart)
                el("[data-folder-title]").textContent =
                    A.folderName(smart) + (/^(elo|unrated)/.test(smart) ? " · " + A.arenaName(A.groupArena()) : "");
            const include = A.folderFilter(smart);
            const players = A.players()
                .filter(
                    (player) =>
                        include(player) &&
                        (smart || archive || !player.archived) &&
                        (!category || category === player.category) &&
                        (!style || style === A.identity(player.personality).base) &&
                        (!search || player.name.toLocaleLowerCase(A.i18n.locale).includes(search))
                )
                .sort(order);
            filtered = players;
            el("[data-group-count]").textContent = A.num(filtered.length);
            el("[data-group-tools]").hidden = !filtered.length;
            for (const button of A.list(root, '[data-action="group-event"],[data-action="group-queue"]')) {
                const count = players.filter((p) => !p.archived).length;
                button.disabled = count < 2 || count > A.maxBulkPlayers;
                button.title = button.disabled ? A.t("groups.limit") : "";
            }
            const pager = A.paginate(players, page);
            page = pager.active;
            const rows = pager.rows.map((player) => [
                `<input type="checkbox" data-select-player value="${player.id}" aria-label="${A.txt("stats.selectForCompare", { name: player.name })}"${selected.has(player.id) ? " checked" : ""}>`,
                `<span class="person">${A.avatar(player.avatar, 28, player.color)}${player.favorite ? "★ " : ""}${A.profileLink(player.name, player.id)}
                    ${player.archived ? '<span class="badge">' + tr("player.archived") + "</span>" : ""}</span>`,
                A.escape(A.categoryName(player.category)),
                A.escape(A.styleLabel(player.personality)),
                A.num(player.revision),
                A.date(player.updatedAt),
            ]);
            el("[data-player-list]").innerHTML = rows.length
                ? `<div class="actions table-actions">${A.btn("stats.compareSelected", "compare-selected", "small")}</div>` +
                  A.table(
                      [
                          "stats.compare",
                          "common.player",
                          "player.category",
                          "common.style",
                          "player.revision",
                          "player.updated",
                      ],
                      rows
                  ) +
                  pager.html
                : A.empty(A.players().length ? "empty.filter" : "empty.players");
            pager.enable(root);
            const compare = el('[data-action="compare-selected"]');
            if (compare) compare.disabled = selected.size !== 2;
        }
        function rerenderCategories(preserveDraft = false) {
            const options = el('[name="filter-category"]'),
                current = options.value;
            options.innerHTML = allCategories(current);
            const container = el("[data-categories]"),
                open = el("[data-category-editor]").open;
            const draftName = el("[data-category-create]").elements.category.value;
            const edits = new Map(
                A.list(container, ".category-row").flatMap((row) => {
                    const input = A.query(row, "input");
                    return input.value === input.defaultValue ? [] : [[row.dataset.category, input.value]];
                })
            );
            container.innerHTML = categoryEditor();
            el("[data-category-editor]").open = open;
            if (preserveDraft) {
                el("[data-category-create]").elements.category.value = draftName;
                for (const row of A.list(container, ".category-row")) {
                    if (edits.has(row.dataset.category)) A.query(row, "input").value = edits.get(row.dataset.category);
                }
            }
            bindCategoryForm();
        }
        function bindCategoryForm() {
            el("[data-category-create]").addEventListener("submit", async (event) => {
                event.preventDefault();
                const category = event.target.elements.category;
                try {
                    const row = A.checkedCategory({ id: A.id(), name: category.value });
                    await A.store.transact("categories", (db) => {
                        if (
                            db.categories.some(
                                (item) => A.categoryName(item.id).toLocaleLowerCase() === row.name.toLocaleLowerCase()
                            )
                        )
                            A.fail("error.categoryName");
                        db.categories.push(row);
                    });
                    A.notice("notice.categorySaved");
                } catch (error) {
                    A.notice(A.errorText(error), "warn");
                }
            });
        }
        el("[data-filters]").addEventListener("input", () => {
            page = 0;
            render();
        });
        root.addEventListener("change", (event) => {
            if (!event.target.matches("[data-select-player]")) return;
            const id = event.target.value;
            if (event.target.checked && selected.size === 2) selected.delete(selected.values().next().value);
            if (event.target.checked) selected.add(id);
            else selected.delete(id);
            render();
        });
        A.bindImport(el("[data-player-import]"), "player");
        A.onAction(root, async (action, node) => {
            try {
                if (action.startsWith("group-")) {
                    const ids = filtered.filter((p) => !p.archived).map((p) => p.id);
                    const all = new Set(filtered.map((p) => p.id));
                    if (action === "group-queue") {
                        A.pendingQueuePlayers = ids;
                        location.hash = "#queues/new";
                    } else if (action === "group-event") {
                        A.pendingTournamentPlayers = ids;
                        location.hash = "#tournaments/new";
                    } else if (action === "group-stats") {
                        A.groupSelection = all;
                        location.hash = "#statistics";
                    } else if (await A.confirm("groups.confirm")) {
                        if (action === "group-color")
                            await A.setAppearance(all, "color", el('[name="group-theme"]').value);
                        else await A.setAppearance(all, "favorite", action === "group-star");
                    }
                    return;
                }
                if (action === "next") {
                    page++;
                    render();
                } else if (action === "previous") {
                    page--;
                    render();
                } else if (action === "compare-selected") {
                    A.compareSelection = [...selected];
                    location.hash = "#statistics/compare";
                } else if (action === "rename-category" || action === "delete-category") {
                    const row = node.closest("[data-category]"),
                        id = row.dataset.category;
                    if (action === "delete-category" && !(await A.confirm("player.deleteCategoryConfirm"))) return;
                    await A.store.transact("categories", (db) => {
                        const category = db.categories.find((value) => value.id === id);
                        if (!category) A.fail("error.category");
                        if (action === "delete-category") {
                            db.categories = db.categories.filter((item) => item.id !== id);
                            for (const player of db.players) if (player.category === id) player.category = "other";
                        } else {
                            const checked = A.checkedCategory({ id, name: A.query(row, "input").value });
                            if (
                                db.categories.some(
                                    (item) =>
                                        item.id !== id &&
                                        A.categoryName(item.id).toLocaleLowerCase() === checked.name.toLocaleLowerCase()
                                )
                            )
                                A.fail("error.categoryName");
                            category.name = checked.name;
                        }
                    });
                    A.notice("notice.categorySaved");
                }
            } catch (error) {
                A.notice(A.errorText(error), "warn");
            }
        });
        bindCategoryForm();
        render();
        return {
            language() {
                rerenderCategories(true);
                render();
            },
            active() {
                if (smart === "live") render();
            },
            store(reason) {
                if (["categories", "import", "reset", "external"].includes(reason)) rerenderCategories();
                if (
                    ["categories", "players", "import", "reset", "external"].includes(reason) ||
                    (smart && reason === "match")
                )
                    render();
            },
        };
    }
    A.pages.players = (root, id) =>
        id?.startsWith("smart-")
            ? listPage(root, "", id.slice(6))
            : id && !id.startsWith("cat-")
              ? profilePage(root, id)
              : listPage(root, id ? id.slice(4) : "");
})(Arena);
