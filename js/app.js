(async function (A) {
    "use strict";
    await A.store.ready;
    document.addEventListener(
        "invalid",
        (event) => {
            for (let node = event.target.parentElement; node; node = node.parentElement)
                if (node.tagName === "DETAILS") node.open = true;
        },
        true
    );
    // Share interface preferences only. Each club keeps its own game defaults.
    const prefKey = "SzachArena.appearance.v1";
    const shared = [
        "lang",
        "season",
        "snowfall",
        "ornaments",
        ...Object.keys(A.looks),
        "motion",
        "lightField",
        "darkField",
        "tint",
        "outside",
        "outline",
        "underline",
        "strongFocus",
        "symbols",
        "boardSize",
        "animation",
        "animationMs",
        "coordinates",
        "highlight",
        "checkHighlight",
    ];
    function loadPreferences() {
        try {
            const raw = JSON.parse(localStorage.getItem(prefKey));
            if (!raw) return;
            const checked = A.checkedSettings(raw);
            for (const k of shared) if (A.own(raw, k)) A.store.data.settings[k] = checked[k];
        } catch {
            /* The club still has its own validated settings. */
        }
    }
    function sharePreferences() {
        try {
            localStorage.setItem(
                prefKey,
                JSON.stringify(Object.fromEntries(shared.map((k) => [k, A.store.data.settings[k]])))
            );
        } catch {
            /* Storage may be unavailable in private mode. */
        }
    }
    loadPreferences();
    if (!A.simulation && !A.store.issue) sharePreferences();
    window.addEventListener("storage", (e) => {
        if (e.key !== prefKey) return;
        loadPreferences();
        applyAppearance();
        A.i18n.setLanguage(A.store.data.settings.lang);
    });
    const main = A.query(document, "#content"),
        nav = A.query(document, "#main-nav");
    const sidebar = A.query(document, "#sidebar"),
        crumbs = A.query(document, "#breadcrumbs");
    const navIcons = {
        home: "house",
        arenas: "folder",
        live: "play",
        queues: "people",
        tournaments: "cup",
        practice: "play",
        players: "people",
        creator: "pen",
        results: "chart",
        leaderboard: "chart",
        history: "archive",
        statistics: "chart",
        settings: "cog",
        help: "help",
    };
    const navigation = [
        ["home"],
        ["arenas"],
        ["live"],
        ["queues"],
        ["tournaments"],
        ["players", ["players", "creator", "practice"]],
        ["results", ["leaderboard", "history", "statistics"]],
        ["settings"],
    ];
    const compactLinks = navigation.flatMap(([id, pages]) => pages || [id]).concat("help");
    let current = null,
        view = null;
    const tr = A.label;
    const offline = A.query(document, "#engine-status");
    const systemContrast = window.matchMedia("(prefers-contrast: more)");
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
    const quick = document.querySelector(".quick-look");
    const quickKeys = ["scheme", "contrast", "textSize"];
    quick.querySelector(".look-menu").innerHTML =
        quickKeys
            .map((name) =>
                A.field(
                    "settings." + name,
                    `<select name="${name}">${A.looks[name].map((key) => A.keyOption(key, name + "." + key, A.store.data.settings[name])).join("")}</select>`
                )
            )
            .join("") +
        '<a href="#settings/appearance">' +
        tr("prefs.all") +
        "</a>";
    quick.onchange = async (event) => {
        const { name, value } = event.target;
        try {
            await A.store.settings({ [name]: value });
            view?.quickChange?.(name, value);
        } catch (error) {
            applyAppearance();
            A.notice(A.errorText(error), "warn");
        }
    };
    quick.onkeydown = (event) => {
        if (event.key === "Escape" && quick.open) {
            event.stopPropagation();
            quick.open = false;
            quick.querySelector("summary").focus();
        }
    };
    document.addEventListener("click", (event) => {
        if (!quick.contains(event.target) || event.target.closest("a")) quick.open = false;
    });
    quick.onfocusout = (event) => {
        if (event.relatedTarget && !quick.contains(event.relatedTarget)) quick.open = false;
    };
    function applyAppearance() {
        const { contrast, textSize, motion } = A.store.data.settings;
        const html = document.documentElement;
        const season = A.seasonAt(new Date(), A.store.data.settings.season);
        html.dataset.season = season;
        html.dataset.snowfall = String(A.store.data.settings.snowfall);
        html.dataset.ornaments = String(A.store.data.settings.ornaments);
        html.dataset.contrast =
            contrast === "high" || (contrast === "system" && systemContrast.matches) ? "high" : "normal";
        const settings = A.store.data.settings;
        html.dataset.scheme = settings.scheme === "system" ? (systemDark.matches ? "dark" : "light") : settings.scheme;
        for (const name of ["underline", "strongFocus", "symbols"]) html.dataset[name] = settings[name];
        for (const name of quickKeys) quick.querySelector('[name="' + name + '"]').value = settings[name];
        html.dataset.textSize = textSize;
        html.dataset.motion = motion;
    }
    systemDark.addEventListener("change", applyAppearance);
    systemContrast.addEventListener("change", applyAppearance);
    const getRoute = () => {
        const [raw, encoded] = location.hash.slice(1).split("/");
        const page = A.own(A.pages, raw) ? raw : "home";
        let id = "";
        try {
            id = decodeURIComponent(encoded || "");
        } catch {
            id = "";
        }
        return { page, id: /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(id) ? id : "" };
    };
    document.getElementById("sim-notice").hidden = !A.simulation;
    const primary = (route) =>
        route.page === "battle" ? (route.id === "live" || A.matchById(route.id) ? "live" : "arenas") : route.page;
    function navLinks() {
        const active = primary(current);
        const link = (
            id,
            cssClass = "",
            label = id
        ) => `<a class="${cssClass}" href="#${id}"${active === id ? ' aria-current="page"' : ""}>
            ${A.icon(navIcons[id])}${tr("nav." + label)}</a>`;
        const dropdown = (
            id,
            pages,
            cssClass = "",
            currentPage = pages.includes(active)
        ) => `<details class="nav-group nav-${id} ${cssClass}">
            <summary${currentPage ? " data-current" : ""}>${navIcons[id] ? A.icon(navIcons[id]) : ""}
                ${tr("nav." + id)} <span class="nav-caret" aria-hidden="true"></span></summary>
            <div class="nav-dropdown">${pages.map((page) => link(page)).join("")}</div></details>`;
        return (
            navigation
                .map(([id, pages]) =>
                    pages
                        ? dropdown(id, pages, "nav-wide")
                        : link(id, id === "settings" ? "nav-wide nav-settings" : "nav-wide")
                )
                .join("") +
            link("home", "nav-compact", "start") +
            link("live", "nav-compact") +
            dropdown("menu", compactLinks, "nav-compact nav-mobile", !["home", "live"].includes(active))
        );
    }
    function closeNav(except = null) {
        for (const group of A.list(nav, "details[open]")) if (group !== except) group.open = false;
    }
    nav.addEventListener("click", (event) => {
        const summary = event.target.closest("summary");
        if (summary) closeNav(summary.parentElement);
        else if (event.target.closest(".nav-dropdown a")) {
            A.query(event.target.closest("details"), "summary").focus({ preventScroll: true });
            closeNav();
        }
    });
    nav.addEventListener("focusout", (event) => {
        const group = event.target.closest("details");
        if (group && event.relatedTarget && !group.contains(event.relatedTarget)) group.open = false;
    });
    nav.addEventListener("keydown", (event) => {
        const group = event.target.closest("details[open]");
        if (event.key === "Escape" && group) {
            event.preventDefault();
            group.open = false;
            A.query(group, "summary").focus();
        }
    });
    const treeLink = (route, key, icon, direct = false) => {
        const active = "#" + current.page + (current.id ? "/" + current.id : "") === route;
        return `<a href="${A.escape(route)}"${active ? ' aria-current="page"' : ""}>${A.icon(icon)}${direct ? A.escape(key) : tr(key)}</a>`;
    };
    function renderSidebar() {
        const settings = A.store.data.settings;
        const pinned = A.players()
            .filter((p) => p.favorite && !p.archived)
            .slice(0, 5)
            .map((p) => treeLink("#players/" + p.id, p.name, "people", true))
            .join("");
        const categories = A.store.data.categories
            .map((category) =>
                treeLink(A.route("players", "cat-" + category.id), A.categoryName(category.id), "folder", true)
            )
            .join("");
        const fold = (id, label, children) =>
            `<details data-folder="${id}"${settings.folders[id] ? " open" : ""}><summary><span class="tree-toggle" aria-hidden="true"></span>
                ${A.icon("folder")}${tr(label)}</summary><div class="tree-children">${children}</div></details>`;
        sidebar.innerHTML =
            `<a class="live-shortcut" href="#live" hidden>${A.icon("play")} <span data-live-shortcut></span></a>` +
            A.panel(
                "shell.myArena",
                `<nav class="tree" data-aria="shell.sidebar">
                ${treeLink("#creator", "nav.creator", "add")}
                ${treeLink("#battle", "setup.newMatch", "play")}
                ${treeLink("#queues/new", "bulk.queueSetup", "people")}
                ${pinned ? fold("stars", "groups.favorite", pinned + treeLink("#players/smart-favorite", "sim.showAll", "folder")) : ""}
                ${fold("players", "shell.myPlayers", A.folderTree(categories, current.id))}
                <div class="tree-children" data-live-links></div>
            </nav>`,
                { icon: "folder", flush: true }
            ) +
            A.panel(
                "shell.summary",
                `<div class="side-summary"><dl>
                ${["home.playerCount", "home.gameCount", "home.ratedCount", "nav.tournaments", "usage.saved"].map((key) => `<div><dt>${tr(key)}</dt><dd data-side-stat></dd></div>`).join("")}
                </dl></div>`,
                { icon: "chart", flush: true }
            ) +
            A.panel(
                "shell.help",
                `<div class="stack"><p class="subtle">${tr("shell.helpText")}</p>
                <a href="#help">${tr("home.guide")}</a></div>`,
                { icon: "help" }
            );
        for (const item of A.list(sidebar, "[data-folder]"))
            item.addEventListener("toggle", () => {
                if (!item.isConnected || item.open === A.store.data.settings.folders[item.dataset.folder]) return;
                void A.store.settings({
                    folders: { ...A.store.data.settings.folders, [item.dataset.folder]: item.open },
                });
            });
        A.bindFolders(sidebar);
        A.localize(sidebar);
        updateSidebarCounts();
    }
    function updateSidebarCounts() {
        A.countFolders(sidebar);
        const live = A.liveMatches().length,
            shortcut = A.query(sidebar, ".live-shortcut");
        const counts = [
            A.players().filter((player) => !player.archived).length,
            A.completed(A.store.data.matches).length,
            A.store.ratings.changes.size,
            A.store.data.tournaments.filter((t) => t.phase === "running").length,
        ];
        const archive = A.store.archive;
        const bytes = archive
            ? archive.blocks.reduce((sum, b) => sum + b.size, 0) + (archive.manifestSize || 0)
            : A.store.saved?.length || 0;
        const links = A.query(sidebar, "[data-live-links]");
        const priorScroll = links.scrollTop;
        links.innerHTML = A.liveMatches()
            .map(({ record: m }) =>
                treeLink("#battle/" + m.id, m.white.name + " – " + m.black.name, "play", true).replace(
                    "</a>",
                    "<small data-table-meta></small></a>"
                )
            )
            .join("");
        links.scrollTop = priorScroll;
        updateTableClocks();
        shortcut.hidden = !live;
        A.query(shortcut, "[data-live-shortcut]").textContent = A.t("live.counter", {
            count: A.num(live),
            max: A.num(A.tableLimit()),
        });
        A.list(sidebar, "[data-side-stat]").forEach((node, i) => {
            node.textContent = i < counts.length ? A.num(counts[i]) : A.num(bytes / 1048576, 2) + " MiB";
        });
    }
    function renderBreadcrumb() {
        const { page, id } = current;
        if (page === "home") {
            crumbs.innerHTML = A.icon("house") + tr("nav.home");
            return;
        }
        let name = "",
            base = primary(current);
        if ((page === "arenas" || page === "leaderboard") && A.own(A.arenas, id)) name = A.arenaName(id);
        else if (page === "players")
            name = id.startsWith("smart-")
                ? A.folderName(id.slice(6))
                : id.startsWith("cat-")
                  ? A.categoryName(id.slice(4))
                  : A.playerById(id)?.name || "";
        else if (page === "history" && id) name = A.t("history.replay");
        else if (page === "battle") name = A.t(base === "live" ? "battle.title" : "setup.title");
        else if (page === "tournaments" && id)
            name = id === "new" ? A.t("tournament.new") : A.tournamentById(id)?.name || "";
        else if (page === "queues" && id) name = id === "new" ? A.t("queue.new") : A.queueName(A.queueById(id));
        else if (page === "statistics" && id === "compare") name = A.t("stats.compare");
        else if (page === "help" && id)
            name = A.t(
                id === "changes"
                    ? "changes.title"
                    : id === "privacy"
                      ? "help.privacy"
                      : id === "licenses"
                        ? "help.licenses"
                        : "help.about"
            );
        crumbs.innerHTML = `${A.icon("house")}<a href="#home">${tr("nav.home")}</a>${A.icon("chevron")}
            ${name ? `<a href="#${base}">${tr("nav." + base)}</a>${A.icon("chevron")}<span>${A.escape(name)}</span>` : tr("nav." + base)}`;
    }
    function renderStatus() {
        offline.className = "engine-badge " + A.engineStatus;
        offline.innerHTML = `<span class="light"></span>${tr("engine." + A.engineStatus)}`;
        offline.title = A.engineInfo?.name || A.t("engine." + A.engineStatus);
        for (const node of A.list(document, "[data-lang]"))
            node.setAttribute("aria-pressed", String(node.dataset.lang === A.i18n.language));
        const issue = A.query(document, "#storage-warning");
        A.generatorStatus();
        issue.hidden = !A.store.issue;
        if (!issue.hidden)
            issue.innerHTML = A.txt(A.store.issue) + ' <a href="#settings/data">' + A.txt("settings.backup") + "</a>";
    }
    function loadEngine() {
        if (A.engineStatus !== "idle") return;
        const { players, tournaments, queues, settings } = A.store.data;
        if (
            tournaments.some((t) => t.phase === "running") ||
            queues.some((q) => q.enabled) ||
            (settings.autoStudy &&
                settings.errorMemory &&
                !settings.freeze &&
                players.some((p) => p.career?.queue.length && !p.archived && p.growth !== "off")) ||
            ["battle", "queues", "settings", "practice"].includes(current.page)
        )
            void A.probeEngine();
        else if (current.page === "home")
            requestAnimationFrame(() => {
                if (current.page === "home" && A.engineStatus === "idle") void A.probeEngine();
            });
    }
    function navigate() {
        if (location.hash === "#content" && current) {
            main.focus();
            return;
        }
        if (location.hash === "#live/autoplay")
            history.replaceState(null, "", A.route("queues", A.queueById(A.legacyQueueId)?.id));
        const route = getRoute();
        if (current?.page === route.page && current?.id === route.id) return;
        if (route.page === "settings" && current?.page === "settings" && view?.section) {
            current = route;
            view.section(route.id);
            renderBreadcrumb();
            return;
        }
        const switching =
            current?.page === "battle" && route.page === "battle" && A.matchById(route.id) && A.matchById(current.id);
        const pageChange = Boolean(current) && !switching;
        view?.destroy?.();
        current = route;
        nav.innerHTML = navLinks();
        const content = document.createElement("div");
        content.className = "page-view";
        main.replaceChildren(content);
        view = (A.pages[current.page] || A.pages.home)(content, current.id) || {};
        renderBreadcrumb();
        renderSidebar();
        A.localize(main);
        A.localize(document.querySelector(".portal"));
        loadEngine();
        document.title = A.t("nav." + primary(current)) + " | SzachArena.pl";
        if (pageChange || location.hash === "#content") {
            window.scrollTo(0, 0);
            main.focus({ preventScroll: true });
        }
    }
    A.switchTable = (match) => {
        if (!match?.live) return;
        match.viewer.mode = "live";
        const focus = document.activeElement?.dataset.action;
        const top = window.scrollY;
        history.replaceState(null, "", A.route("battle", match.record.id));
        navigate();
        window.scrollTo(0, top);
        const target =
            focus === "table-next" || focus === "table-prev" ? '[data-action="' + focus + '"]' : "[data-tables]";
        main.querySelector(target)?.focus({ preventScroll: true });
    };
    A.currentRoute = () => current;
    A.refreshRoute = () => {
        current = null;
        navigate();
    };
    for (const version of A.list(document, ".version")) version.textContent = "v" + A.version;
    A.query(document, ".languages").innerHTML = A.i18n
        .languages()
        .map(
            (language) =>
                '<button type="button" class="language" aria-pressed="false" data-lang="' +
                language +
                '" lang="' +
                language +
                '">' +
                language.toUpperCase() +
                "</button>"
        )
        .join('<span aria-hidden="true">|</span>');
    for (const button of A.list(document, "[data-lang]"))
        button.addEventListener("click", async () => {
            const language = button.dataset.lang;
            A.i18n.setLanguage(language);
            try {
                await A.store.settings({ lang: language });
            } catch (error) {
                A.notice(A.errorText(error), "warn");
            }
        });
    A.i18n.setLanguage(A.store.data.settings.lang);
    A.i18n.changed.on(() => {
        renderSidebar();
        renderBreadcrumb();
        renderStatus();
        A.localize(document);
        view?.language?.();
        document.title = A.t("nav." + primary(current)) + " | SzachArena.pl";
    });
    function updateVersion() {
        const link = document.querySelector(".masthead .version");
        try {
            if (location.hash === "#help/changes") localStorage.setItem("SzachArena.read", A.version);
            const unread = localStorage.getItem("SzachArena.read") !== A.version;
            link.classList.toggle("unread", unread);
            link.innerHTML = "v" + A.version + (unread ? " · " + tr("changes.new") : "");
        } catch {
            /* Optional read marker. */
        }
    }
    updateVersion();
    window.addEventListener("hashchange", updateVersion);
    A.engineChanged.on(() => {
        renderStatus();
        view?.engine?.();
    });
    A.store.changed.on((reason) => {
        if (current) loadEngine();
        if (reason === "external") loadPreferences();
        if (["settings", "reset", "import"].includes(reason) && !A.store.dirty) sharePreferences();
        if (reason === "draft") {
            renderStatus();
            return;
        }
        renderStatus();
        applyAppearance();
        if (["import", "reset", "external"].includes(reason)) {
            const lang = A.store.data.settings.lang || A.i18n.browserLanguage();
            if (A.i18n.language !== lang) A.i18n.setLanguage(lang);
        }
        if (["players", "categories", "reset", "import", "external", "generation"].includes(reason)) {
            renderSidebar();
            renderBreadcrumb();
        } else if (reason !== "review") updateSidebarCounts();
        if (reason === "queues" && current?.page === "queues") renderBreadcrumb();
        view?.store?.(reason === "generation" ? "import" : reason);
    });
    function updateTableClocks() {
        if (document.hidden) return;
        for (const meta of A.list(sidebar, "[data-table-meta]")) {
            const match = A.matchById(meta.parentElement.hash.slice("#battle/".length));
            if (!match?.live) continue;
            const clocks = match.clock.snapshot(),
                row = match.record.moves.at(-1);
            const score = A.whiteScore(A.playedScore(row), row?.color);
            const value = [
                match.game.turn() === "w" ? "○" : "●",
                A.num(match.record.moves.length),
                match.clock.timed ? A.clockLabel(clocks.w) + " / " + A.clockLabel(clocks.b) : "",
                score ? A.scoreLabel(score) : "",
            ]
                .filter(Boolean)
                .join(" · ");
            if (meta.textContent !== value) meta.textContent = value;
        }
    }
    setInterval(updateTableClocks, 1000);
    setInterval(() => {
        if (!document.hidden) void A.studyNext().catch((error) => console.warn("Review deferred", error));
    }, 5000);
    A.gameChanged.on(({ kind, match }) => {
        if (["phase", "finish", "saved"].includes(kind)) {
            updateSidebarCounts();
            view?.active?.(match);
        }
    });
    document.addEventListener("click", (event) => {
        const link = event.target.closest('a[href^="#battle/"]');
        if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
            const match = A.matchById(link.hash.slice("#battle/".length));
            if (match?.live && match.record.event) match.viewer.mode = "live";
        }
        if (!nav.contains(event.target)) closeNav();
        const skip = event.target.closest(".skip");
        if (skip) {
            event.preventDefault();
            main.focus();
        }
    });
    window.addEventListener("hashchange", navigate);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) applyAppearance();
    });
    setInterval(applyAppearance, 3600000);
    applyAppearance();
    navigate();
    renderStatus();
    if (A.store.upgradeCopy || A.store.upgradeWarning)
        A.notice(
            A.store.upgradeCopy ? "evo.backupReady" : "evo.backupWarning",
            A.store.upgradeWarning ? "warn" : undefined
        );
    A.wakeAutomation();
})(Arena);
