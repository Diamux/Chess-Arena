(function (A) {
    "use strict";
    const tr = A.label;
    const selection = (name, key, options) => A.field(key, `<select name="${name}">${options}</select>`);
    A.pages.settings = (root, id) => {
        const tabs = ["general", "appearance", "engine", "data"];
        const current = A.store.data.settings;
        const checks = (keys, prefix) => keys.map((name) => A.toggle(name, prefix + name, current[name])).join("");
        const options = (keys, prefix, selected) =>
            keys.map((key) => A.keyOption(key, prefix + key, selected)).join("");
        const general = `<div class="form-grid two">
            ${A.field("practice.name", '<input name="profileName" maxlength="48" value="' + A.escape(current.profileName || "") + '">')}
            ${selection(
                "lang",
                "settings.language",
                A.i18n
                    .languages()
                    .map((id) => A.option(id, A.i18n.languageName(id), A.i18n.language))
                    .join("")
            )}
        </div>`;
        const game = `<div class="form-grid two">
            ${selection("arena", "settings.defaultArena", A.arenaOptions(current.arena))}
            ${selection("tempo", "settings.defaultTempo", "")}
            ${selection("speed", "settings.defaultSpeed", A.speedOptions(current.speed))}
            ${selection("switchDelay", "watch.delay", [0, 1, 3, 5, 10].map((n) => A.option(n, n ? n + " s" : A.t("watch.now"), current.switchDelay)).join(""))}
        </div><div class="form-grid two archive-options">
            ${selection("detail", "archive.detail", options(["eco", "standard", "full"], "archive.", current.detail))}
            <p class="note">${tr("archive.hint")}</p>
        </div><div class="settings-checks game-checks">
            ${A.toggle("fastMoves", "watch.fast", current.fastMoves)}
            ${checks(["autosave"], "settings.")}
        </div>`;
        const learning = `<details class="info learning-settings"><summary>${tr("evo.title")}</summary><div class="details-body stack">
            <div class="form-grid two">
            ${selection("memory", "evo.memory", options(["economy", "standard", "extended"], "evo.", current.memory))}
            ${selection("evolutionMode", "evo.event", options(["frozen", "round", "continuous"], "evo.", current.evolutionMode))}
            </div>
            <div class="settings-checks">${checks(["freeze", "bookMemory", "errorMemory", "adapt", "autoStudy"], "evo.")}</div>
            ${A.note("evo.studyHint")}
        </div></details>`;
        const look = (name, prefix = name) =>
            selection(name, "settings." + name, options(A.looks[name], prefix + ".", current[name]));
        const appearance = `<div class="form-grid two">
            ${look("scheme")}
            ${selection("season", "season.title", options(A.seasons, "season.", current.season))}
            <div class="settings-checks">
                ${A.toggle("ornaments", "season.ornaments", current.ornaments)}
                ${A.toggle("snowfall", "season.snow", current.snowfall)}
            </div>
        </div><div class="theme-preview" aria-hidden="true"><strong>SzachArena.pl</strong></div>`;
        const board = `<div class="board-options"><div><div class="form-grid two">
            ${look("boardTheme", "theme")}
            ${selection(
                "pieceStyle",
                "settings.pieceStyle",
                options(
                    A.looks.pieceStyle.filter((id) => id !== "sepia"),
                    "pieceStyle.",
                    current.pieceStyle === "sepia" ? "classic" : current.pieceStyle
                )
            )}
            ${["lightField", "darkField"].map((name) => A.field("settings." + name, `<input type="color" name="${name}" value="${current[name]}">`)).join("")}
            ${look("pieceSize")}
            ${A.numberField("boardSize", "settings.boardSize", current.boardSize, 260, 640)}
            ${A.numberField("animationMs", "settings.animationMs", current.animationMs, 0, 450)}
            ${A.toggle("tint", "pieceStyle.sepia", current.tint || current.pieceStyle === "sepia")}
        </div><div class="form-grid two settings-checks">
            ${checks(["animation", "highlight", "checkHighlight", "coordinates", "outside", "outline"], "settings.")}
        </div></div><div class="sample">
            <div data-sample></div>
            ${A.btn("prefs.move", "sample-move")}
            <small data-sample-note hidden>${tr("prefs.override")}</small>
        </div></div>`;
        const audio = `<div class="stack">
            <div class="form-grid two settings-checks">${checks(["soundMove", "soundCapture", "soundCheck", "soundEnd"], "settings.")}</div>
            <div class="audio-preview">
                ${A.field(
                    "settings.volume",
                    `<span class="audio-volume-control">
                    <input type="range" id="sound-volume" name="volume" min="0" max="100" value="${current.volume}">
                    <output for="sound-volume" aria-hidden="true" data-audio-volume></output></span>`,
                    "audio-volume"
                )}
                ${A.btn("settings.testAudio", "audio-test", "", "play")}
            </div>
        </div>`;
        const accessibility = `<div class="form-grid">
            ${look("contrast")}
            ${look("textSize")}
            ${selection("motion", "settings.motion", options(["system", "reduce"], "motion.", current.motion))}
        </div><div class="form-grid two settings-checks">
            ${checks(["symbols", "underline", "strongFocus"], "settings.")}
        </div>`;
        const tables = Math.min(A.hardware.tables, current.tables);
        const tableChoices =
            A.keyOption(0, "settings.autoTables", tables) +
            Array.from({ length: A.hardware.tables }, (_, i) => A.option(i + 1, A.num(i + 1), tables)).join("");
        const engine = `<div class="stack"><details class="info"><summary>${tr("guide.engine")}</summary>${A.note("guide.engineText")}</details>${A.engineFields(A.effectiveEngine(current.engine || A.defaults.engine))}
            <div class="form-grid two">
                ${selection("tables", "settings.tables", tableChoices)}
                ${A.numberField("searchThreads", "settings.searchThreads", current.searchThreads, 1, A.maxSearchThreads)}
            </div>
            <p class="note" data-workload></p>
            <p class="note" data-backend-hint></p>
            <div data-diagnostics></div>
            <div class="actions">${A.btn("settings.testEngine", "engine-test", "", "play")}
                ${A.btn("settings.restartEngine", "engine-restart", "", "cog")}</div>
            <p class="note" data-engine-result hidden></p>
            </div>`;
        const data = `<div class="stack">
            <p data-storage-state></p>
            <div class="actions">${A.btn("archive.retry", "retry-save")}</div>
            <details class="info"><summary>${tr("archive.protect")}</summary>
                <div class="details-body stack">${A.note("archive.explain")}
                <div>${A.btn("archive.persist", "persist")}</div><span role="status" data-permission></span></div>
            </details>
            <div data-usage class="loading-rows"></div></div>`;
        const backup = `<div class="stack">
            ${A.note("guide.backup")}
            <div class="actions">
                ${A.btn("settings.backup", "backup", "", "download")}
                ${A.store.upgradeCopy ? A.btn("evo.backup", "upgrade-backup", "", "download") : ""}
                ${window.CompressionStream && window.DecompressionStream ? A.btn("archive.compressed", "compressed", "", "download") : ""}
                <label class="btn button-file">${A.icon("archive")}${tr("settings.restore")}
                    <input type="file" accept=".json,.sza,application/json" data-import-backup data-aria="settings.restore"></label>
                ${A.btn("settings.check", "integrity")}${A.btn("settings.recount", "recount")}
            </div>
            <p role="status" data-backup-progress></p>
            ${A.note("settings.storageHint")}
        </div>`;
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cog")}${tr("nav.settings")}</h1></header>
            <nav class="title-tabs settings-tabs">${tabs.map((k) => `<a href="#settings/${k}" data-section="${k}">${tr("settings." + k)}</a>`).join("")}</nav>
            <select class="settings-jump" data-aria="nav.settings">${options(tabs, "settings.", id || "general")}</select>
            <form class="stack" id="settings-form">
                <div class="stack" data-group="general">
                    ${A.panel("prefs.profile", general, { icon: "people" })}
                    ${A.panel("prefs.play", game, { icon: "play" })}
                    ${learning}
                    ${A.panel("settings.audio", audio, { icon: "speaker" })}
                </div>
                <div class="stack" data-group="appearance">
                    ${A.panel("prefs.portal", appearance, { icon: "palette" })}
                    ${A.panel("prefs.board", board, { icon: "house" })}
                    ${A.panel("settings.accessibility", accessibility, { icon: "access" })}
                    <div class="actions">${A.btn("prefs.restore", "restore-look")}</div>
                </div>
                <div data-group="engine">${A.panel("prefs.engine", engine, { icon: "tools" })}</div>
                <div class="inline-error" data-error role="alert" hidden></div>
                <div class="actions">
                    <button type="submit" class="btn primary">${A.icon("status")}${tr("settings.save")}</button>
                    <span data-unsaved role="status" hidden>${tr("prefs.dirty")}</span>
                    ${A.btn("prefs.undo", "undo-settings")}
                </div>
            </form>
            <div class="stack" data-management>
                ${A.communityPanel()}
                ${A.panel("prefs.storage", data, { icon: "archive" })}
                ${A.panel("prefs.copies", backup, { icon: "download" })}
                ${A.panel(
                    "prefs.remove",
                    `<div class="actions">${A.btn("settings.emergencyStop", "stop-automation", "danger")}
                ${A.btn("archive.trim", "trim")}
                ${A.btn("settings.clearHistory", "clear-history")}${A.btn("settings.clearAll", "clear-all", "danger")}</div>`,
                    { className: "danger-panel" }
                )}
            </div>`;
        const el = (selector) => A.query(root, selector);
        const generator = A.bindCommunity(root);
        const form = el("#settings-form"),
            fields = form.elements;
        let diagnosis = null,
            busy = false,
            changingData = false;
        const showVolume = () => {
            el("[data-audio-volume]").textContent = A.percent(Number(fields.volume.value) / 100);
        };
        fields.volume.addEventListener("input", showVolume);
        showVolume();
        A.bindEngineFields(form);
        function workload() {
            const threadLimit = A.searchThreadLimit();
            fields.searchThreads.disabled = threadLimit < 2;
            fields.searchThreads.max = String(threadLimit < 2 ? A.maxSearchThreads : threadLimit);
            if (threadLimit > 1 && Number(fields.searchThreads.value) > threadLimit)
                fields.searchThreads.value = threadLimit;
            const limits = { tables: Number(fields.tables.value), searchThreads: Number(fields.searchThreads.value) };
            el("[data-workload]").textContent = A.t("settings.workload", {
                tables: A.num(A.tableLimit(limits)),
                auto: A.num(A.autoTableLimit(limits)),
                threads: A.num(A.preferredThreads(limits)),
                hash: A.num(A.sharedHashLimit(limits)),
            });
            el("[data-backend-hint]").textContent = A.t(
                A.engineInfo?.threaded
                    ? "engine.threadedHint"
                    : A.engineInfo?.fallback
                      ? "engine.threadFallback"
                      : "engine.portableHint"
            );
        }
        function tempos(selected = fields.tempo.value || current.tempo) {
            const controls = A.arenas[fields.arena.value].controls;
            fields.tempo.innerHTML =
                controls.map((row) => A.option(row.id, A.controlLabel(row), selected)).join("") ||
                A.keyOption("custom", "arena.custom", "custom");
            fields.tempo.disabled = !controls.length;
        }
        let usageTimer, selected;
        const jump = el(".settings-jump");
        jump.onchange = () => {
            location.hash = "#settings/" + jump.value;
        };
        function section(key) {
            const aliases = { audio: "general", accessibility: "appearance", tools: "data" };
            selected = tabs.includes(key) ? key : A.own(aliases, key) ? aliases[key] : "general";
            jump.value = selected;
            for (const link of root.querySelectorAll("[data-section]")) {
                if (link.dataset.section === selected) link.setAttribute("aria-current", "page");
                else link.removeAttribute("aria-current");
            }
            form.hidden = selected === "data";
            for (const group of form.querySelectorAll("[data-group]")) group.hidden = group.dataset.group !== selected;
            el("[data-management]").hidden = !form.hidden;
            usage();
        }
        form.addEventListener(
            "invalid",
            (e) => {
                const group = e.target.closest("[data-group]");
                if (group) section(group.dataset.group);
            },
            true
        );
        const sample = new A.Board(el("[data-sample]"));
        const position = new Chess();
        for (const move of ["e4", "e5", "Nf3", "Nc6", "Bc4", "d6"]) position.move(move);
        let last = position.move("Bxf7+");
        const appearanceFields = el('[data-group="appearance"]').querySelectorAll("[name]");
        function appearanceValues() {
            return Object.fromEntries(
                [...appearanceFields].map((field) => [
                    field.name,
                    field.type === "checkbox"
                        ? field.checked
                        : field.type === "number"
                          ? Number(field.value)
                          : field.value,
                ])
            );
        }
        function preview() {
            const box = el(".theme-preview");
            box.dataset.season = A.seasonAt(new Date(), fields.season.value);
            box.dataset.ornaments = String(fields.ornaments.checked);
            const draft = appearanceValues();
            const high =
                draft.contrast === "high" ||
                (draft.contrast === "system" && matchMedia("(prefers-contrast: more)").matches);
            box.dataset.dark =
                draft.scheme === "dark" ||
                (draft.scheme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
            box.dataset.high = high;
            sample.root.dataset.previewContrast = high;
            el("[data-sample-note]").hidden = !high;
            for (const name of ["lightField", "darkField"])
                fields[name].closest("label").hidden = draft.boardTheme !== "custom";
            fields.outside.disabled = !draft.coordinates;
            sample.draw(position.fen(), last, false, draft);
            fields.snowfall.disabled =
                box.dataset.season === "classic" || !fields.ornaments.checked || fields.motion.value === "reduce";
        }
        const values = () => JSON.stringify([...new FormData(form)]);
        let saved;
        function dirty() {
            preview();
            const clean = values() === saved;
            el("[data-unsaved]").hidden = clean;
            el('[data-action="undo-settings"]').hidden = clean;
        }
        form.addEventListener("input", dirty);
        form.addEventListener("change", dirty);
        function usage() {
            clearTimeout(usageTimer);
            if (selected !== "data") return;
            usageTimer = setTimeout(async () => {
                const store = A.store,
                    archive = store.archive;
                const estimate = await navigator.storage?.estimate?.().catch(() => null);
                const persistent = await navigator.storage?.persisted?.().catch(() => null);
                if (!root.isConnected) return;
                const { players, matches, queues, tournaments, ...other } = A.store.data;
                const bytes = (x) => new Blob([JSON.stringify(x)]).size;
                const size = (n) => (n >= 1048576 ? A.num(n / 1048576, 2) + " MiB" : A.num(n / 1024, 2) + " KiB");
                let games = archive?.blocks.reduce((n, b) => n + b.raw, 0) || 0,
                    reviews = 0,
                    count = 0;
                for (const game of matches) {
                    const review = game.review;
                    if (game.archive) {
                        const n = game.archive.reviewBytes;
                        if (n) {
                            reviews += n;
                            games -= n;
                            count++;
                        }
                        continue;
                    }
                    games += bytes({ ...game, review: undefined });
                    if (review) {
                        reviews += bytes(review);
                        count++;
                    }
                }
                const rows = [
                    ["games", matches.length, games],
                    ["reviews", count, reviews],
                    ["players", players.length, players.length ? bytes(players) : 0],
                    [
                        "events",
                        queues.length + tournaments.length,
                        queues.length + tournaments.length ? bytes([queues, tournaments]) : 0,
                    ],
                    ["other", null, bytes(other)],
                ];
                const total = rows.reduce((sum, row) => sum + row[2], 0);
                const area = el("[data-usage]");
                const saved = store.saved ? new Blob([store.saved]).size : 0;
                const disk = archive
                    ? archive.blocks.reduce((n, b) => n + b.size, 0) + (archive.manifestSize || 0)
                    : saved;
                const used = archive ? estimate?.usage : saved;
                const quota = archive ? estimate?.quota : 5 * 1024 * 1024;
                const warning = quota && used >= quota * 0.8;
                const backup = store.data.lastBackup;
                area.className = "usage";
                area.innerHTML =
                    "<strong>" +
                    A.txt("usage.title") +
                    " · " +
                    size(total) +
                    "</strong>" +
                    rows
                        .map(
                            ([key, n, amount]) =>
                                "<div><span>" +
                                A.txt("usage." + key) +
                                (n == null ? "" : " (" + A.num(n) + ")") +
                                '</span><meter min="0" max="' +
                                total +
                                '" value="' +
                                amount +
                                '" aria-label="' +
                                A.txt("usage." + key) +
                                '"></meter><b>' +
                                size(amount) +
                                "</b></div>"
                        )
                        .join("") +
                    "<p>" +
                    (archive ? "OPFS" : "localStorage") +
                    " · " +
                    A.txt("usage.saved") +
                    " " +
                    size(disk) +
                    "</p>" +
                    (quota
                        ? "<div><span>" +
                          A.txt("archive.space") +
                          '</span><meter min="0" max="' +
                          quota +
                          '" value="' +
                          used +
                          '"></meter><b>' +
                          size(Math.max(0, quota - used)) +
                          "</b></div>"
                        : "") +
                    (warning ? '<p class="note warn">' + A.txt("archive.low") + "</p>" : "") +
                    "<p>" +
                    A.txt("archive.average") +
                    " " +
                    (matches.length ? size((games + reviews) / matches.length) : "—") +
                    " · " +
                    A.txt("archive.last") +
                    " " +
                    (backup ? A.escape(A.date(backup, true)) : "—") +
                    "</p>" +
                    "<p>" +
                    A.txt(persistent == null ? "archive.unknown" : persistent ? "archive.kept" : "archive.normal") +
                    "</p>";
                el('[data-action="persist"]').hidden = !!persistent || !navigator.storage?.persist;
            }, 100);
        }
        function display() {
            el('[data-action="retry-save"]').hidden = !A.store.dirty;
            el("[data-storage-state]").textContent = A.t(A.store.issue || "storage.ready");
            for (const action of ["engine-test", "engine-restart"]) {
                el('[data-action="' + action + '"]').disabled = Boolean(
                    A.liveMatches().length || busy || A.reviewActive() || changingData
                );
            }
            for (const action of ["trim", "clear-history", "clear-all", "stop-automation"]) {
                el('[data-action="' + action + '"]').disabled = changingData;
            }
            el('[data-action="stop-automation"]').hidden =
                !A.store.data.queues.length && !A.store.data.tournaments.some((event) => event.phase !== "finished");
            const engineInfo = A.engineInfo;
            const diagnostic = engineInfo
                ? '<div class="stack">' +
                  A.detailList([
                      ["engine.version", engineInfo.binaryName],
                      ["engine.cores", A.num(engineInfo.cores)],
                      ["engine.hashCap", A.num(engineInfo.hashCap)],
                      ["engine.threadLimit", A.num(A.searchThreadLimit())],
                  ]) +
                  `<details class="info"><summary>${tr("engine.options")}</summary>
                ${A.table(
                    ["engine.option", "engine.type", "engine.range", "engine.default"],
                    Object.values(engineInfo.options).map((row) => [
                        A.escape(row.name),
                        A.escape(row.type),
                        row.min === null ? A.t("common.na") : A.num(row.min) + " – " + A.num(row.max),
                        A.escape(row.default || A.t("common.na")),
                    ])
                )}</details></div>`
                : A.note("engine." + A.engineStatus);
            const area = el("[data-diagnostics]");
            const open = A.query(area, "details")?.open;
            area.innerHTML = diagnostic;
            if (open && A.query(area, "details")) A.query(area, "details").open = true;
            const result = el("[data-engine-result]");
            result.hidden = !diagnosis;
            if (diagnosis) result.textContent = A.t(diagnosis.key, diagnosis.vars);
            workload();
        }
        fields.arena.addEventListener("change", () => tempos(""));
        fields.tables.addEventListener("change", workload);
        fields.searchThreads.addEventListener("input", workload);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            A.formError(form, null);
            try {
                const patch = { ...appearanceValues(), profileName: fields.profileName.value.trim() };
                for (const name of ["memory", "evolutionMode", "detail", "lang", "arena", "tempo"])
                    patch[name] = fields[name].value;
                for (const name of ["switchDelay", "speed", "volume", "tables"])
                    patch[name] = Number(fields[name].value);
                if (!fields.searchThreads.disabled)
                    patch.searchThreads = Math.min(A.searchThreadLimit(), Number(fields.searchThreads.value));
                for (const name of [
                    "freeze",
                    "bookMemory",
                    "errorMemory",
                    "adapt",
                    "autoStudy",
                    "fastMoves",
                    "autosave",
                    "soundMove",
                    "soundCapture",
                    "soundCheck",
                    "soundEnd",
                ])
                    patch[name] = fields[name].checked;
                patch.engine = A.engineFromForm(form, current.engine || A.defaults.engine);
                await A.store.settings(patch);
                A.i18n.setLanguage(patch.lang);
                if (!A.store.dirty) {
                    saved = values();
                    dirty();
                    A.notice("notice.settingsSaved");
                }
            } catch (error) {
                A.formError(form, A.errorText(error));
            }
        });
        async function runDiagnostic() {
            let engine;
            try {
                await A.probeIfNeeded();
                const threads = A.preferredThreads({ searchThreads: Number(fields.searchThreads.value) });
                engine = new A.Stockfish(threads > 1);
                await engine.init(A.effectiveEngine({ ...A.defaults.engine, multiPV: 1 }), threads);
                const result = await engine.analyze({
                    position: "position startpos",
                    go: "go depth 5",
                    expected: 1,
                    generation: 1,
                    timeout: 10000,
                });
                if (!A.findMove(new Chess(), result.bestmove) || !result.info) A.fail("error.engineResponse");
                diagnosis = {
                    key: "settings.testPassed",
                    vars: { best: result.bestmove, nodes: A.num(result.info.nodes), threads: A.num(threads) },
                };
            } finally {
                engine?.close();
            }
        }
        function backupProgress(n, total) {
            el("[data-backup-progress]").textContent = total
                ? A.t("archive.progress") + " " + A.num(n) + " / " + A.num(total)
                : "";
        }
        A.onAction(root, async (action) => {
            try {
                if (action === "sample-move") {
                    if (last) {
                        position.undo();
                        last = null;
                    } else last = position.move("Bxf7+");
                    preview();
                }
                if (action === "restore-look") {
                    for (const field of appearanceFields) {
                        field[field.type === "checkbox" ? "checked" : "value"] = A.defaults.settings[field.name];
                    }
                    dirty();
                }
                if (action === "undo-settings") {
                    location.hash = "#settings/" + selected;
                    A.refreshRoute();
                } else if (action === "audio-test") A.liveAudio("move", { volume: Number(fields.volume.value) });
                else if (action === "persist") {
                    const allowed = await navigator.storage.persist().catch(() => false);
                    el("[data-permission]").textContent = A.t(allowed ? "archive.kept" : "archive.denied");
                    usage();
                } else if (action === "retry-save") await A.store.retry();
                else if (action === "trim") {
                    if (!changingData && (await A.confirm("archive.confirm"))) {
                        changingData = true;
                        display();
                        try {
                            await A.store.clearAnalysis();
                        } finally {
                            changingData = false;
                            display();
                        }
                    }
                } else if (action === "upgrade-backup" && A.store.upgradeCopy)
                    A.download("SzachArena-before-3.sza", A.store.upgradeCopy, "application/octet-stream");
                else if (action === "backup" || action === "compressed") {
                    if (changingData) return;
                    changingData = true;
                    try {
                        const name =
                            (A.simulation ? "simulation-" : "szacharena-") + new Date().toISOString().slice(0, 10);
                        backupProgress(0, A.store.data.matches.length);
                        const data = await A.store.backup();
                        if (action === "compressed")
                            A.download(
                                name + ".sza",
                                await A.compressBackup(data, backupProgress),
                                "application/octet-stream"
                            );
                        else {
                            if (
                                data.matches.length > 50000 ||
                                data.matches.reduce((n, m) => n + m.moves.length, 0) > 2000000
                            )
                                A.fail("archive.useCompressed");
                            const file = new Blob([JSON.stringify(data)]);
                            if (file.size > A.maxImportBytes) A.fail("archive.useCompressed");
                            A.download(name + ".json", file, "application/json");
                        }
                        await A.store.transact("backup", (db) => {
                            db.lastBackup = new Date().toISOString();
                        });
                    } finally {
                        changingData = false;
                        backupProgress(0, 0);
                        display();
                    }
                } else if (["stop-automation", "clear-history", "clear-all"].includes(action)) {
                    if (changingData) return;
                    changingData = true;
                    display();
                    try {
                        if (action === "stop-automation") {
                            await A.store.emergencyStop();
                            A.notice("settings.automationStopped");
                        } else {
                            const only = action === "clear-history";
                            if (!(await A.confirm(only ? "settings.confirmHistory" : "settings.confirmAll"))) return;
                            await A.store.reset(only);
                            A.notice(only ? "notice.historyCleared" : "notice.dataCleared");
                            if (root.isConnected) A.refreshRoute();
                        }
                    } finally {
                        changingData = false;
                        if (root.isConnected) display();
                    }
                } else if (action === "engine-test" || action === "engine-restart") {
                    if (A.liveMatches().length || busy) return;
                    busy = true;
                    display();
                    try {
                        if (action === "engine-test") await runDiagnostic();
                        else {
                            await A.probeEngine();
                            if (A.engineStatus !== "ready") A.fail(A.engineError || "error.engineUnavailable");
                            diagnosis = { key: "notice.engineRestarted" };
                        }
                    } catch (error) {
                        diagnosis = { key: A.errorText(error) };
                    } finally {
                        busy = false;
                        display();
                    }
                } else if (action === "integrity" || action === "recount") {
                    const db = A.store.data;
                    db.players.forEach((player) => A.checkedPlayer(player));
                    if (action === "integrity")
                        for (const [i, match] of db.matches.entries()) {
                            if (match.archive) await A.store.detail(match);
                            else A.checkedMatch(match);
                            if (i % 8 === 7) await new Promise((resolve) => setTimeout(resolve, 0));
                        }
                    db.tournaments.forEach(A.checkedTournament);
                    A.checkedQueues(db.queues);
                    A.store.ratings = A.getRatingIndex(A.store.data.matches);
                    A.notice(action === "integrity" ? "notice.integrity" : "notice.recounted");
                }
            } catch (error) {
                A.notice(A.errorText(error), "warn");
            }
        });
        A.bindImport(el("[data-import-backup]"), "backup", A.refreshRoute, backupProgress);
        tempos();
        section(id);
        display();
        preview();
        saved = values();
        return {
            quickChange(name, value) {
                const clean = values() === saved;
                fields[name].value = value;
                if (clean) saved = values();
                dirty();
            },
            section,
            engine: display,
            active: display,
            store() {
                display();
                usage();
            },
            destroy() {
                generator?.destroy();
                clearTimeout(usageTimer);
            },
            language() {
                preview();
                generator?.update();
                usage();
                fields.lang.innerHTML = A.i18n
                    .languages()
                    .map((id) => A.option(id, A.i18n.languageName(id), A.i18n.language))
                    .join("");
                fields.speed.innerHTML = A.speedOptions(fields.speed.value);
                fields.tables.options[0].textContent = A.t("settings.autoTables");
                showVolume();
                tempos();
                display();
            },
        };
    };
})(Arena);
