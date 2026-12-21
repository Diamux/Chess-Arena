(function (A) {
    "use strict";
    const tr = A.label;
    function header(id) {
        const name = id ? A.arenaName(id) : A.t("nav.arenas");
        const icon = id ? A.arenas[id].icon : "folder";
        return `<header class="page-title"><h1>${A.icon(icon)}${A.escape(name)}</h1>
            ${A.linkBtn("setup.newMatch", A.route("battle", id), "primary", "play")}</header>`;
    }
    const tabs = (id) => `<nav class="title-tabs" data-aria="nav.arenas">
        <a href="#arenas"${!id ? ' aria-current="page"' : ""}>${tr("common.all")}</a>
        ${Object.keys(A.arenas)
            .map(
                (key) =>
                    `<a href="${A.route("arenas", key)}"${key === id ? ' aria-current="page"' : ""}>${A.escape(A.arenaName(key))}</a>`
            )
            .join("")}
    </nav>`;
    A.pages.arenas = (root, routeId) => {
        const id = A.own(A.arenas, routeId) ? routeId : "";
        root.innerHTML = `<div data-arena-header></div>
            <div data-arena-tabs></div><div class="page-intro">${tr(id ? "arena.desc." + id : "arena.intro")}</div>
            <div data-arena-content class="stack"></div>`;
        const headerMarkup = () => {
            A.query(root, "[data-arena-header]").innerHTML = header(id);
            A.query(root, "[data-arena-tabs]").innerHTML = tabs(id);
            A.localize(root);
        };
        function update() {
            let markup;
            if (!id) {
                markup =
                    A.panel("arena.formats", A.arenaList(), { icon: "folder", flush: true }) +
                    A.panel(
                        "home.recentMatches",
                        A.matchRows(
                            [...A.completed(A.store.data.matches)].sort(A.byFinish).reverse(),
                            "empty.matches",
                            10
                        ),
                        { icon: "archive", flush: true }
                    );
            } else {
                const matches = A.completed(A.store.data.matches)
                    .filter((match) => match.arenaId === id)
                    .sort(A.byFinish)
                    .reverse();
                const stats = A.statsAll(matches);
                const rating = id === "custom" ? A.note("arena.customFriendly") : A.rankingPreview(id, 12);
                const tempo = A.arenas[id].controls
                    .map(
                        (control) =>
                            `<option value="${A.escape(control.id)}">${A.escape(A.controlLabel(control))}</option>`
                    )
                    .join("");
                const select =
                    id === "custom" ? "" : A.field("common.tempo", `<select name="arena-tempo">${tempo}</select>`);
                const popular = A.styleResults(matches);
                const styles = popular.length
                    ? A.table(
                          ["common.style", "stats.games", "stats.wins", "stats.draws", "stats.losses"],
                          popular.map(([style, row]) => [
                              A.escape(A.styleName(style)),
                              A.num(row.games),
                              A.num(row.wins),
                              A.num(row.draws),
                              A.num(row.losses),
                          ])
                      )
                    : A.empty("empty.styles");
                markup = `<div class="metrics">${A.metric("arena.rankedPlayers", A.num(A.store.ratings.pools[id]?.size || 0))}
                    ${A.metric("stats.games", A.num(stats.games))}${A.metric("arena.whiteWins", A.percent(stats.wins / stats.games))}
                    ${A.metric("arena.blackWins", A.percent(stats.losses / stats.games))}
                    ${A.metric("stats.drawRate", A.percent(stats.draws / stats.games))}
                    ${A.metric("stats.avgMoves", A.num(stats.averagePlies === null ? null : stats.averagePlies / 2, 1))}</div>
                    ${A.panel(
                        "setup.title",
                        `<div class="actions arena-new">${select}${A.btn("setup.newMatch", "start-arena", "primary", "play")}</div>
                        ${A.note(id === "custom" ? "arena.customFriendly" : id === "unlimited" ? "arena.unlimitedRule" : "arena.officialRule")}`,
                        { icon: A.arenas[id].icon }
                    )}
                    <div class="columns">${A.panel("nav.leaderboard", rating, {
                        icon: "cup",
                        flush: id !== "custom",
                        extra:
                            id === "custom"
                                ? ""
                                : '<a href="' + A.route("leaderboard", id) + '">' + tr("common.viewAll") + "</a>",
                    })}
                        ${A.panel("arena.styles", styles, { icon: "chart", flush: true })}</div>
                    ${A.panel("home.recentMatches", A.matchRows(matches, "empty.matches", 12), { icon: "archive", flush: true })}`;
            }
            const content = A.query(root, "[data-arena-content]");
            const old = A.query(content, '[name="arena-tempo"]')?.value;
            content.innerHTML = markup;
            const tempo = A.query(content, '[name="arena-tempo"]');
            if (old && tempo) tempo.value = old;
        }
        A.onAction(root, (action) => {
            if (action === "start-arena") {
                A.pendingSetup = { arenaId: id, tempoId: A.query(root, '[name="arena-tempo"]')?.value };
                location.hash = A.route("battle", id);
            }
        });
        headerMarkup();
        update();
        return {
            language() {
                headerMarkup();
                update();
            },
            store(reason) {
                if (reason !== "settings") update();
            },
        };
    };
})(Arena);
