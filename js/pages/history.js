(function (A) {
    "use strict";
    const tr = A.label;
    A.historyPlayerOptions = (selected) =>
        A.keyOption("", "common.all", selected) +
        A.players()
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name, A.i18n.locale))
            .map((player) => A.option(player.id, player.name, selected))
            .join("");
    A.pages.history = (root, id) => {
        if (id) {
            const match = A.store.data.matches.find((row) => row.id === id);
            if (!match) {
                root.innerHTML = A.empty("error.matchMissing");
                return;
            }
            return A.matchView(root, match, true);
        }
        let page = 0;
        const initial = A.historyFilter || "";
        A.historyFilter = null;
        root.innerHTML = `<header class="page-title"><h1>${A.icon("archive")}${tr("nav.history")}</h1>
            <label class="btn button-file">${A.icon("archive")}${tr("history.import")}
                <input type="file" accept=".json,application/json" data-aria="history.import" data-match-import></label></header>
            <p class="page-intro">${tr("history.intro")}</p>
            ${A.panel(
                "nav.history",
                `<div class="stack">
                <div class="form-grid" data-history-filters>
                    ${A.field("common.search", '<input name="search" type="search" data-placeholder="history.find">')}
                    ${A.field("common.arena", `<select name="arena">${A.keyOption("", "common.all", "")}${A.arenaOptions("")}</select>`)}
                    ${A.field("common.player", `<select name="player">${A.historyPlayerOptions(initial)}</select>`)}
                    ${A.field(
                        "common.mode",
                        `<select name="mode">${A.keyOption("", "common.all", "")}
                        ${A.keyOption("rated", "mode.rated", "")}${A.keyOption("friendly", "mode.friendly", "")}</select>`
                    )}
                    ${A.sourceFilter()}${A.originFilter()}
                    ${A.field(
                        "history.status",
                        `<select name="status">${A.keyOption("", "common.all", "")}
                        ${A.keyOption("finished", "phase.finished", "")}${A.keyOption("interrupted", "phase.interrupted", "")}
                        ${A.keyOption("in_progress", "phase.unfinished", "")}</select>`
                    )}
                </div><div data-history-results></div>
            </div>`,
                { icon: "archive" }
            )}`;
        const el = (selector) => A.query(root, selector);
        const value = (name) => el('[name="' + name + '"]').value;
        const filterOptions = () => {
            const select = el('[name="player"]');
            select.innerHTML = A.historyPlayerOptions(select.value);
        };
        function render() {
            const currentSearch = value("search").trim().toLocaleLowerCase(A.i18n.locale);
            const filters = {
                arena: value("arena"),
                player: value("player"),
                status: value("status"),
                mode: value("mode"),
                source: value("source"),
            };
            const origin = value("origin");
            const records = A.store.data.matches
                .filter(
                    (match) =>
                        A.matchesOrigin(match, origin) &&
                        (!filters.arena || match.arenaId === filters.arena) &&
                        (!filters.player || A.playerColor(match, filters.player)) &&
                        (!filters.status || match.status === filters.status) &&
                        (!filters.mode || match.rated === (filters.mode === "rated")) &&
                        (!filters.source || A.gameSource(match) === filters.source) &&
                        (match.white.name + " " + match.black.name)
                            .toLocaleLowerCase(A.i18n.locale)
                            .includes(currentSearch)
                )
                .sort(A.byFinish)
                .reverse();
            const pager = A.paginate(records, page);
            page = pager.active;
            const target = el("[data-history-results]");
            target.innerHTML = pager.rows.length
                ? A.table(
                      [
                          "history.match",
                          "common.arena",
                          "common.tempo",
                          "common.mode",
                          "live.source",
                          "history.result",
                          "common.date",
                          "history.status",
                      ],
                      pager.rows.map((match) => [
                          A.matchLink(match),
                          A.escape(A.arenaName(match.arenaId)),
                          A.escape(A.controlLabel(match.control)),
                          A.txt(match.rated ? "mode.rated" : "mode.friendly"),
                          A.txt("live." + A.gameSource(match)) + A.targetNote(match),
                          A.escape(match.result || "·"),
                          A.escape(A.date(match.endedAt || match.startedAt, true)),
                          A.escape(A.stateLabel(match)),
                      ])
                  ) + pager.html
                : A.empty(A.store.data.matches.length ? "empty.filter" : "empty.matches");
            pager.enable(target);
        }
        el("[data-history-filters]").addEventListener("input", () => {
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
        A.bindImport(el("[data-match-import]"), "match");
        render();
        return {
            language() {
                filterOptions();
                render();
            },
            store(reason) {
                if (reason !== "settings") {
                    filterOptions();
                    render();
                }
            },
        };
    };
})(Arena);
