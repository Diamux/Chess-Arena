(function (A) {
    "use strict";
    const tr = A.label;
    const mixed = A.archetypes;

    function batchNames(input, players, seed) {
        const used = new Set(players.map((player) => player.name.toLowerCase()));
        if (input.source === "names") {
            const names = input.names
                .split(/\r?\n/)
                .map((name) => name.trim())
                .filter(Boolean);
            if (!A.integer(names.length, 1, A.maxBulkPlayers) || names.some((name) => name.length > 48))
                A.fail("bulk.namesError");
            for (const name of names) {
                if (used.has(name.toLowerCase())) A.fail("bulk.duplicateName");
                used.add(name.toLowerCase());
            }
            return names;
        }
        if (input.source !== "prefix") {
            if (!A.integer(input.count, 1, A.maxBulkPlayers)) A.fail("bulk.prefixError");
            const names = [];
            for (let i = 0; names.length < input.count; i++) {
                const name = A.nickName(input.source, seed, i);
                if (used.has(name.toLowerCase())) continue;
                used.add(name.toLowerCase());
                names.push(name);
            }
            return names;
        }
        const prefix = input.prefix.trim();
        if (!prefix || prefix.length > 36 || !A.integer(input.count, 1, A.maxBulkPlayers)) A.fail("bulk.prefixError");
        const names = [];
        for (let i = 1; names.length < input.count; i++) {
            const name = prefix + " " + String(i).padStart(2, "0");
            if (!used.has(name.toLowerCase())) names.push(name);
        }
        return names;
    }

    A.bulkCreator = (root) => {
        const defaults = A.effectiveEngine(A.store.data.settings.engine || A.defaults.engine);
        const seed = A.id();
        root.innerHTML = `<header class="page-title"><h1>${A.icon("people")}${tr("bulk.title")}</h1>
            ${A.linkBtn("nav.creator", "#creator", "", "pen")}</header>
            <p class="page-intro">${tr("bulk.intro")}</p>
            <form class="stack" id="bulk-players">
                ${A.panel(
                    "bulk.create",
                    `<div class="stack">
                    <div class="form-grid two bulk-fields">
                        ${A.field(
                            "bulk.source",
                            `<select name="source">${A.keyOption("prefix", "bulk.byPrefix", "prefix")}
                        ${A.nickOptions()}${A.keyOption("names", "bulk.byNames", "prefix")}</select>`
                        )}
                        <div data-bulk-prefix class="bulk-quantity">
                            ${A.field("bulk.prefix", '<input name="prefix" maxlength="36" value="Bot" required>')}
                            ${A.numberField("count", "bulk.count", 6, 1, A.maxBulkPlayers)}
                        </div>
                        <div data-bulk-names hidden>${A.field("bulk.names", '<textarea name="names" rows="6" maxlength="51200" data-placeholder="bulk.namesHint"></textarea>')}</div>
                        ${A.field(
                            "common.style",
                            `<select name="style">${A.keyOption("mixed", "bulk.mixed", "mixed")}
                        ${A.styleOptions("mixed", false, true)}</select>`
                        )}
                        ${A.field("player.category", `<select name="group">${A.store.data.categories.map((c) => A.option(c.id, A.categoryName(c.id), "other")).join("")}</select>`)}
                        ${A.field("player.color", `<select name="theme">${["rotate", "random", "style"].map((key) => A.keyOption(key, "theme." + key, "rotate")).join("")}${A.colorOptions("")}</select>`)}
                        ${A.field(
                            "player.avatar",
                            `<select name="piece">${A.keyOption("auto", "theme.rotate", "auto")}${A.keyOption("none", "player.noAvatar", "auto")}
                        ${A.avatars.map((code) => A.option(code, A.t("piece." + code[1].toLowerCase()) + " · " + A.t(code[0] === "w" ? "common.white" : "common.black"), "auto")).join("")}</select>`
                        )}
                    </div>
                    <div class="form-grid two" data-focus hidden>${A.focusFields("", A.presets.balanced)}</div>
 <fieldset class="fieldset" data-palette><legend>${tr("theme.palette")}</legend>${A.swatches("palette", "", true)}</fieldset>
                    ${A.distributionFields()}
                    <details class="info"><summary>${tr("creator.engine")}</summary><div class="details-body">
                        ${A.engineFields(defaults)}
                        ${A.growthField()}
                    </div></details>
                </div>`,
                    { icon: "pen" }
                )}
                ${A.panel("bulk.preview", "<div data-bulk-preview></div>", { icon: "people", flush: true })}
                <p class="inline-error" data-error role="alert" hidden></p>
                <div class="actions">
                    <button class="btn primary" type="submit" value="players">${A.icon("add")}${tr("bulk.create")}</button>
                    <button class="btn" type="submit" value="tournament">${A.icon("cup")}${tr("bulk.createAndCompete")}</button>
                    <button class="btn" type="submit" value="autoplay">${A.icon("people")}${tr("bulk.queueSetup")}</button>
                </div>
            </form>`;
        const form = A.query(root, "form"),
            fields = form.elements;
        const preview = A.query(root, "[data-bulk-preview]");
        const read = () => ({
            source: fields.source.value,
            prefix: fields.prefix.value,
            count: Number(fields.count.value),
            names: fields.names.value,
            style: fields.style.value,
            engine: A.engineFromForm(form, defaults),
        });
        function appearance(i, style) {
            const theme = fields.theme.value;
            const colors = [...fields.palette].filter((c) => c.checked).map((c) => c.value);
            if (!colors.length && !A.profileColors.includes(theme)) A.fail("theme.choose");
            const index =
                theme === "style"
                    ? Math.floor(A.seeded("theme", "style/" + style) * colors.length)
                    : theme === "random"
                      ? Math.floor(A.seeded(seed, "color/" + i) * colors.length)
                      : i % colors.length;
            return {
                color: A.profileColors.includes(theme) ? theme : colors[index],
                avatar:
                    fields.piece.value === "auto"
                        ? A.avatars[i % A.avatars.length]
                        : fields.piece.value === "none"
                          ? null
                          : fields.piece.value,
                category: fields.group.value,
            };
        }
        const styleFor = (style, i) => (style === "mixed" ? mixed[i % mixed.length] : style);
        function personality(style, presets) {
            const p = A.selectedStyle(style, presets);
            if (!p) A.fail("error.data");
            return fields.style.value === "mixed" ? A.clone(p) : A.withFocus(p, A.focusValues(fields));
        }
        form.addEventListener("change", (event) => {
            if (event.target === fields.style && fields.style.value !== "mixed")
                A.syncFocus(fields, "", A.selectedStyle(fields.style.value), true);
        });
        const engineFor = (input, i) => A.drawEngine(input.distribution, seed, i);
        let saving = false;
        A.bindEngineFields(form);
        function update(clearError = true) {
            A.query(form, "[data-palette]").hidden = A.profileColors.includes(fields.theme.value);
            const current = A.selectedStyle(fields.style.value);
            form.querySelector("[data-focus]").hidden = !current;
            if (current) A.syncFocus(fields, "", current);
            const input = read(),
                named = input.source === "names";
            A.query(form, "[data-bulk-prefix]").hidden = named;
            A.query(form, "[data-bulk-names]").hidden = !named;
            fields.names.disabled = !named;
            fields.count.disabled = named;
            fields.prefix.closest("label").hidden = fields.prefix.disabled = input.source !== "prefix";
            let valid = false,
                size = 0;
            try {
                input.distribution = A.distribution(form, input.engine);
                const names = batchNames(input, A.players(), seed);
                size = names.length;
                preview.innerHTML =
                    A.table(
                        ["player.name", "common.style", "engine.strength"],
                        names.slice(0, 8).map((name, i) => {
                            const style = styleFor(input.style, i),
                                { avatar, color } = appearance(i, style);
                            return [
                                A.avatar(avatar, 24, color) + " " + A.escape(name),
                                A.escape(A.styleLabel(personality(style))),
                                A.escape(A.strength(engineFor(input, i))),
                            ];
                        })
                    ) +
                    (names.length > 8
                        ? `<p class="table-note">${A.txt("bulk.more", { count: A.num(names.length - 8) })}</p>`
                        : "");
                valid = true;
                if (clearError) A.formError(form, null);
            } catch (error) {
                preview.innerHTML = A.empty(A.errorText(error));
            }
            for (const button of A.list(form, "button[type=submit]"))
                button.disabled =
                    saving || !valid || (button.value === "tournament" && (size < 2 || size > A.maxTournamentPlayers));
        }
        form.addEventListener("input", update);
        form.addEventListener("change", update);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (saving) return;
            const intoTournament = event.submitter?.value === "tournament";
            const intoAutoplay = event.submitter?.value === "autoplay";
            saving = true;
            update();
            try {
                const input = read();
                input.distribution = A.distribution(form, input.engine);
                const ids = await A.store.transact("players", (db) => {
                    const names = batchNames(input, db.players, seed);
                    if (intoTournament && !A.integer(names.length, 2, A.maxTournamentPlayers))
                        A.fail("tournament.playersError");
                    if (db.players.length + names.length > 4000) A.fail("bulk.capacity");
                    const added = names.map((name, i) => {
                        const style = styleFor(input.style, i);
                        const profile = personality(style, db.presets);
                        const player = A.makePlayer(name, profile.preset, engineFor(input, i));
                        player.growth = fields.growth.value;
                        player.personality = profile;
                        Object.assign(player, appearance(i, style));
                        return A.checkedPlayer(player);
                    });
                    db.players.push(...added);
                    return added.map((player) => player.id);
                });
                A.notice("bulk.created", "ok", { count: ids.length });
                if (intoTournament) A.pendingTournamentPlayers = ids;
                if (intoAutoplay) A.pendingQueuePlayers = ids;
                location.hash = intoTournament ? "#tournaments/new" : intoAutoplay ? "#queues/new" : "#players";
            } catch (error) {
                A.formError(form, A.errorText(error));
            } finally {
                saving = false;
                if (root.isConnected) update(false);
            }
        });
        update();
        return {
            engine: update,
            language: update,
            store(reason) {
                if (reason === "external") update();
            },
        };
    };
})(Arena);
