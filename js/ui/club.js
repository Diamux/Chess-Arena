(function (A) {
    "use strict";
    const tr = A.label;
    const bands = ["< 1200", "1200–1599", "1600–1999", "2000–2399", "2400+"];
    let arena;
    const poolId = () =>
        arena || (A.ratedArenas.includes(A.store.data.settings.arena) ? A.store.data.settings.arena : "blitz");
    const rank = (player) => {
        const elo = A.store.ratings.pools[poolId()].get(player.id + "/" + player.revision)?.current;
        return elo == null
            ? "unrated"
            : "elo" + [1200, 1600, 2000, 2400, Infinity].findIndex((x) => Math.round(elo) < x);
    };
    A.folderName = (key) =>
        key.startsWith("style-")
            ? A.styleName(key.slice(6))
            : key.startsWith("elo")
              ? "Elo " + (bands[Number(key.slice(3))] || "")
              : A.t("groups." + key);
    A.folderTree = (categories, id = "") => {
        const link = (key) => `<a href="#players/smart-${key}" ${id === "smart-" + key ? 'aria-current="page"' : ""}>
            ${A.icon("people")}${A.escape(A.folderName(key))}<small data-count="${key}"></small></a>`;
        const folder = (
            key,
            body,
            open
        ) => `<details ${open ? "open" : ""}><summary><span class="tree-toggle"></span>${tr(key)}</summary>
            <div class="tree-children">${body}</div></details>`;
        return (
            `<a href="#players">${A.icon("people")}${tr("player.all")}<small data-count="all"></small></a>` +
            ["favorite", "live", "archive"].map(link).join("") +
            folder(
                "common.style",
                A.playingStyles.map((k) => link("style-" + k)).join(""),
                id.startsWith("smart-style-")
            ) +
            folder(
                "groups.rank",
                `<select data-pool data-aria="common.arena">${A.arenaOptions(poolId(), false)}</select>` +
                    link("unrated") +
                    bands.map((_, i) => link("elo" + i)).join(""),
                /^smart-(elo|unrated)/.test(id)
            ) +
            folder("groups.manual", categories, id.startsWith("cat-"))
        );
    };
    const active = () => new Set(A.liveMatches().flatMap((m) => [m.record.white.playerId, m.record.black.playerId]));
    A.folderFilter = (key) => {
        const live = active();
        return (p) =>
            !key ||
            (key === "archive"
                ? p.archived
                : !p.archived &&
                  (key === "favorite"
                      ? p.favorite
                      : key === "live"
                        ? live.has(p.id)
                        : key === "style-" + A.identity(p.personality).base || key === rank(p)));
    };
    A.countFolders = (root) => {
        const live = active(),
            counts = new Map();
        const add = (k) => counts.set(k, (counts.get(k) || 0) + 1);
        for (const p of A.players()) {
            if (p.archived) {
                add("archive");
                continue;
            }
            add("all");
            add("style-" + A.identity(p.personality).base);
            add(rank(p));
            add("cat-" + p.category);
            if (p.favorite) add("favorite");
            if (live.has(p.id)) add("live");
        }
        for (const node of A.list(root, "[data-count]")) node.textContent = A.num(counts.get(node.dataset.count) || 0);
    };
    A.bindFolders = (root) => {
        for (const link of A.list(root, 'a[href^="#players/cat-"]')) {
            const count = document.createElement("small");
            count.dataset.count = link.hash.split("/")[1];
            link.append(count);
        }
        A.query(root, "[data-pool]").onchange = (e) => {
            arena = e.target.value;
            A.countFolders(root);
            if (location.hash.startsWith("#players/smart-")) A.refreshRoute();
        };
    };
    A.groupArena = poolId;
    A.setAppearance = (ids, key, value) =>
        A.store.transact("players", (db) => {
            for (const p of db.players)
                if (ids.has(p.id)) {
                    if (key === "favorite") {
                        if (value) p.favorite = true;
                        else delete p.favorite;
                    }
                    if (key === "color") p.color = A.tint(value);
                    p.updatedAt = new Date().toISOString();
                }
        });

    // Keep the help control outside its field label so it cannot change the input.
    for (const method of ["field", "toggle"]) {
        const render = A[method];
        A[method] = (...args) => {
            const key = "tip." + args[method === "field" ? 0 : 1];
            const field = render(...args);
            return A.i18n.has(key)
                ? `<div class="hint-field">${field}<button type="button" class="hint-key"
                data-hint="${key}" data-aria="${key}" aria-describedby="field-help"></button></div>`
                : field;
        };
    }
    const box = document.createElement("div");
    box.id = "field-help";
    box.className = "field-help";
    box.role = "tooltip";
    box.hidden = true;
    document.body.append(box);
    let anchor, pinned;
    function hide() {
        anchor = pinned = null;
        box.hidden = true;
    }
    function show(node) {
        anchor = node;
        box.textContent = A.t(node.dataset.hint);
        box.hidden = false;
        const r = node.getBoundingClientRect();
        box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left - 12)) + "px";
        box.style.top =
            (r.bottom + box.offsetHeight + 8 < innerHeight ? r.bottom + 5 : Math.max(5, r.top - box.offsetHeight - 5)) +
            "px";
    }
    for (const type of ["mouseover", "focusin", "click"])
        document.addEventListener(type, (e) => {
            const node = e.target.closest("[data-hint]");
            if (type === "click") {
                if (!node || node === pinned) {
                    hide();
                    return;
                }
                pinned = node;
            }
            if (node && (!pinned || type !== "mouseover")) show(node);
        });
    for (const type of ["mouseout", "focusout"])
        document.addEventListener(type, (e) => {
            if (e.target === anchor && (type === "focusout" || (!pinned && document.activeElement !== anchor))) hide();
        });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") hide();
    });
    window.addEventListener("scroll", hide, true);
    window.addEventListener("hashchange", hide);
    A.i18n.changed.on(hide);
})(Arena);
