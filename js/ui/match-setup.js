(function (A) {
    "use strict";
    const errorBox = '<div class="inline-error" data-error role="alert" hidden></div>';
    const getSelected = (form, name) => form.elements[name]?.value;
    const searchModes = ["clock", "depth", "movetime", "nodes"];
    const getEngineRange = (name, fallback) => A.engineRange(name, fallback);
    const levels = [1, 4, 8, 12, 16, 19, 20];
    A.distributionFields = () => `<div data-distribution class="stack">
        ${A.field(
            "bulk.strength",
            '<select name="strengthType">' +
                ["fixed", "skill", "elo", "bell", "weighted"]
                    .map((k) => A.keyOption(k, "dist." + k, "fixed"))
                    .join("") +
                "</select>"
        )}
        <div class="form-grid two" data-range hidden>
            ${A.numberField("lowestSkill", "dist.low", 1, 0, 20)}
            ${A.numberField("highestSkill", "dist.high", 20, 0, 20)}
        </div>
        <div data-weights hidden>${A.note("dist.weights")}<div class="form-grid three">
            ${levels.map((n, i) => A.numberField("weight" + i, "level." + n, [5, 15, 30, 25, 15, 8, 2][i], 0, 100)).join("")}
        </div></div></div>`;
    A.distribution = (form, engine) => {
        const f = form.elements,
            mode = f.strengthType.value;
        const low = f.lowestSkill.valueAsNumber,
            high = f.highestSkill.valueAsNumber;
        const weights = levels.map((_, i) => f["weight" + i].valueAsNumber);
        const [min, max] = mode === "elo" ? A.engineRange("UCI_Elo", [1320, 3190]) : [0, 20];
        if (mode === "weighted" && (weights.some((n) => !A.integer(n, 0, 100)) || !weights.some(Boolean)))
            A.fail("dist.invalid");
        if (!["weighted", "fixed"].includes(mode) && (!A.integer(low, min, max) || !A.integer(high, low, max)))
            A.fail("dist.invalid");
        return { engine, mode, weights, low, high };
    };
    A.engineFields = (engine, prefix = "", options = {}) => {
        const input = (key, label, min, max) =>
            A.numberField(prefix + key, label, A.clamp(engine[key], min, max), min, max);
        const available = A.engineInfo?.options;
        const strength = ["full", "elo", "skill", "rookie"].filter(
            (x) =>
                x === "full" ||
                !available ||
                (x === "elo" ? Boolean(available.UCI_Elo) : Boolean(available["Skill Level"]))
        );
        return `<div class="form-grid engine-fields" data-engine-prefix="${prefix}">
            ${options.small ? "" : A.field("dist.preset", '<select data-level><option value="">—</option>' + levels.map((n) => A.keyOption(n, "level." + n, "")).join("") + "</select>")}
            ${A.field(
                "engine.strength",
                `<select name="${prefix}strengthMode">
                ${strength.map((key) => A.keyOption(key, "strength." + key, engine.strengthMode)).join("")}</select>`
            )}
            <div data-strength="elo">${input("targetElo", "engine.elo", ...getEngineRange("UCI_Elo", [1320, 3190]))}
                <small class="subtle">${A.label("engine.eloHint")}</small></div>
            <div data-strength="skill">${input("skillLevel", "engine.skill", ...getEngineRange("Skill Level", [0, 20]))}</div>
            ${A.field(
                "engine.search",
                `<select name="${prefix}searchMode">
                ${searchModes.map((key) => A.keyOption(key, "search." + key, engine.searchMode)).join("")}</select>`
            )}
            <div data-search="depth">${input("depth", "engine.depth", ...A.searchRanges.depth)}</div>
            <div data-search="movetime">${input("moveTimeMs", "engine.moveTime", ...A.searchRanges.movetime)}</div>
            <div data-search="nodes">${input("nodeLimit", "engine.nodes", ...A.searchRanges.nodes)}</div>
            <details class="info"><summary>${A.label("ui.advanced")}</summary><div class="details-body form-grid two">
            ${input("hashMB", "engine.hash", ...getEngineRange("Hash", [1, 128]))}
            <p class="note warn" data-single-line hidden>${A.label("club.oneLine")}</p>
            ${input("multiPV", "engine.multiPV", ...getEngineRange("MultiPV", [1, 12]))}
            ${options.small ? "" : A.note("tips.ponder")}</div></details>
        </div>`;
    };
    A.bindEngineFields = (form) => {
        function update(event) {
            const f = form.elements,
                mode = f.strengthType?.value || "fixed",
                fixed = mode === "fixed";
            if (f.strengthType) {
                const range = !fixed && mode !== "weighted";
                form.querySelector("[data-range]").hidden = !range;
                form.querySelector("[data-distribution] [data-weights]").hidden = mode !== "weighted";
                for (const [i, field] of [f.lowestSkill, f.highestSkill].entries()) {
                    field.disabled = !range;
                    const elo = mode === "elo";
                    field.min = elo ? 1320 : 0;
                    field.max = elo ? 3190 : 20;
                    if (range && field.dataset.unit !== String(elo)) {
                        field.value = i ? (elo ? 2200 : 20) : elo ? 1320 : 1;
                        field.dataset.unit = String(elo);
                    }
                }
                levels.forEach((_, i) => (f["weight" + i].disabled = mode !== "weighted"));
            }
            for (const group of A.list(form, ".engine-fields")) {
                const { enginePrefix: prefix } = group.dataset;
                const level = group.querySelector("[data-level]"),
                    strength = f[prefix + "strengthMode"];
                if (level) {
                    if (event?.target === level && level.value) {
                        strength.value = "skill";
                        f[prefix + "skillLevel"].value = level.value;
                    } else if (event?.target === strength || event?.target === f[prefix + "skillLevel"])
                        level.value = "";
                    level.closest("label").hidden = !fixed;
                }
                strength.closest("label").hidden = !fixed;
                const updateMode = (attribute, selected) => {
                    for (const box of A.list(group, "[data-" + attribute + "]")) {
                        box.hidden = box.dataset[attribute] !== selected;
                        for (const input of box.querySelectorAll("input")) input.disabled = box.hidden;
                    }
                };
                A.query(group, "[data-single-line]").hidden = Number(form.elements[prefix + "multiPV"].value) !== 1;
                updateMode("strength", fixed ? strength.value : "");
                updateMode("search", getSelected(form, prefix + "searchMode"));
            }
        }
        form.addEventListener("input", update);
        form.addEventListener("change", update);
        update();
    };
    A.engineFromForm = (form, fallback, prefix = "") => {
        const value = (name) => getSelected(form, prefix + name);
        const input = (name) => (value(name) === undefined ? fallback[name] : Number(value(name)));
        return A.effectiveEngine({
            ...fallback,
            strengthMode: value("strengthMode") ?? fallback.strengthMode,
            searchMode: value("searchMode") ?? fallback.searchMode,
            targetElo: input("targetElo"),
            skillLevel: input("skillLevel"),
            depth: input("depth"),
            moveTimeMs: input("moveTimeMs"),
            nodeLimit: input("nodeLimit"),
            hashMB: input("hashMB"),
            multiPV: input("multiPV"),
        });
    };
    const modeMarkup = (mode, full) =>
        full
            ? A.field(
                  "setup.source",
                  `<select name="source">${A.keyOption("saved", "setup.saved", mode)}${A.keyOption("quick", "setup.presets", mode)}</select>`
              )
            : '<input type="hidden" name="source" value="quick">';
    const limitMarkup = (prefix = "") =>
        A.field(
            "setup.limitType",
            `<select name="${prefix}limitType">
            ${["depth", "movetime", "nodes"].map((key) => A.keyOption(key, "search." + key, "depth")).join("")}</select>`
        ) + A.numberField(prefix + "limitValue", "setup.limitValue", 8, 1, 80);
    function options(players, selected) {
        return (
            A.keyOption("", "setup.choosePlayer", selected) +
            players.map((player) => A.option(player.id, player.name, selected)).join("")
        );
    }
    function sideMarkup(color, selected, preset, players, quick) {
        const liveProfile = `<div class="comparison" data-preview="${color}"></div>`;
        const traits = { ...A.presets[preset], ...A.identity(A.presets[preset]) };
        return `<div class="side-box ${color}" role="group" data-aria="common.${color}" aria-label="${A.txt("common." + color)}">
            <span class="side-label">${A.avatar(color === "white" ? "wK" : "bK", 22)}${A.label("common." + color)}</span>
            <div class="style-fields" data-source="quick">${A.field("common.style", `<select name="${color}Style">${A.styleOptions(preset, false, true)}</select>`)}
 ${A.focusFields(color, A.presets[preset])}
 <details class="info compact-details"><summary>${A.label("evo.temper")}</summary><div class="details-body style-fields">
 ${A.temperament.map((key) => A.numberField(color + key, "trait." + key, traits[key], 0, 100)).join("")}
 </div></details></div>
            ${
                quick
                    ? ""
                    : `<div data-source="saved">${A.field(
                          "common.player",
                          `<select name="${color}Player">${options(players, selected)}</select>`
                      )}</div>`
            }
            ${liveProfile}
        </div>`;
    }
    const engineForm = (prefix, defaults) =>
        `<div data-override="${prefix}">${A.engineFields(defaults, prefix, { small: true })}</div>`;
    A.setupMarkup = ({ quick = false, arenaId, whiteId, tempoId } = {}) => {
        const settings = A.store.data.settings;
        const activeArena = arenaId || settings.arena;
        const players = A.players().filter((player) => !player.archived);
        const mode = quick || (!whiteId && players.length < 2) ? "quick" : "saved";
        const idlePlayers = players.filter((player) => !A.playerBusy(player.id));
        const white = whiteId || idlePlayers[0]?.id || players[0]?.id || "";
        const black =
            idlePlayers.find((player) => player.id !== white)?.id ||
            players.find((player) => player.id !== white)?.id ||
            "";
        const defaults = A.effectiveEngine(settings.engine || A.defaults.engine);
        return `<form class="setup stack" data-tempo="${A.escape(tempoId || settings.tempo)}">
            ${modeMarkup(mode, !quick)}
            <div class="setup-versus">${sideMarkup("white", white, "balanced", players, quick)}<span class="versus">VS</span>
                ${sideMarkup("black", black, "aggressive", players, quick)}</div>
            <div class="form-grid ${quick ? "two" : "three"} arena-choice">
                ${A.field("common.arena", `<select name="arena">${A.arenaOptions(activeArena)}</select>`)}
                <div data-tempo-field>${A.field("common.tempo", '<select name="tempo"></select>')}</div>
                ${
                    quick
                        ? ""
                        : A.field(
                              "common.mode",
                              `<select name="mode">${A.keyOption("friendly", "mode.friendly", "friendly")}
                    ${A.keyOption("rated", "mode.rated", "friendly")}</select>`
                          )
                }
            </div>
            <div class="stack" data-custom hidden>
                <div class="form-grid">
                    ${A.field(
                        "setup.clockType",
                        `<select name="clockType">${A.keyOption("timed", "setup.timed", "timed")}
                        ${A.keyOption("untimed", "setup.untimed", "timed")}</select>`
                    )}
                    <div class="form-grid three" data-clock-fields>
                        ${A.numberField("whiteSeconds", "setup.whiteSeconds", 180, 1, 21600)}
                        ${A.numberField("blackSeconds", "setup.blackSeconds", 180, 1, 21600)}
                        ${A.numberField("increment", "setup.increment", 2, 0, 600)}
                    </div>
                </div>
                ${A.toggle("extraLimit", "setup.limitExtra", false)}
                <div class="form-grid two" data-limit-fields>${limitMarkup()}</div>
            </div>
            <details class="info compact-details" data-options>
                <summary>${A.label(quick ? "setup.quickOptions" : "setup.options")}</summary>
                <div class="details-body">
                    <div class="form-grid two">
                        ${A.field("setup.seed", '<input name="seed" maxlength="96" data-placeholder="setup.seedPlaceholder">')}
                        ${A.field("battle.speed", `<select name="speed">${A.speedOptions(settings.speed)}</select>`)}
                    </div>
                    ${
                        quick
                            ? ""
                            : `<div class="stack" data-friendly-fields>
                        ${A.field("setup.fen", `<input name="fen" class="mono" maxlength="120" data-placeholder="setup.startFen">`)}
                        ${A.field("setup.opening", '<input name="opening" class="mono" maxlength="640" placeholder="e4 e5 Nf3">')}
                        ${A.toggle("overrides", "setup.engineOverrides", false)}
                    </div>`
                    }
                    <div class="columns" data-engines>
                        <fieldset class="fieldset"><legend>${A.label("common.white")}</legend>${engineForm("w", defaults)}</fieldset>
                        <fieldset class="fieldset"><legend>${A.label("common.black")}</legend>${engineForm("b", defaults)}</fieldset>
                    </div>
                </div>
            </details>
            ${errorBox}<div class="note warn" data-opponent-hint role="status" hidden></div>
            <p class="subtle" data-ranked-hint></p>
            <p class="note warn" data-slots-hint hidden>${A.label("error.matchSlots")} <a href="#live">${A.label("nav.watch")}</a></p>
            <div class="quick-actions">
                <button class="btn primary" type="submit">${A.icon("play")}${A.label("battle.start")}</button>
                ${A.btn("setup.swap", "swap", "small", "swap")}
            </div>
        </form>`;
    };
    A.bindSetup = (root) => {
        const form = A.query(root, "form.setup");
        if (!form) return { update() {} };
        const statusButton = A.query(form, '[type="submit"]');
        const elements = form.elements;
        const select = (name) => elements[name]?.value;
        const custom = A.query(form, "[data-custom]");
        let preferRated = true,
            submitting = false;
        function syncStyle(color, reset = false) {
            const p = A.selectedStyle(select(color + "Style"));
            if (!p) return;
            A.syncFocus(elements, color, p, reset);
            const traits = { ...p, ...A.identity(p) };
            for (const key of A.temperament) {
                const field = elements[color + key];
                if (reset) field.value = traits[key];
                field.disabled = traits.base === "perfect";
            }
        }
        function profile(color) {
            if (select("source") === "saved") return A.playerById(select(color + "Player"));
            const style = select(color + "Style"),
                prefix = color === "white" ? "w" : "b";
            const engine = A.engineFromForm(form, A.store.data.settings.engine || A.defaults.engine, prefix);
            const saved = A.store.data.presets.find((row) => "user:" + row.id === style);
            if (!saved && !A.presets[style]) return null;
            const player = A.makePlayer(saved?.name || A.styleName(style), saved ? "custom" : style, engine);
            const original = saved?.personality || player.personality;
            const personality = A.withFocus(original, A.focusValues(elements, color));
            const identity = A.identity(personality);
            if (identity.base !== "perfect") {
                const traits = { ...personality, ...identity };
                const changes = {};
                for (const key of A.temperament) {
                    const value = Number(select(color + key));
                    if (value !== traits[key]) changes[key] = value;
                }
                if (changes.fight !== undefined) changes.drawPreference = 100 - changes.fight;
                if (Object.keys(changes).length) Object.assign(personality, identity, changes);
            }
            player.personality = personality;
            player.avatar = prefix === "w" ? "wN" : "bN";
            return player;
        }
        const enable = (node, shown) => {
            if (!node) return;
            node.hidden = !shown;
            for (const input of A.list(node, "input,select")) input.disabled = !shown;
        };
        function refreshTempo(keep) {
            const id = select("arena"),
                preferred = keep || elements.tempo.value || form.dataset.tempo;
            elements.tempo.innerHTML = A.arenas[id].controls
                .map((control) => A.option(control.id, A.controlLabel(control), preferred))
                .join("");
            if (A.arenas[id].controls.some((control) => control.id === preferred)) elements.tempo.value = preferred;
        }
        function update(updatePlayers = false) {
            const saved = select("source") === "saved",
                arena = select("arena");
            const players = A.players().filter((player) => !player.archived);
            if (updatePlayers && elements.whitePlayer) {
                for (const name of ["whitePlayer", "blackPlayer"])
                    elements[name].innerHTML = options(players, elements[name].value);
            }
            for (const name of ["whitePlayer", "blackPlayer"]) {
                const picker = elements[name];
                if (!picker) continue;
                const other = select(name === "whitePlayer" ? "blackPlayer" : "whitePlayer");
                for (const option of picker.options)
                    option.disabled = Boolean(option.value && saved && option.value === other);
            }
            for (const node of A.list(form, "[data-source]")) enable(node, node.dataset.source === select("source"));
            if (!saved) {
                syncStyle("white");
                syncStyle("black");
            }
            const w = profile("white"),
                b = profile("black");
            const selfPlay = Boolean(saved && w && b && w.id === b.id);
            const opponentHint = A.query(form, "[data-opponent-hint]");
            const hint = saved && players.length < 2 ? "setup.needOpponent" : selfPlay ? "error.selfPlay" : null;
            opponentHint.hidden = hint === null;
            opponentHint.textContent = hint ? A.t(hint) : "";
            const error = A.query(form, "[data-error]");
            if (!selfPlay && error.dataset.t === "error.selfPlay") A.formError(form, null);
            const canRank = saved && arena !== "custom" && w && b && !selfPlay;
            if (elements.mode) {
                elements.mode.options[1].disabled = !canRank;
                elements.mode.value = preferRated && canRank ? "rated" : "friendly";
            }
            const ranked = select("mode") === "rated";
            const uncapped = select("clockType") === "untimed";
            enable(custom, arena === "custom");
            enable(A.query(form, "[data-tempo-field]"), arena !== "custom");
            enable(A.query(form, "[data-clock-fields]"), !uncapped && arena === "custom");
            if (elements.extraLimit) elements.extraLimit.disabled = arena !== "custom" || uncapped;
            const showLimit = arena === "custom" && (uncapped || elements.extraLimit.checked);
            enable(A.query(form, "[data-limit-fields]"), showLimit);
            const range = A.searchRanges[select("limitType")];
            if (range) {
                const [min, max] = range;
                elements.limitValue.min = min;
                elements.limitValue.max = max;
                if (!A.integer(Number(elements.limitValue.value), min, max)) {
                    elements.limitValue.value = { depth: 8, movetime: 180, nodes: 30000 }[select("limitType")];
                }
            }
            enable(A.query(form, "[data-friendly-fields]"), !ranked);
            enable(A.query(form, "[data-engines]"), !saved || (!ranked && elements.overrides?.checked));
            A.query(form, "[data-ranked-hint]").textContent = ranked
                ? A.t("setup.ratingsIn", { arena: A.arenaName(arena) })
                : A.t("setup.noRating");
            const meetings =
                saved && w && b && !selfPlay
                    ? A.completed(A.store.data.matches).filter(
                          (match) => match.arenaId === arena && A.playerColor(match, w.id) && A.playerColor(match, b.id)
                      )
                    : [];
            for (const [color, item] of [
                ["white", w],
                ["black", b],
            ]) {
                const preview = A.query(form, '[data-preview="' + color + '"]');
                if (!item) {
                    preview.textContent = A.t("setup.choosePlayer");
                    continue;
                }
                if (!saved) {
                    preview.innerHTML = `<div>${A.identity(item.personality).base === "perfect" ? A.txt("creator.perfectHint") : A.txt("style.desc." + A.identity(item.personality).base)}</div>
                        <div class="subtle">${A.escape(A.strength(item.engine, true))}</div>`;
                    continue;
                }
                const rating = A.arenaElo(arena, A.snapshot(item));
                const stats = A.statsFor(meetings, (match) => A.playerColor(match, item.id));
                const configuration =
                    elements.overrides?.checked && !ranked
                        ? A.engineFromForm(form, item.engine, color[0] === "w" ? "w" : "b")
                        : item.engine;
                preview.innerHTML = `<span class="person">${A.avatar(item.avatar, 22, item.color)}<strong>${A.escape(A.styleLabel(item.personality))}</strong></span>
                    <div>${A.txt("engine.strength")} ${A.escape(A.strength(configuration, true))} · ${A.txt("rating.arenaElo")} ${A.escape(A.ratingText(rating))}</div>
                    <div>${A.txt("engine.summary", {
                        threads: A.preferredThreads(A.store.data.settings),
                        hash: configuration.hashMB,
                        pv: configuration.multiPV,
                    })}</div>
                    <div>${A.txt("setup.meetings", { wins: stats.wins, draws: stats.draws, losses: stats.losses })}</div>`;
            }
            const full = !A.matchSlots();
            A.query(form, "[data-slots-hint]").hidden = !full;
            statusButton.disabled = submitting || A.engineStatus !== "ready" || !w || !b || selfPlay || full;
        }
        refreshTempo(form.dataset.tempo);
        A.bindEngineFields(form);
        update();
        form.addEventListener("change", (event) => {
            for (const color of ["white", "black"])
                if (event.target === elements[color + "Style"]) syncStyle(color, true);
            if (event.target === elements.arena) refreshTempo(A.arenas[select("arena")].controls[0]?.id || "");
            if (event.target === elements.mode) preferRated = select("mode") === "rated";
            update();
        });
        A.onAction(form, (action) => {
            if (action !== "swap") return;
            const property = select("source") === "saved" ? "Player" : "Style";
            const white = elements["white" + property],
                black = elements["black" + property];
            [white.value, black.value] = [black.value, white.value];
            if (property === "Style")
                for (const key of ["focus0", "focus1", ...A.temperament]) {
                    const w = elements["white" + key],
                        b = elements["black" + key];
                    [w.value, b.value] = [b.value, w.value];
                }
            const activeEngineOverride = select("source") === "quick" || elements.overrides?.checked;
            if (activeEngineOverride) {
                for (const key of [
                    "strengthMode",
                    "targetElo",
                    "skillLevel",
                    "searchMode",
                    "depth",
                    "moveTimeMs",
                    "nodeLimit",
                    "hashMB",
                    "multiPV",
                ]) {
                    const w = elements["w" + key],
                        b = elements["b" + key];
                    [w.value, b.value] = [b.value, w.value];
                }
                form.dispatchEvent(new Event("change"));
            }
            update();
        });
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (submitting) return;
            submitting = true;
            statusButton.disabled = true;
            A.formError(form, null);
            try {
                await A.probeIfNeeded();
                const arenaId = select("arena"),
                    rated = select("mode") === "rated",
                    saved = select("source") === "saved";
                const plan = {
                    arenaId,
                    rated,
                    initialFen: A.startFen,
                    speed: Number(select("speed")),
                    seed: select("seed"),
                };
                if (!rated && select("fen")?.trim()) plan.initialFen = A.validFen(select("fen"));
                if (arenaId !== "custom")
                    plan.control = A.clone(
                        A.arenas[arenaId].controls.find((control) => control.id === select("tempo"))
                    );
                else {
                    plan.control = { id: "custom" };
                    if (select("clockType") === "timed")
                        Object.assign(plan.control, {
                            whiteMs: Number(select("whiteSeconds")) * 1000,
                            blackMs: Number(select("blackSeconds")) * 1000,
                            incrementMs: Number(select("increment")) * 1000,
                        });
                    if (!plan.control.whiteMs || elements.extraLimit.checked)
                        plan.control.search = { mode: select("limitType"), value: Number(select("limitValue")) };
                }
                if (!rated && select("opening")?.trim())
                    plan.control.opening = A.loadOpening(plan.initialFen, select("opening"));
                for (const [color, prefix] of [
                    ["white", "w"],
                    ["black", "b"],
                ]) {
                    const player = profile(color);
                    if (!player || player.archived) A.fail("error.players");
                    const side = A.snapshot(player, saved ? player.id : null);
                    side.engine =
                        saved && !rated && elements.overrides?.checked
                            ? A.engineFromForm(form, player.engine, prefix)
                            : A.effectiveEngine(side.engine);
                    plan[color] = side;
                }
                const match = await A.startMatch(plan);
                location.hash = A.route("battle", match.record.id);
            } catch (error) {
                A.formError(form, A.errorText(error));
            } finally {
                submitting = false;
                update();
            }
        });
        return {
            update,
            language() {
                const tempo = elements.tempo.value,
                    speed = elements.speed.value;
                elements.speed.innerHTML = A.speedOptions(speed);
                refreshTempo(tempo);
                update();
            },
        };
    };
})(Arena);
