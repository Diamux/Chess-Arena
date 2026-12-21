(function (A) {
    "use strict";
    const tr = A.label;
    A.pages.leaderboard = (root, id) => {
        const lastRated = A.store.data.matches
            .filter((match) => A.store.ratings.changes.has(match.id))
            .sort(A.byFinish)
            .at(-1);
        const defaultArena = A.ratedArenas.includes(A.store.data.settings.arena)
            ? A.store.data.settings.arena
            : "blitz";
        const arenaId = A.ratedArenas.includes(id) ? id : lastRated?.arenaId || defaultArena;
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("nav.leaderboard")}</h1>
            ${A.linkBtn("setup.newMatch", A.route("battle", arenaId), "primary", "play")}</header>
            <p class="page-intro">${tr("rating.intro")}</p>
            <nav class="title-tabs" data-rating-tabs data-aria="nav.leaderboard"></nav>
            ${A.panel(
                "nav.leaderboard",
                `<div class="stack">
                <div class="form-grid" data-filters>
                    ${A.field("common.search", '<input name="search" type="search" data-placeholder="player.find">')}
                    ${A.field("common.style", `<select name="style">${A.styleOptions("", true)}</select>`)}
                    ${A.field(
                        "rating.provisional",
                        `<select name="provisional">${A.keyOption("", "common.all", "")}
                        ${A.keyOption("provisional", "rating.onlyProvisional", "")}${A.keyOption("established", "rating.onlyEstablished", "")}</select>`
                    )}
                    ${A.originFilter()}
                    ${A.numberField("min", "rating.minimum", 0, 0, 100000)}
                    ${A.field(
                        "common.sort",
                        `<select name="sort">
                        ${A.keyOption("rating", "rating.arenaElo", "rating")}${A.keyOption("played", "stats.games", "rating")}
                        ${A.keyOption("name", "player.name", "rating")}${A.keyOption("peak", "rating.peak", "rating")}
                        </select>`
                    )}
                </div><div data-rankings></div>
                ${A.note("rating.provisionalNote")}
            </div>`,
                { icon: "cup", titleHtml: A.escape(A.arenaName(arenaId)) + " · " + tr("nav.leaderboard") }
            )}`;
        let page = 0,
            scoped;
        const el = (selector) => A.query(root, selector);
        const value = (name) => el('[name="' + name + '"]').value;
        function render() {
            const origin = value("origin"),
                matches = A.store.data.matches;
            if (origin && (scoped?.origin !== origin || scoped.matches !== matches)) {
                scoped = {
                    origin,
                    matches,
                    index: A.getRatingIndex(matches.filter((m) => A.matchesOrigin(m, origin))),
                };
            }
            const ratings = origin ? scoped.index : A.store.ratings;
            el("[data-rating-tabs]").innerHTML = A.ratedArenas
                .map(
                    (arena) =>
                        `<a href="#leaderboard/${arena}"${arena === arenaId ? ' aria-current="page"' : ""}>${A.escape(A.arenaName(arena))}
                    <span class="rank-count">${A.num(ratings.pools[arena].size)}</span></a>`
                )
                .join("");
            const search = value("search").trim().toLocaleLowerCase(A.i18n.locale);
            const sort = value("sort"),
                provisional = value("provisional"),
                style = value("style"),
                minimum = Number(value("min"));
            const pool = ratings.pools[arenaId];
            const base = [...pool.values()]
                .sort(
                    (a, b) =>
                        b.current - a.current ||
                        a.profile.name.localeCompare(b.profile.name, A.i18n.locale) ||
                        A.ratingKey(a.profile).localeCompare(A.ratingKey(b.profile))
                )
                .map((rating, i) => ({
                    rating,
                    rank: i + 1,
                    player: A.playerById(rating.profile.playerId),
                }));
            const filtered = base.filter(
                ({ rating, player }) =>
                    (!style || A.identity(rating.profile.personality).base === style) &&
                    (player?.name || rating.profile.name).toLocaleLowerCase(A.i18n.locale).includes(search) &&
                    (!provisional || rating.provisional === (provisional === "provisional")) &&
                    rating.ratedGames >= minimum
            );
            if (sort === "played")
                filtered.sort((a, b) => b.rating.ratedGames - a.rating.ratedGames || a.rank - b.rank);
            if (sort === "peak") filtered.sort((a, b) => b.rating.peak - a.rating.peak || a.rank - b.rank);
            if (sort === "name")
                filtered.sort(
                    (a, b) =>
                        (a.player?.name || a.rating.profile.name).localeCompare(
                            b.player?.name || b.rating.profile.name,
                            A.i18n.locale
                        ) || a.rank - b.rank
                );
            const pager = A.paginate(filtered, page);
            page = pager.active;
            const rows = pager.rows.map(({ rating, rank, player }) => [
                A.num(rank),
                `<span class="person">${A.avatar(player ? player.avatar : rating.profile.avatar, 24, player?.color || rating.profile.color)}
                    ${A.profileLink(player?.name || rating.profile.name, rating.profile.playerId)}</span>`,
                A.num(rating.profile.revision),
                A.escape(A.styleLabel(rating.profile.personality)),
                "<strong>" + A.escape(A.ratingText(rating)) + "</strong>",
                A.num(Math.round(rating.peak)),
                A.num(rating.ratedGames),
                A.num(rating.wins),
                A.num(rating.draws),
                A.num(rating.losses),
                A.percent(rating.wins / rating.ratedGames),
                A.signed(rating.last, 1),
            ]);
            const results = el("[data-rankings]");
            results.innerHTML = rows.length
                ? A.table(
                      [
                          "rating.place",
                          "common.player",
                          "player.revision",
                          "common.style",
                          "rating.arenaElo",
                          "rating.peak",
                          "stats.games",
                          "stats.w",
                          "stats.d",
                          "stats.l",
                          "stats.winRate",
                          "rating.last",
                      ],
                      rows
                  ) + pager.html
                : A.empty(base.length ? "empty.filter" : "empty.ratings");
            pager.enable(results);
        }
        el("[data-filters]").addEventListener("input", () => {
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
            language: render,
            store(reason) {
                if (reason !== "settings") render();
            },
        };
    };
})(Arena);
