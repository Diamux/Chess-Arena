(function (A) {
    "use strict";
    const tr = A.label;
    const countRow = (name, row) => [
        A.escape(name),
        A.num(row.games),
        A.num(row.wins),
        A.num(row.draws),
        A.num(row.losses),
        A.num(row.averagePlies === null ? null : row.averagePlies / 2, 1),
    ];
    const statTable = ["stats.scope", "stats.games", "stats.wins", "stats.draws", "stats.losses", "stats.avgMoves"];
    const breakdown = (groups, label, name, limit = 8, renderName = (key) => A.escape(name(key))) =>
        groups.size
            ? A.table(
                  [label, "stats.games", "stats.wins", "stats.draws", "stats.losses"],
                  [...groups]
                      .sort(([a, x], [b, y]) => y.games - x.games || a.localeCompare(b))
                      .slice(0, limit)
                      .map(([key, row]) => [
                          renderName(key),
                          A.num(row.games),
                          A.num(row.wins),
                          A.num(row.draws),
                          A.num(row.losses),
                      ])
              )
            : A.empty("empty.matches");
    A.gameInsightsMarkup = (insights, profile = false, termination = null) => {
        const form =
            !profile || !insights.recent.length
                ? ""
                : `<p><strong>${tr("stats.recentForm")}</strong></p><ol class="recent-form">
            ${insights.recent
                .map(
                    ({ match, outcome }) => `<li class="${outcome}">
                <a href="${A.route("history", match.id)}" aria-label="${A.txt("stats.formResult", {
                    outcome: A.t("stats.form." + outcome),
                    white: match.white.name,
                    black: match.black.name,
                })}">${tr("stats.form." + outcome)}</a></li>`
                )
                .join("")}</ol>`;
        const grades =
            !profile || !insights.reviewed
                ? ""
                : `<div class="stack"><h3>${tr("stats.reviewGrades")}</h3>
            <p class="subtle">${A.txt("stats.reviewedMoves", { count: A.num(insights.reviewed) })}</p>
            ${A.detailList(
                A.reviewGrades
                    .filter((grade) => insights.grades.has(grade))
                    .map((grade) => ["review.grade." + grade, A.num(insights.grades.get(grade))])
            )}</div>`;
        const profileTables = profile
            ? breakdown(insights.colors, "stats.color", (key) => A.t(key === "w" ? "common.white" : "common.black")) +
              breakdown(insights.sources, "live.source", (key) => A.t("live." + key))
            : "";
        const style =
            profile && insights.reasoned
                ? `<p>${A.txt("stats.styleChanges", {
                      changed: A.num(insights.styleChanges),
                      total: A.num(insights.reasoned),
                  })}${insights.averageStyleLoss === null ? "" : " " + A.txt("stats.styleLoss", { loss: A.num(insights.averageStyleLoss, 1) })}</p>`
                : "";
        const endingName = (key) => A.t("end." + key);
        const endingButton = (
            key
        ) => `<button class="filter-link" type="button" data-action="filter-ending" data-ending="${A.escape(key)}"
            aria-pressed="${termination === key}">${A.escape(endingName(key))}</button>`;
        return `<div class="stack">${form}${style}${profileTables}
            ${breakdown(insights.openings, "stats.openings", (key) => key)}
            ${breakdown(insights.endings, "stats.endings", endingName, Infinity, termination !== null ? endingButton : undefined)}${grades}</div>`;
    };
    const details = (stats) => [
        ["stats.games", A.num(stats.games)],
        ["stats.wins", A.num(stats.wins)],
        ["stats.draws", A.num(stats.draws)],
        ["stats.losses", A.num(stats.losses)],
        ["stats.winRate", A.percent(stats.wins / stats.games)],
        ["report.score", A.num((100 * (stats.wins + stats.draws / 2)) / stats.games, 2)],
        ["stats.drawRate", A.percent(stats.draws / stats.games)],
        ["stats.avgMoves", A.num(stats.averagePlies === null ? null : stats.averagePlies / 2, 1)],
        ["stats.avgAnalysis", A.num(stats.averageMs, 1)],
        ["stats.avgNodes", A.num(stats.averageNodes, 1)],
        ["stats.winStreak", A.num(stats.winStreak)],
        ["stats.unbeaten", A.num(stats.unbeaten)],
    ];
    function compare(root) {
        const chosen = A.compareSelection || ["", ""];
        A.compareSelection = null;
        root.innerHTML = `<header class="page-title"><h1>${A.icon("chart")}${tr("stats.compare")}</h1>
            ${A.linkBtn("nav.statistics", "#statistics")}</header>
            <p class="page-intro">${tr("stats.compareIntro")}</p>
            ${A.panel(
                "stats.compare",
                `<div class="stack">
                <div class="form-grid two">
                    ${A.field("stats.firstPlayer", `<select name="first">${A.historyPlayerOptions(chosen[0])}</select>`)}
                    ${A.field("stats.secondPlayer", `<select name="second">${A.historyPlayerOptions(chosen[1])}</select>`)}
                </div><div data-balance></div>
                </div>`,
                { icon: "people" }
            )}
            ${A.panel("nav.history", "<div data-meetings></div>", { icon: "archive", flush: true })}`;
        const el = (selector) => A.query(root, selector);
        const first = el('[name="first"]'),
            second = el('[name="second"]');
        let page = 0;
        function render() {
            const a = first.value,
                b = second.value;
            const matchup = a && b && a !== b;
            const matches = !matchup
                ? []
                : A.completed(A.store.data.matches).filter(
                      (match) => A.playerColor(match, a) && A.playerColor(match, b)
                  );
            const player = A.playerById(a);
            const target = el("[data-balance]"),
                meetings = el("[data-meetings]");
            if (!matches.length) {
                target.innerHTML = A.empty(matchup ? "empty.meetings" : "stats.chooseTwo");
                meetings.innerHTML = A.empty("empty.matches");
                return;
            }
            const color = (record) => A.playerColor(record, a);
            const rows = [
                countRow(A.t("common.all"), A.statsFor(matches, color)),
                ...Object.keys(A.arenas).map((id) =>
                    countRow(
                        A.arenaName(id),
                        A.statsFor(
                            matches.filter((row) => row.arenaId === id),
                            color
                        )
                    )
                ),
                countRow(
                    A.t("common.white"),
                    A.statsFor(matches, (match) => (color(match) === "w" ? "w" : null))
                ),
                countRow(
                    A.t("common.black"),
                    A.statsFor(matches, (match) => (color(match) === "b" ? "b" : null))
                ),
            ];
            target.innerHTML =
                '<p class="subtle">' +
                A.txt("stats.perspective", { name: player.name }) +
                "</p>" +
                A.table(statTable, rows);
            const pager = A.paginate([...matches].sort(A.byFinish).reverse(), page);
            page = pager.active;
            meetings.innerHTML = A.matchRows(pager.rows) + pager.html;
            pager.enable(meetings);
        }
        function reselect() {
            first.innerHTML = A.historyPlayerOptions(first.value);
            second.innerHTML = A.historyPlayerOptions(second.value);
            render();
        }
        first.addEventListener("change", () => {
            page = 0;
            render();
        });
        second.addEventListener("change", () => {
            page = 0;
            render();
        });
        A.onAction(root, (action) => {
            if (action === "previous") {
                page--;
                render();
            }
            if (action === "next") {
                page++;
                render();
            }
        });
        render();
        return {
            language: reselect,
            store(reason) {
                if (reason !== "settings") reselect();
            },
        };
    }
    function globalStats(root) {
        let group = A.groupSelection;
        A.groupSelection = null;
        let tab = 0,
            period = 30,
            subpage = 0,
            generation = 0;
        const tr = A.label;
        root.innerHTML = `<header class="page-title"><h1>${A.icon("chart")}${tr("nav.statistics")}</h1>
            ${A.linkBtn("stats.compare", "#statistics/compare", "", "people")}</header>
            <p class="page-intro">${tr("stats.intro")}</p>
            ${group ? `<div class="note" data-group-info>${tr("groups.scope")} · ${group.size} ${A.btn("player.all", "clear-group", "small")}</div>` : ""}
            ${A.panel(
                "stats.filters",
                `<div class="stack" data-stat-filters><div class="form-grid three">
                ${A.field("common.arena", `<select name="arena">${A.keyOption("", "common.all", "")}${A.arenaOptions("")}</select>`)}
                ${A.field("common.tempo", '<select name="tempo"></select>')}
                ${A.field("common.player", `<select name="player">${A.historyPlayerOptions("")}</select>`)}
                </div><details class="info" data-extra><summary>${tr("ui.filters")}</summary><div class="details-body form-grid">
                ${A.field("player.revision", '<select name="revision"></select>')}
                ${A.field("common.style", `<select name="style">${A.styleOptions("", true)}</select>`)}
                ${A.field(
                    "stats.color",
                    `<select name="color">${A.keyOption("", "common.all", "")}${A.keyOption("w", "common.white", "")}
                    ${A.keyOption("b", "common.black", "")}</select>`
                )}
                ${A.field("stats.from", '<input type="date" name="from">')}
                ${A.field("stats.to", '<input type="date" name="to">')}
                ${A.field(
                    "common.mode",
                    `<select name="mode">${A.keyOption("", "common.all", "")}
                    ${A.keyOption("rated", "mode.rated", "")}${A.keyOption("friendly", "mode.friendly", "")}</select>`
                )}
                ${A.sourceFilter()}${A.originFilter()}
                ${A.field(
                    "club.target50",
                    `<select name="target">${A.keyOption("", "common.all", "")}
                    ${["on", "off", "unknown", "na"].map((key) => A.keyOption(key, "target." + key, "")).join("")}</select>`
                )}
                ${A.field(
                    "stats.termination",
                    `<select name="termination">${A.keyOption("", "common.all", "")}
                    ${A.finishedTerminations.map((key) => A.keyOption(key, "end." + key, "")).join("")}</select>`
                )}
            </div></details></div>`,
                { icon: "tools" }
            )}
            ${A.panel(
                "report.title",
                `<div class="stack">
                <p class="note" data-origins hidden></p>
                <nav class="lab-tabs">${A.statViews.map((key, i) => `<button class="btn small" type="button" data-action="lab-tab" data-tab="${i}">${tr(key)}</button>`).join("")}</nav>
                <div class="stack" data-explore aria-live="polite"></div>
                <details class="info"><summary>${tr("ui.export")}</summary><div class="details-body actions" data-exports>${A.btn("report.xlsx", "export-xlsx", "primary", "download")}
                    ${A.btn("report.games", "export-games")}
                    ${A.btn("report.players", "export-players")}</div>
                <div class="details-body stack">
                    <div class="actions" data-exports>
                        ${A.field("report.html", '<select name="reportMode">' + ["short", "full", "custom"].map((k) => A.keyOption(k, "chart." + k, "short")).join("") + "</select>")}
                        ${A.btn("report.html", "export-report", "", "download")}
                    </div>
                    <div class="form-grid three" data-charts hidden>${A.reportSections.map((k) => A.toggle("chart-" + k, "chart." + k, true)).join("")}</div>
                </div>
                <p class="subtle">${tr("report.help")}</p></details></div>`,
                { icon: "chart" }
            )}
            <div class="stack" data-overview>
            <div class="columns">
                ${A.panel("stats.summary", "<div data-stats-summary></div>", { icon: "chart" })}
                ${A.panel("arena.styles", "<div data-stats-styles></div>", { icon: "people", flush: true })}
            </div>
            ${A.panel("stats.gameDetails", "<div data-game-insights></div>", { icon: "chart" })}
            ${A.panel("stats.endingMatches", "<div data-ending-matches></div>", { id: "stats-ending-matches", icon: "archive", flush: true })}
            ${A.panel(
                "rating.history",
                `<div class="stack">
                <canvas width="740" height="180" role="img" class="chart" data-stat-chart data-aria="rating.history"></canvas>
                <div data-stat-legend></div></div>`,
                { icon: "chart" }
            )}</div>`;
        const el = (selector) => A.query(root, selector);
        const field = (name) => el('[name="' + name + '"]');
        const val = (name) => field(name).value;
        field("reportMode").onchange = () => (el("[data-charts]").hidden = val("reportMode") !== "custom");
        const endingPanel = el("#stats-ending-matches"),
            endingHeading = A.query(endingPanel, "h2");
        endingHeading.tabIndex = -1;
        let endingPage = 0,
            selection;
        function explore() {
            const panel = el("[data-explore]");
            for (const button of A.list(root, "[data-tab]"))
                button.setAttribute("aria-pressed", Number(button.dataset.tab) === tab);
            panel.innerHTML = A.explore(tab, selection, period, subpage);
            if ([1, 3, 6].includes(tab)) {
                const d = selection.data;
                const length =
                    tab === 1 ? selection.groups.players.length : tab === 3 ? d.openings.size : d.events.size;
                const prev = el("[data-explore] [data-action=previous]"),
                    next = el("[data-explore] [data-action=next]");
                if (prev) prev.disabled = subpage === 0;
                if (next) next.disabled = (subpage + 1) * 32 >= length;
            }
            el("[data-overview]").hidden = tab !== 0;
        }
        function choices() {
            const arena = val("arena"),
                tempo = val("tempo"),
                revision = val("revision");
            const possible = (
                arena ? A.arenas[arena].controls : Object.values(A.arenas).flatMap((item) => item.controls)
            ).filter((row, i, all) => all.findIndex((x) => x.id === row.id) === i);
            field("tempo").innerHTML =
                A.keyOption("", "common.all", tempo) +
                possible.map((row) => A.option(row.id, A.controlLabel(row), tempo)).join("") +
                (!arena || arena === "custom" ? A.keyOption("custom", "arena.custom", tempo) : "");
            const player = A.playerById(val("player"));
            const revisions = player
                ? [player.revision, ...player.revisions.map((row) => row.revision).reverse()]
                : [
                      ...new Set(
                          A.players().flatMap((player) => [
                              player.revision,
                              ...player.revisions.map((row) => row.revision),
                          ])
                      ),
                  ].sort((a, b) => a - b);
            field("revision").innerHTML =
                A.keyOption("", "common.all", revision) +
                revisions.map((x) => A.option(x, A.num(x), revision)).join("");
        }
        function render() {
            const token = ++generation;
            if (A.store.data.matches.length < 300) return calculate();
            el("[data-explore]").innerHTML = '<div class="loading-bars" role="status">' + tr("lab.loading") + "</div>";
            el("[data-overview]").hidden = true;
            for (const button of A.list(root, "[data-exports] button")) button.disabled = true;
            selection = null;
            requestAnimationFrame(async () => {
                const matches = A.store.data.matches;
                let start = performance.now();
                for (const match of matches) {
                    if (match.status === "finished") A.moveTotals(match);
                    if (performance.now() - start < 8) continue;
                    await new Promise((resolve) => setTimeout(resolve, 0));
                    if (!root.isConnected || token !== generation) return;
                    start = performance.now();
                }
                if (root.isConnected && token === generation) calculate();
            });
        }
        function calculate() {
            const filters = Object.fromEntries(
                [
                    "arena",
                    "tempo",
                    "player",
                    "revision",
                    "style",
                    "color",
                    "from",
                    "to",
                    "mode",
                    "source",
                    "target",
                    "termination",
                ].map((name) => [name, val(name)])
            );
            filters.origin = val("origin");
            const start = filters.from ? new Date(filters.from + "T00:00:00").getTime() : -Infinity;
            const end = filters.to ? new Date(filters.to + "T23:59:59.999").getTime() : Infinity;
            const player = A.playerById(filters.player);
            const selectedSides = new Map();
            const matches = A.completed(A.store.data.matches).filter((match) => {
                if (
                    (filters.arena && match.arenaId !== filters.arena) ||
                    (filters.tempo && match.control.id !== filters.tempo) ||
                    (filters.target && A.targetState(match) !== filters.target) ||
                    !A.matchesOrigin(match, filters.origin) ||
                    (filters.source && A.gameSource(match) !== filters.source) ||
                    (filters.termination && match.termination !== filters.termination) ||
                    (filters.mode && match.rated !== (filters.mode === "rated")) ||
                    Date.parse(match.endedAt) < start ||
                    Date.parse(match.endedAt) > end
                )
                    return false;
                const sides = [
                    ["w", match.white],
                    ["b", match.black],
                ].filter(
                    ([color, side]) =>
                        (!group || group.has(side.playerId)) &&
                        (!filters.color || color === filters.color) &&
                        (!filters.player || side.playerId === filters.player) &&
                        (!filters.revision || side.revision === Number(filters.revision)) &&
                        (!filters.style || A.identity(side.personality).base === filters.style)
                );
                if (!sides.length) return false;
                selectedSides.set(match.id, sides);
                return true;
            });
            {
                const library = matches.filter((m) => m.sample != null);
                const note = el("[data-origins]");
                note.hidden = !library.length;
                note.textContent = A.t("sim.repeated", {
                    games: A.num(library.length),
                    count: A.num(new Set(library.map((m) => m.sample)).size),
                });
            }
            const groups = A.reportGroups(matches, selectedSides, A.store.ratings.changes);
            matches.sort(A.byFinish);
            groups.players.sort((a, b) => b.games - a.games);
            selection = {
                groups,
                matches,
                filters,
                group,
                selectedSides,
                player,
                data: A.clubNumbers(matches, A.store.ratings.changes, selectedSides),
            };
            subpage = 0;
            explore();
            for (const button of A.list(root, "[data-exports] button")) button.disabled = !matches.length;
            if (tab === 0) overview();
        }
        function overview() {
            const { matches, filters, selectedSides, player } = selection;
            const customPerspective = group || filters.player || filters.color || filters.style || filters.revision;
            const stats = customPerspective
                ? A.statsFor(matches, (match) => selectedSides.get(match.id)[0][0])
                : A.statsAll(matches);
            const insights = A.gameInsights(matches, (match) => selectedSides.get(match.id)[0][0]);
            const peaks = matches
                .flatMap((match) =>
                    selectedSides.get(match.id).map(([color]) => A.store.ratings.changes.get(match.id)?.[color]?.after)
                )
                .filter(Number.isFinite);
            const peak = peaks.length
                ? Math.round(peaks.reduce((max, value) => Math.max(max, value), -Infinity))
                : null;
            const context = player
                ? A.txt("stats.perspective", { name: player.name })
                : A.txt(customPerspective ? "stats.filteredPerspective" : "stats.whitePerspective");
            el("[data-stats-summary]").innerHTML =
                '<p class="subtle">' +
                context +
                "</p>" +
                (stats.games
                    ? A.detailList([
                          ...details(stats),
                          ["stats.avgDuration", A.num(insights.averageSeconds, 1)],
                          ["rating.peak", A.num(peak)],
                      ])
                    : A.empty("empty.filter"));
            el("[data-game-insights]").innerHTML = A.gameInsightsMarkup(insights, false, filters.termination);
            endingPanel.hidden = !filters.termination;
            if (filters.termination) {
                const list = el("[data-ending-matches]");
                const pager = A.paginate([...matches].sort(A.byFinish).reverse(), endingPage);
                endingPage = pager.active;
                list.innerHTML = A.matchRows(pager.rows, "empty.filter") + pager.html;
                pager.enable(list);
            }
            const styles = new Map(),
                pairs = new Map();
            for (const match of matches) {
                for (const [color, side] of selectedSides.get(match.id)) {
                    const key = A.identity(side.personality).base;
                    const row = styles.get(key) || { games: 0, wins: 0, draws: 0, losses: 0, averagePlies: null };
                    row.games++;
                    row[A.outcomeFor(match, color)]++;
                    styles.set(key, row);
                    if (match.sample == null && !match.imported) {
                        const us = A.identity(side.personality).base,
                            them = A.identity(match[color === "w" ? "black" : "white"].personality).base;
                        const pair = us + "/" + them,
                            entry = pairs.get(pair) || { n: 0, points: 0 };
                        entry.n++;
                        entry.points += match.result === "1/2-1/2" ? 0.5 : Number(match.result === A.win(color));
                        pairs.set(pair, entry);
                    }
                }
            }
            el("[data-stats-styles]").innerHTML = styles.size
                ? A.table(
                      ["common.style", "stats.games", "stats.wins", "stats.draws", "stats.losses"],
                      [...styles.entries()]
                          .sort((a, b) => b[1].games - a[1].games)
                          .map(([key, row]) => countRow(A.styleName(key), row).slice(0, 5))
                  )
                : A.empty("empty.styles");
            if (pairs.size) {
                const bases = [...new Set([...pairs.keys()].flatMap((k) => k.split("/")))];
                const matrix = A.table(
                    ["common.style", ...bases.map((k) => "style." + k)],
                    bases.map((base) => [
                        A.txt("style." + base),
                        ...bases.map((other) => {
                            const r = pairs.get(base + "/" + other);
                            return r ? A.percent(r.points / r.n) + " (" + A.num(r.n) + ")" : "—";
                        }),
                    ])
                );
                el("[data-stats-styles]").insertAdjacentHTML(
                    "beforeend",
                    `<details class="info"><summary>${tr("evo.matrix")}</summary>${matrix}</details>`
                );
            }
            const lines = new Map();
            if (player) {
                for (const match of matches.sort(A.byFinish)) {
                    for (const [color, side] of selectedSides.get(match.id)) {
                        const rating = A.store.ratings.changes.get(match.id)?.[color]?.after;
                        if (!Number.isFinite(rating)) continue;
                        const key = match.arenaId + "/" + side.revision;
                        const line = lines.get(key) || {
                            name: A.arenaName(match.arenaId) + " v" + side.revision,
                            points: [],
                        };
                        line.points.push({ x: line.points.length + 1, y: rating });
                        lines.set(key, line);
                    }
                }
            }
            const series = [...lines.values()];
            A.drawChart(el("[data-stat-chart]"), series);
            el("[data-stat-legend]").innerHTML = player ? A.chartLegend(series) : A.note("stats.chooseChartPlayer");
        }
        const updateSelections = () => {
            field("player").innerHTML = A.historyPlayerOptions(val("player"));
            choices();
            render();
        };
        el("[data-stat-filters]").addEventListener("input", (event) => {
            if (["arena", "player"].includes(event.target.name)) choices();
            endingPage = 0;
            render();
        });
        A.onAction(root, async (action, node) => {
            if (action === "clear-group") {
                group = null;
                el("[data-group-info]").hidden = true;
                render();
                return;
            }
            if (action === "lab-tab") {
                tab = Number(node.dataset.tab);
                subpage = 0;
                if (selection) {
                    explore();
                    if (!tab) overview();
                }
                return;
            }
            if (!selection) return;
            if (action === "period") {
                period = Number(node.dataset.days);
                explore();
                return;
            }
            if (node.closest("[data-explore]") && ["previous", "next"].includes(action)) {
                subpage += action === "next" ? 1 : -1;
                explore();
                return;
            }
            if (action.startsWith("export-") && selection.matches.length) {
                const { groups, matches, filters } = selection;
                const prefix =
                    (A.simulation ? "Chess-Arena-SIM-" : "Chess-Arena-") + new Date().toISOString().slice(0, 10) + "-";
                if (action === "export-xlsx") {
                    const sheets = [
                        [A.t("stats.summary"), [A.comparisonKeys.map((k) => A.t(k)), ...groups.comparison]],
                        [A.t("nav.players"), A.playerRows(groups.players)],
                        [A.t("stats.games"), A.gameRows(matches, A.store.ratings.changes)],
                        ...A.extraSheets(selection.data),
                    ];
                    node.disabled = true;
                    try {
                        await A.downloadWorkbook(prefix + "stats.xlsx", sheets);
                    } catch (error) {
                        A.notice(A.errorText(error), "warn");
                    } finally {
                        node.disabled = !selection?.matches.length;
                    }
                } else if (action === "export-report") {
                    const labels = Object.keys(filters)
                        .filter((k) => filters[k])
                        .map((k) => {
                            const input = field(k);
                            return (
                                input.closest("label").querySelector("span").textContent +
                                " · " +
                                (input.selectedOptions?.[0]?.textContent || input.value)
                            );
                        });
                    {
                        if (A.simulation) labels.unshift(A.t("sim.title"));
                        if (!el("[data-origins]").hidden) labels.push(el("[data-origins]").textContent);
                    }
                    if (group) labels.push(A.t("groups.scope") + " · " + group.size);
                    const sections =
                        val("reportMode") === "short"
                            ? ["outcomes", "arenas", "records"]
                            : A.reportSections.filter(
                                  (k) => val("reportMode") === "full" || field("chart-" + k).checked
                              );
                    A.download(
                        prefix + "report.html",
                        A.reportHTML(groups, labels, selection, sections),
                        "text/html;charset=utf-8"
                    );
                } else {
                    const games = action === "export-games";
                    const rows = games ? A.gameRows(matches, A.store.ratings.changes) : A.playerRows(groups.players);
                    A.download(prefix + (games ? "games" : "players") + ".csv", A.csv(rows), "text/csv;charset=utf-8");
                }
            }
            if (action === "filter-ending") {
                el("[data-extra]").open = true;
                const filter = field("termination");
                filter.value = filter.value === node.dataset.ending ? "" : node.dataset.ending;
                endingPage = 0;
                render();
                if (filter.value && !endingPanel.hidden) endingHeading.focus();
                else filter.focus();
            }
            if (["previous", "next"].includes(action) && node.closest("[data-ending-matches]")) {
                endingPage += action === "next" ? 1 : -1;
                render();
                endingHeading.focus();
            }
        });
        choices();
        render();
        return {
            language: updateSelections,
            store(reason) {
                if (reason !== "settings") updateSelections();
            },
        };
    }
    A.pages.statistics = (root, id) => (id === "compare" ? compare(root) : globalStats(root));
})(Arena);
