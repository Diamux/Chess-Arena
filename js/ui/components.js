(function (A) {
    "use strict";
    const shapes = {
        palette:
            '<path d="M8 1a7 7 0 1 0 0 14c3 0-2-5 3-5s5-9-3-9Z"/><path stroke-width="2.4" d="M4 8h.1M6 5h.1M10 5h.1"/>',
        access: '<circle cx="8" cy="3" r="1.5"/><path d="M2 5l6 2 6-2M8 7v3l-4 5m4-5 4 5"/>',
        speaker: '<path d="M1 6h3l4-4v12l-4-4H1ZM11 5q3 3 0 6m2-8q4 5 0 10"/>',
        house: '<path d="M1 7 8 1l7 6M3 6v8h10V6M7 14v-4h3v4"/>',
        folder: '<path d="M1 5V3h5l2 2h7v8H1Z" fill="#edc85f"/><path d="M1 6h14"/>',
        people: '<circle cx="6" cy="5" r="2.5"/><path d="M1.5 13v-2a3.5 3.5 0 0 1 3.5-3.5h2a3.5 3.5 0 0 1 3.5 3.5v2ZM11 3a2.5 2.5 0 0 1 0 5m1 1a3 3 0 0 1 2.5 3v1"/>',
        pen: '<path d="m3 10-.7 3.7L6 13l8-8-3-3-8 8ZM9 4l3 3"/>',
        cup: '<path d="M5 2h6v4a3 3 0 0 1-6 0Zm0 1H2v1c0 3 2 4 4 4m5-5h3v1c0 3-2 4-4 4M8 9v4m-3 1h6"/>',
        archive: '<path d="M2 5h12v9H2zM1 2h14v3H1zM6 8h4"/>',
        chart: '<path d="M2 2v12h12M5 11l3-4 2 2 4-5"/>',
        cog: '<path d="m6 2 1-1h2l1 2 2-1 2 2-1 2 2 1v2l-2 1 1 2-2 2-2-1-1 2H7l-1-2-2 1-2-2 1-2-2-1V7l2-1-1-2 2-2Z"/><circle cx="8" cy="8" r="2.5"/>',
        help: '<circle cx="8" cy="8" r="6"/><path d="M6 6a2 2 0 1 1 3 1.5c-1 .6-1 1-1 2M8 12h.01"/>',
        bolt: '<path d="m9 1-6 8h4l-1 6 7-9H8z" fill="#eab353"/>',
        bullet: '<path d="M6 10V5l2-4 2 4v5m-5 0h6v4H5z" fill="#ccae69"/>',
        timer: '<circle cx="8" cy="9" r="5"/><path d="M6 1h4M8 1v3m4 0 1-1M8 6v3l2 1"/>',
        clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4v4l3 1"/>',
        infinity:
            '<path d="M8 8c-2-2.8-2.8-3.4-4-3.4A3.1 3.1 0 0 0 4 11c1.2 0 2-.7 4-3s2.8-3.4 4-3.4a3.1 3.1 0 0 1 0 6.4c-1.2 0-2-.7-4-3Z"/>',
        tools: '<path d="M3 2a4 4 0 0 0 5 5l5 6-2 2-6-6a4 4 0 0 1-4-5l3 2 2-2Z"/>',
        pause: '<path d="M4 3h2v10H4zM10 3h2v10h-2z" fill="currentColor"/>',
        stop: '<path d="M3 3h10v10H3z" fill="currentColor"/>',
        first: '<path d="M3 2v12M13 3 6 8l7 5z"/>',
        latest: '<path d="M13 2v12M3 3l7 5-7 5z"/>',
        back: '<path d="M11 3 5 8l6 5"/>',
        forward: '<path d="M5 3l6 5-6 5"/>',
        restart: '<path d="M2 3v5h5M2 8a6 6 0 1 1 2 4"/>',
        trash: '<path d="M2 4h12M6 4V2h4v2M4 4l1 10h6l1-10M8 7v4"/>',
        play: '<path d="M5 2v12l9-6Z" fill="currentColor"/>',
        add: '<path d="M2 8h12M8 2v12"/>',
        chevron: '<path d="m6 4 4 4-4 4"/>',
        swap: '<path d="M2 5h11m-3-3 3 3-3 3m4 3H3m3-3-3 3 3 3"/>',
        status: '<path d="m3 8 3 3 7-7"/>',
        book: '<path d="M1.5 3H5a3 3 0 0 1 3 2 3 3 0 0 1 3-2h3.5v9H11a3 3 0 0 0-3 2 3 3 0 0 0-3-2H1.5Zm6.5 2v9"/>',
        download: '<path d="M8 1v9M4.5 7 8 10.5 11.5 7M2 11v3h12v-3"/>',
    };
    A.icon = (name, className = "") =>
        `<svg class="icon ${className}" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${shapes[name] || shapes.chevron}</svg>`;
    A.label = (key, tag = "span") => `<${tag} data-t="${key}">${A.escape(A.t(key))}</${tag}>`;
    A.txt = (key, vars) => A.escape(A.t(key, vars));
    A.option = (value, label, selected = value, key = "") =>
        `<option value="${A.escape(value)}"${key ? ' data-t="' + key + '"' : ""}${String(value) === String(selected) ? " selected" : ""}>${A.escape(label)}</option>`;
    A.keyOption = (value, key, selected) => A.option(value, A.t(key), selected, key);
    A.arenaOptions = (selected, includeCustom = true) =>
        Object.keys(A.arenas)
            .filter((id) => includeCustom || id !== "custom")
            .map((id) => A.option(id, A.arenaName(id), selected, id === "custom" ? "arena.custom" : ""))
            .join("");
    A.growthField = (selected) =>
        A.field(
            "evo.growth",
            '<select name="growth">' +
                ["off", "light", "standard", "extended"]
                    .map((k) => A.keyOption(k, "evo." + k, selected || "standard"))
                    .join("") +
                "</select>"
        );
    A.speedOptions = (selected) =>
        A.speeds
            .map((speed) =>
                speed === 100
                    ? A.keyOption(speed, "battle.maximum", selected)
                    : A.option(speed, A.num(speed, 2) + "×", selected)
            )
            .join("");
    A.tint = (color) => (A.profileColors.includes(color) ? color : A.profileColors[0]);
    A.dot = (side) => `<i class="team-dot" aria-hidden="true" style="--team:${A.tint(side.color)}"></i>`;
    A.avatar = (value, size = 28, color = "") => {
        const style = `width:${size}px;height:${size}px;${color ? "--team:" + A.tint(color) : ""}`;
        return value
            ? `<img class="avatar" src="assets/pieces/${A.escape(value)}.png" style="${style}" alt="">`
            : `<span class="avatar avatar-empty" style="${style}">${A.icon("people")}</span>`;
    };
    A.colorOptions = (current) => A.profileColors.map((c, i) => A.keyOption(c, "color." + i, current)).join("");
    A.swatches = (name, selected, multi = false) =>
        `<div class="swatches">${A.profileColors
            .map(
                (c, i) =>
                    `<label style="--team:${c}" data-title="color.${i}"><input type="${multi ? "checkbox" : "radio"}" name="${name}" value="${c}"
            data-aria="color.${i}" ${multi || c === selected ? "checked" : ""}><span></span></label>`
            )
            .join("")}</div>`;
    const buttonIcon = (action) => {
        if (action.startsWith("delete-")) return "trash";
        if (action.startsWith("stop-")) return "stop";
        if (action.includes("pause")) return "pause";
        return (
            { step: "latest", flip: "swap", save: "status", previous: "back", next: "forward" }[action] ||
            (["first", "back", "forward", "latest", "restart", "stop"].includes(action) ? action : "")
        );
    };
    A.btn = (key, action, tone = "", icon = buttonIcon(action)) =>
        `<button type="button" class="btn ${tone}" data-action="${action}">${icon ? A.icon(icon) : ""}${A.label(key)}</button>`;
    A.linkBtn = (key, href, tone = "", icon) =>
        `<a class="btn ${tone}" href="${A.escape(href)}">${icon ? A.icon(icon) : ""}${A.label(key)}</a>`;
    A.panel = (
        title,
        body,
        options = {}
    ) => `<section class="panel ${options.className || ""}"${options.id ? ' id="' + options.id + '"' : ""}>
        <header class="panel-head"><h2>${options.icon ? A.icon(options.icon) : ""}${options.titleHtml || A.label(title)}</h2>${options.extra || ""}</header>
        <div class="panel-body${options.flush ? " flush" : ""}">${body}</div>
    </section>`;
    A.field = (key, html, className = "") => `<label class="field ${className}">${A.label(key, "span")}${html}</label>`;
    A.numberField = (name, key, value, min, max, step = 1) =>
        A.field(
            key,
            `<input type="number" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}" required>`
        );
    A.toggle = (name, key, checked) =>
        `<label class="toggle"><input type="checkbox" name="${name}"${checked ? " checked" : ""}>${A.label(key)}</label>`;
    A.empty = (key) => `<div class="empty">${A.label(key)}</div>`;
    A.note = (key, kind = "") => `<p class="note ${kind}">${A.label(key)}</p>`;
    A.errorText = (error) => (A.i18n.has(error?.message) ? error.message : "error.data");
    A.onAction = (root, callback) =>
        root.addEventListener("click", (event) => {
            const node = event.target.closest("[data-action]");
            if (node && root.contains(node) && !node.disabled) callback(node.dataset.action, node, event);
        });
    let notificationTimer;
    A.notice = (key, kind = "ok", values) => {
        const box = document.getElementById("notices");
        if (!box) return;
        clearTimeout(notificationTimer);
        box.className = "notices visible " + kind;
        box.textContent = A.t(key, values);
        notificationTimer = setTimeout(() => {
            box.className = "notices";
        }, 5200);
    };
    A.confirm = (key) => {
        const dialog = A.query(document, "#dialog");
        dialog.innerHTML = `<form method="dialog"><h2 id="dialog-title">${A.label("common.confirm", "span")}</h2><p>${A.label(key)}</p>
            <div class="actions"><button class="btn" type="submit" value="cancel" autofocus>${A.label("common.cancel")}</button>
            <button class="btn primary" type="submit" value="ok">${A.label("common.confirm")}</button></div></form>`;
        return new Promise((resolve) => {
            dialog.returnValue = "";
            dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
            dialog.showModal();
        });
    };
    A.copyText = async (value, titleKey) => {
        try {
            await navigator.clipboard.writeText(value);
            A.notice("notice.copied");
        } catch {
            const dialog = A.query(document, "#dialog");
            dialog.innerHTML = `<form method="dialog"><h2 id="dialog-title">${A.label(titleKey)}</h2><label class="field">
                ${A.label("common.selectCopy")}<textarea rows="3" readonly></textarea></label>
                <button class="btn primary" type="submit">${A.label("common.close")}</button></form>`;
            const input = A.query(dialog, "textarea");
            input.value = value;
            dialog.showModal();
            input.focus();
            input.select();
        }
    };
    A.formError = (scope, key) => {
        const node = A.query(scope, "[data-error]");
        if (!node) {
            if (key) A.notice(key, "warn");
            return;
        }
        node.hidden = !key;
        if (key) {
            node.dataset.t = key;
            node.textContent = A.t(key);
        } else {
            delete node.dataset.t;
            node.textContent = "";
        }
    };
    A.bindImport = (input, accept, callback = () => {}, progress) =>
        input.addEventListener("change", async () => {
            const file = input.files[0];
            if (!file) return;
            input.disabled = true;
            try {
                const count = await A.importFile(file, accept, progress);
                A.notice(count ? "notice.imported" : "notice.duplicate", "ok", { count, number: A.num(count) });
                callback();
            } catch (error) {
                A.notice(A.errorText(error), "warn");
            } finally {
                input.disabled = false;
                input.value = "";
                progress?.(0, 0);
            }
        });
    A.paginate = (rows, page, size = 18) => {
        const pages = Math.max(1, Math.ceil(rows.length / size));
        const active = A.clamp(page, 0, pages - 1);
        return {
            rows: rows.slice(active * size, (active + 1) * size),
            active,
            html:
                pages > 1
                    ? `<div class="pagination">${A.btn("common.previous", "previous")}<span>${A.txt("common.page", { page: A.num(active + 1), total: A.num(pages) })}</span>${A.btn("common.next", "next")}</div>`
                    : "",
            enable(root) {
                const prev = A.query(root, '[data-action="previous"]'),
                    next = A.query(root, '[data-action="next"]');
                if (prev) prev.disabled = active === 0;
                if (next) next.disabled = active === pages - 1;
            },
        };
    };
    A.table = (
        headers,
        rows,
        className = ""
    ) => `<div class="table-wrap" role="region" tabindex="0" aria-label="${A.txt("shell.table")}"><table class="data-table ${className}">
        <thead><tr>${headers.map((key) => `<th scope="col">${A.label(key)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;
    A.profileLink = (name, id) => (id ? `<a href="${A.route("players", id)}">${A.escape(name)}</a>` : A.escape(name));
    A.placementLabel = (place, lastPlace) =>
        A.txt(lastPlace > place ? "prize.tiedRange" : "prize.place", { place: A.num(place), last: A.num(lastPlace) });
    function fixtureStage(fixture) {
        if (fixture?.bracket === "bronze") return A.t("tournament.bracket.bronze");
        return fixture?.bracket
            ? A.t("tournament.bracket." + fixture.bracket) + " · " + A.num(fixture.round)
            : A.num(fixture?.round ?? null);
    }
    A.fixtureStage = fixtureStage;
    A.matchLink = (record) =>
        `${record.sample != null || record.batch ? '<small class="sim-badge">' + (record.batch ? "SF" : "SIM") + "</small> " : ""}<a class="match-link" href="${A.route(A.matchById(record.id)?.live ? "battle" : "history", record.id)}">${A.dot(record.white)}${A.escape(record.white.name)} <b>–</b> ${A.dot(record.black)}${A.escape(record.black.name)}</a>`;
    A.sourceFilter = () =>
        A.field(
            "live.source",
            `<select name="source">${A.keyOption("", "common.all", "")}
        ${["manual", "autoplay", "tournament"].map((key) => A.keyOption(key, "live." + key, "")).join("")}</select>`
        );
    A.stateLabel = (match) =>
        A.t("phase." + (match.status === "in_progress" && !A.matchById(match.id)?.live ? "unfinished" : match.status));
    A.matchRows = (records, emptyKey = "empty.matches", count = 0) => {
        if (!records.length) return A.empty(emptyKey);
        const rows = (count ? records.slice(0, count) : records).map((record) => [
            A.matchLink(record),
            A.escape(A.arenaName(record.arenaId)),
            A.escape(A.controlLabel(record.control)),
            A.escape(record.status === "finished" ? record.result : A.stateLabel(record)),
            A.escape(A.date(record.endedAt || record.startedAt, true)),
        ]);
        return A.table(["history.match", "common.arena", "common.tempo", "history.result", "common.date"], rows);
    };
    A.metric = (key, value) => `<div class="metric"><strong>${A.escape(value)}</strong>${A.label(key)}</div>`;
    A.arenaElo = (arenaId, snapshot) => A.store.ratings.pools[arenaId]?.get(A.ratingKey(snapshot)) || null;
    A.ratingText = (rating) =>
        rating ? A.num(Math.round(rating.current)) + (rating.provisional ? " *" : "") : A.t("player.unrated");
    A.strength = (engine, compact = false) =>
        engine.strengthMode === "rookie"
            ? A.t("strength.rookie")
            : engine.strengthMode === "elo"
              ? A.num(engine.targetElo)
              : engine.strengthMode === "skill"
                ? A.t("strength.skillValue", { value: engine.skillLevel })
                : A.t(compact ? "strength.fullShort" : "strength.full");
    A.liveAudio = (type, settings = A.store.data.settings) => {
        const audio = new Audio("assets/sounds/" + type + ".wav");
        audio.volume = settings.volume / 100;
        audio.play().catch(() => {});
    };
})(Arena);
