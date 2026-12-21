(function (A) {
    "use strict";
    const tr = A.label;
    function categoryOptions(selected) {
        return A.store.data.categories
            .map((category) => A.option(category.id, A.categoryName(category.id), selected))
            .join("");
    }
    const slider = (key, value, max = 100) => `<div class="trait" data-trait="${key}">
        <label for="slider-${key}"><strong>${tr("trait." + key)}</strong></label>
        <div class="inputs">
            <input id="slider-${key}" type="range" min="0" max="${max}" step="1" value="${value}">
            <input type="number" name="${key}" min="0" max="${max}" step="1" value="${value}" required data-aria="trait.${key}">
            <button type="button" class="btn small" data-action="reset-trait">${tr("common.reset")}</button>
        </div><span class="subtle">${tr("trait.desc." + key)}</span></div>`;
    const stylePicker = (selected) => A.styleOptions(selected, false, true);
    const avatarOptions = (current) =>
        A.keyOption("", "player.noAvatar", current || "") +
        A.avatars
            .map((code) =>
                A.option(
                    code,
                    A.t("piece." + code[1].toLowerCase()) +
                        " · " +
                        A.t(code[0] === "w" ? "common.white" : "common.black"),
                    current
                )
            )
            .join("");
    const temperament = A.temperament;
    const sliders = [...new Set([...temperament, ...A.traits, "maxEvaluationLossCp"])];
    function formMarkup(player, heading) {
        return `<form id="creator-form" class="stack">
            <div class="columns creator-top">
                <div class="stack">
                    ${A.panel(
                        "creator.basic",
                        `<div class="stack">
                        ${A.field("player.name", `<input name="name" maxlength="48" value="${A.escape(player.name)}" required data-placeholder="creator.exampleName">`)}
                        ${A.field("player.description", `<textarea name="description" rows="2" maxlength="1200">${A.escape(player.description)}</textarea>`)}
                        <div class="form-grid">
                        ${A.field("player.avatar", `<select name="avatar">${avatarOptions(player.avatar)}</select>`)}
                        ${A.field("player.category", `<select name="category">${categoryOptions(player.category)}</select>`)}
                        ${A.toggle("favorite", "groups.star", player.favorite)}</div>
                        <fieldset class="fieldset"><legend>${tr("player.color")}</legend>${A.swatches("color", player.color)}</fieldset>
                        </div>`,
                        { icon: "people" }
                    )}
                    ${A.panel(
                        "creator.engine",
                        `<div class="stack">${A.engineFields(A.effectiveEngine(player.engine))}
                        ${A.note("engine.singleThread")}</div>`,
                        { icon: "cog" }
                    )}
                </div>
                ${A.panel("creator.preview", '<div class="creator-summary" data-preview></div>', { icon: "status" })}
            </div>
            ${A.panel(
                "creator.personality",
                `<div class="stack">
                <div class="form-grid two">
                    <div class="preset-choice">${A.field("common.style", `<select name="preset" aria-describedby="preset-description">${stylePicker(A.identity(player.personality).base)}</select>`)}
                        <p class="subtle" id="preset-description"></p></div>
                    <div class="actions preset-save">
                        ${A.field("creator.presetName", '<input name="presetName" maxlength="36" data-placeholder="creator.presetPlaceholder">')}
                        ${A.btn("creator.savePreset", "save-preset", "", "archive")}
                    </div>
                </div>
                <div class="form-grid two">
                    ${A.focusFields("", player.personality)}
                </div>
                <details class="info"><summary>${tr("evo.temper")}</summary><div class="details-body">
                    <div class="traits">${temperament.map((k) => slider(k, { ...player.personality, ...A.identity(player.personality) }[k])).join("")}</div>
                </div></details>
                <details class="info"><summary>${tr("evo.expert")}</summary><div class="details-body">
                ${A.note("creator.personalityHint")}
                <div class="traits">${A.traits
                    .filter((k) => !temperament.includes(k))
                    .map((key) => slider(key, player.personality[key]))
                    .join("")}
                    ${slider("maxEvaluationLossCp", player.personality.maxEvaluationLossCp, 400)}</div>
                </div></details>
                <details class="info"><summary>${tr("evo.title")}</summary><div class="details-body stack">
                    <div class="form-grid two">${A.growthField(player.growth)}
                    ${A.field("evo.analysis", '<select name="analysisMode">' + ["native", "economy", "balanced", "quality"].map((k) => A.keyOption(k, "evo." + k, player.analysisMode || "native")).join("") + "</select>")}</div>
                    ${A.toggle("adaptive", "evo.adaptive", !!player.adaptive)}
                    ${A.note("evo.hint")}
                </div></details>
                </div>`,
                { icon: "chart" }
            )}
            <div class="inline-error" data-error role="alert" hidden></div>
            <div class="actions"><button type="submit" class="btn primary">${A.icon("status")}${tr(heading)}</button>
            ${A.linkBtn("common.cancel", player.name ? A.route("players", player.id) : "#players")}</div>
        </form>`;
    }
    A.pages.creator = (root, id) => {
        if (id === "bulk") return A.bulkCreator(root);
        const previous = id ? A.playerById(id) : null;
        if (id && !previous) {
            root.innerHTML = A.empty("error.playerMissing");
            return;
        }
        const original = previous ? A.clone(previous) : null;
        const player = original || A.makePlayer("", "balanced", A.store.data.settings.engine || {});
        root.innerHTML = `<header class="page-title"><h1>${A.icon("pen")}${tr(original ? "player.edit" : "nav.creator")}</h1>
            <div class="actions">${A.linkBtn("bulk.title", "#creator/bulk", "", "add")}
                ${A.linkBtn("nav.players", "#players", "", "people")}</div></header>
            <p class="page-intro">${tr(original ? "creator.revisionHint" : "creator.intro")}</p>
            ${formMarkup(player, original ? "common.save" : "home.create")}`;
        const form = A.query(root, "form"),
            elements = form.elements;
        const expanded = (p) => ({ ...p, ...A.identity(p) });
        let basePreset = expanded(player.personality);
        // Keep the original preset and trait values when editing a legacy player.
        let source = player.personality;
        A.bindEngineFields(form);
        function readPersonality() {
            const identity = {
                base: basePreset.base,
                focus: A.focusValues(elements),
                intensity: +elements.intensity.value,
                complexity: +elements.complexity.value,
                fight: +elements.fight.value,
            };
            const result = {
                ...source,
                ...Object.fromEntries(A.traits.map((name) => [name, Number(elements[name].value)])),
                maxEvaluationLossCp: Number(elements.maxEvaluationLossCp.value),
            };
            if (!A.same(identity, A.identity(result))) Object.assign(result, identity);
            return result;
        }
        function syncStyle(reset = false) {
            A.syncFocus(elements, "", basePreset, reset);
            for (const field of form.querySelectorAll("[data-trait] :is(button,input)"))
                field.disabled = basePreset.base === "perfect";
        }
        syncStyle();
        function paint() {
            const engine = A.engineFromForm(form, player.engine);
            const personality = readPersonality();
            A.query(form, "#preset-description").textContent = A.t("style.desc." + A.identity(personality).base);
            const name = elements.name.value.trim() || A.t("creator.unnamed");
            const rows = [
                ["common.style", A.styleLabel(personality)],
                ["creator.lossLimit", A.num(personality.maxEvaluationLossCp)],
                ...A.configurationList(engine),
            ];
            A.query(root, "[data-preview]").style.setProperty("--team", A.tint(elements.color.value));
            A.query(root, "[data-preview]").innerHTML =
                `<div class="person">${A.avatar(elements.avatar.value, 40, elements.color.value)}
                <strong>${A.escape(name)}</strong></div>${A.detailList(rows)}
                <p class="subtle">${tr(A.identity(personality).base === "perfect" ? "creator.perfectHint" : "creator.ratingHint")}</p>`;
        }
        function setSlider(trait, value) {
            const box = A.query(form, '[data-trait="' + trait + '"]');
            A.query(box, '[type="range"]').value = value;
            elements[trait].value = value;
        }
        function syncDraw(key) {
            if (key === "fight") setSlider("drawPreference", 100 - elements.fight.value);
            if (key === "drawPreference") setSlider("fight", 100 - elements.drawPreference.value);
        }
        form.addEventListener("input", (event) => {
            const box = event.target.closest("[data-trait]");
            if (box) {
                if (event.target.type === "range") elements[box.dataset.trait].value = event.target.value;
                else A.query(box, '[type="range"]').value = event.target.value;
                syncDraw(box.dataset.trait);
            }
            paint();
        });
        form.addEventListener("change", (event) => {
            if (event.target === elements.focus0 || event.target === elements.focus1)
                A.syncFocus(elements, "", basePreset);
            if (event.target === elements.preset) {
                const value = elements.preset.value;
                const preset = A.selectedStyle(value);
                if (preset) {
                    source = preset;
                    basePreset = expanded(preset);
                    syncStyle(true);
                    for (const trait of sliders) setSlider(trait, basePreset[trait]);
                }
            }
            paint();
        });
        A.onAction(form, async (action, node) => {
            if (action === "reset-trait") {
                const key = node.closest("[data-trait]").dataset.trait;
                setSlider(key, basePreset[key]);
                syncDraw(key);
                paint();
                return;
            }
            if (action === "save-preset") {
                A.formError(form, null);
                try {
                    const configured = readPersonality();
                    const personality = A.checkedPersonality({
                        ...configured,
                        ...A.identity(configured),
                        preset: "custom",
                    });
                    const preset = A.checkedPreset({ id: A.id(), name: elements.presetName.value, personality });
                    await A.store.transact("presets", (db) => {
                        if (
                            db.presets.some((item) => item.name.toLocaleLowerCase() === preset.name.toLocaleLowerCase())
                        )
                            A.fail("error.presetName");
                        db.presets.push(preset);
                    });
                    elements.preset.innerHTML = stylePicker("user:" + preset.id);
                    elements.presetName.value = "";
                    source = preset.personality;
                    basePreset = expanded(source);
                    A.notice("notice.presetSaved");
                    paint();
                } catch (error) {
                    A.formError(form, A.errorText(error));
                }
            }
        });
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            A.formError(form, null);
            const button = A.query(form, '[type="submit"]');
            button.disabled = true;
            try {
                const draft = {
                    ...player,
                    growth: elements.growth.value,
                    analysisMode: elements.analysisMode.value,
                    adaptive: elements.adaptive.checked,
                    name: elements.name.value,
                    description: elements.description.value,
                    avatar: elements.avatar.value || null,
                    category: elements.category.value,
                    color: elements.color.value,
                    favorite: elements.favorite.checked,
                    engine: A.engineFromForm(form, player.engine),
                    personality: readPersonality(),
                    updatedAt: new Date().toISOString(),
                };
                const saved = await A.savePlayer(draft, original);
                A.notice(saved.revision > player.revision ? "notice.revision" : "notice.playerSaved");
                location.hash = A.route("players", saved.id);
            } catch (error) {
                A.formError(form, A.errorText(error));
            } finally {
                button.disabled = false;
            }
        });
        paint();
        return {
            engine: paint,
            language() {
                elements.category.innerHTML = categoryOptions(elements.category.value);
                elements.avatar.innerHTML = avatarOptions(elements.avatar.value);
                paint();
            },
            store(reason) {
                if (["categories", "import", "external"].includes(reason)) {
                    elements.category.innerHTML = categoryOptions(elements.category.value);
                    elements.preset.innerHTML = stylePicker(elements.preset.value);
                    paint();
                }
            },
        };
    };
})(Arena);
