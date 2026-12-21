(function (A) {
    "use strict";
    const tr = A.label;
    A.pages = Object.create(null);
    A.arenaList = () =>
        `<ul class="arena-list">${Object.values(A.arenas)
            .map((arena) => {
                const times = arena.controls.map(A.controlLabel);
                const description =
                    arena.id === "unlimited"
                        ? A.t("arena.noClock")
                        : arena.id === "custom"
                          ? A.t("arena.customShort")
                          : times.join("  ·  ");
                return `<li><a class="arena-item" href="${A.route("arenas", arena.id)}">
            ${A.icon(arena.icon, "arena-icon")}<span class="arena-label">${A.escape(A.arenaName(arena.id))}</span>
            <span class="arena-time">${A.escape(description)}</span>${A.icon("chevron")}</a></li>`;
            })
            .join("")}</ul>`;
    const latestPlayers = () => {
        const players = A.players()
            .filter((player) => !player.archived)
            .slice()
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 5);
        if (!players.length) return A.empty("empty.players") + A.linkBtn("nav.creator", "#creator", "", "add");
        return A.table(
            ["common.player", "common.style", "common.date"],
            players.map((player) => [
                `<span class="person">${A.avatar(player.avatar, 24, player.color)}${A.profileLink(player.name, player.id)}</span>`,
                A.escape(A.styleLabel(player.personality)),
                A.escape(A.date(player.createdAt)),
            ])
        );
    };
    A.rankingPreview = (arenaId, length = 5) => {
        const pool = A.store.ratings.pools[arenaId];
        const ratings = pool
            ? [...pool.values()].sort((a, b) => b.current - a.current || a.profile.name.localeCompare(b.profile.name))
            : [];
        if (!ratings.length) return A.empty("empty.ratings") + A.linkBtn("nav.arenas", "#arenas", "", "folder");
        return A.table(
            ["rating.place", "common.player", "rating.arenaElo", "stats.games"],
            ratings
                .slice(0, length)
                .map((rating, i) => [
                    A.num(i + 1),
                    A.profileLink(
                        A.playerById(rating.profile.playerId)?.name || rating.profile.name,
                        rating.profile.playerId
                    ),
                    A.escape(A.ratingText(rating)),
                    A.num(rating.ratedGames),
                ])
        );
    };
    A.pages.home = (root) => {
        root.innerHTML = `<section class="hero"><div class="hero-content">
            ${tr("home.welcome", "h1")}<p>${tr("home.welcomeText")}</p>
            <div class="actions">${A.btn("home.quick", "quick", "primary", "play")}${A.linkBtn("home.create", "#creator", "dark", "add")}
                ${A.linkBtn("sim.quick", "#settings/tools", "dark", "people")}
                ${A.linkBtn("nav.practice", "#practice", "dark", "play")}</div>
            <p class="club-intro">${tr("home.localInfo")} · <a href="#help/about">${tr("home.explain")}</a></p>
            </div><div class="hero-art" aria-hidden="true">
                <img class="rook" src="assets/pieces/bR.png" alt="">
                <img class="pawn" src="assets/pieces/bP.png" alt="">
                <img class="knight" src="assets/pieces/wN.png" alt="">
            </div>
        </section>
        ${A.panel(
            "home.club",
            `<div class="stack">
            <div class="autoplay-bar"><p data-home-club-state role="status"></p>
                <a class="btn small" href="#queues">${tr("queue.manage")}</a></div>
            <div class="live-grid" data-home-live-grid></div>
        </div>`,
            { icon: "play", extra: '<a href="#live">' + tr("nav.live") + "</a>" }
        )}
        <div class="home-metrics" data-home-metrics></div>
        <div class="columns home">
            ${A.panel("home.quick", A.setupMarkup({ quick: true }), {
                id: "quick-match",
                icon: "play",
                extra: '<a href="#battle">' + tr("setup.fullSetup") + "</a>",
            })}
            ${A.panel("nav.arenas", "<div data-arena-list></div>", { icon: "folder", flush: true })}
        </div>
        <div class="columns home">
            ${A.panel("home.recentMatches", "<div data-recent-matches></div>", { flush: true, icon: "archive", extra: '<a href="#history">' + tr("common.viewAll") + "</a>" })}
            ${A.panel(
                "home.topPlayers",
                `<div class="ranking-choice">${A.field(
                    "common.arena",
                    `<select name="featured-arena">${A.arenaOptions(A.store.data.settings.arena === "custom" ? "blitz" : A.store.data.settings.arena, false)}</select>`
                )}</div>
                <div data-home-rating></div>`,
                { flush: true, icon: "cup", extra: '<a href="#leaderboard">' + tr("common.viewAll") + "</a>" }
            )}
        </div>
        <div class="columns home">
            ${A.panel("home.recentPlayers", "<div data-recent-players></div>", { flush: true, icon: "people", extra: '<a href="#players">' + tr("common.viewAll") + "</a>" })}
            ${A.panel("home.guide", `<ol class="guide-steps"><li>${tr("home.step1")}</li><li>${tr("home.step2")}</li><li>${tr("home.step3")}</li></ol>`, { icon: "book" })}
        </div>`;
        const setup = A.bindSetup(root);
        const get = (selector) => A.query(root, selector);
        const clubGrid = get("[data-home-live-grid]"),
            liveBoards = A.mountLiveTables(clubGrid);
        const arena = get('[name="featured-arena"]');
        const rank = () => {
            get("[data-home-rating]").innerHTML = A.rankingPreview(arena.value);
        };
        function clubStatus() {
            const text = A.queueSummary(),
                area = get("[data-home-club-state]");
            if (area.textContent !== text) area.textContent = text;
        }
        function club() {
            const games = A.liveMatches(),
                auto = games.filter((match) => match.record.source === "autoplay");
            liveBoards.show((auto.length ? auto : games).slice(0, 3));
            clubStatus();
        }
        const clubTimer = setInterval(clubStatus, 1500);
        function update() {
            const finished = A.completed(A.store.data.matches);
            get("[data-home-metrics]").innerHTML =
                A.metric("home.playerCount", A.num(A.players().filter((player) => !player.archived).length)) +
                A.metric("home.gameCount", A.num(finished.length)) +
                A.metric("home.ratedCount", A.num(A.store.ratings.changes.size)) +
                A.metric("home.status", A.t("engine." + A.engineStatus));
            get("[data-recent-matches]").innerHTML = A.matchRows(
                [...finished].sort(A.byFinish).reverse(),
                "empty.matches",
                5
            );
            get("[data-recent-players]").innerHTML = latestPlayers();
            rank();
        }
        arena.addEventListener("change", rank);
        A.onAction(root, (action) => {
            if (action !== "quick") return;
            get("#quick-match").scrollIntoView({ block: "nearest", behavior: "smooth" });
            get('select[name="whiteStyle"]').focus({ preventScroll: true });
        });
        const listing = () => {
            get("[data-arena-list]").innerHTML = A.arenaList();
        };
        listing();
        update();
        club();
        return {
            destroy() {
                clearInterval(clubTimer);
                liveBoards.destroy();
            },
            engine() {
                setup.update();
                update();
                club();
            },
            active() {
                setup.update();
                club();
            },
            language() {
                listing();
                setup.language();
                update();
                liveBoards.language();
                club();
            },
            store(reason) {
                if (reason === "settings") liveBoards.redraw();
                else {
                    setup.update(true);
                    update();
                    club();
                }
            },
        };
    };
})(Arena);
