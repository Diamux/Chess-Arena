(function (A) {
    "use strict";
    const tr = A.label;
    const mixed = ["balanced", "tactical", "counterattack", "positional", "king_hunter",
        "defensive", "materialist", "initiative", "simplifier", "gambit"];

    function batchNames(input, players) {
        const used = new Set(players.map(player => player.name.toLowerCase()));
        if (input.source === "names") {
            const names = input.names.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
            if (!A.integer(names.length, 1, A.maxBulkPlayers) || names.some(name => name.length > 48)) A.fail("bulk.namesError");
            for (const name of names) {
                if (used.has(name.toLowerCase())) A.fail("bulk.duplicateName");
                used.add(name.toLowerCase());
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

    A.bulkCreator = root => {
        const defaults = A.effectiveEngine(A.store.data.settings.engine || A.defaults.engine);
        const [minSkill, maxSkill] = A.engineRange("Skill Level", [0, 20]);
        const seed = A.id();
        root.innerHTML = `<header class="page-title"><h1>${A.icon("people")}${tr("bulk.title")}</h1>
            ${A.linkBtn("nav.creator", "#creator", "", "pen")}</header>
            <p class="page-intro">${tr("bulk.intro")}</p>
            <form class="stack" id="bulk-players">
                ${A.panel("bulk.create", `<div class="stack">
                    ${A.field("bulk.source", `<select name="source">${A.keyOption("prefix", "bulk.byPrefix", "prefix")}
                        ${A.keyOption("names", "bulk.byNames", "prefix")}</select>`)}
                    <div class="form-grid two" data-bulk-prefix>
                        ${A.field("bulk.prefix", '<input name="prefix" maxlength="36" value="Bot" required>')}
                        ${A.numberField("count", "bulk.count", 6, 1, A.maxBulkPlayers)}
                    </div>
                    <div data-bulk-names hidden>${A.field("bulk.names", '<textarea name="names" rows="6" maxlength="51200" data-placeholder="bulk.namesHint"></textarea>')}</div>
                    ${A.field("common.style", `<select name="style">${A.keyOption("mixed", "bulk.mixed", "mixed")}
                        ${A.styleOptions("mixed", false, true)}</select>`)}
                    <div class="form-grid two">
                    ${A.field("player.color", `<select name="theme">${["rotate","random","style"].map(key=>A.keyOption(key,"theme."+key,"rotate")).join("")}${A.colorOptions("")}</select>`)}
                    ${A.field("player.avatar", `<select name="piece">${A.keyOption("auto","theme.rotate","auto")}${A.keyOption("none","player.noAvatar","auto")}
                        ${A.avatars.map(code=>A.option(code,A.t("piece."+code[1].toLowerCase())+" · "+A.t(code[0]==="w"?"common.white":"common.black"),"auto")).join("")}</select>`)}
                    ${A.field("player.category", `<select name="group">${A.store.data.categories.map(c=>A.option(c.id,A.categoryName(c.id),"other")).join("")}</select>`)}
                    </div>
                    <fieldset class="fieldset" data-palette><legend>${tr("theme.palette")}</legend>${A.swatches("palette","",true)}</fieldset>
                    ${A.field("bulk.strength", `<select name="strengthType">${A.keyOption("fixed", "bulk.fixedStrength", "fixed")}
                        ${A.keyOption("random", "bulk.randomStrength", "fixed")}</select>`)}
                    <div class="form-grid two" data-skill-range>
                        ${A.numberField("lowestSkill", "bulk.lowestSkill", Math.max(1, minSkill), minSkill, maxSkill)}
                        ${A.numberField("highestSkill", "bulk.highestSkill", maxSkill, minSkill, maxSkill)}
                    </div>
                    <details class="info"><summary>${tr("creator.engine")}</summary><div class="details-body">
                        ${A.engineFields(defaults)}
                    </div></details>
                </div>`, { icon: "pen" })}
                ${A.panel("bulk.preview", '<div data-bulk-preview></div>', { icon: "people", flush: true })}
                <p class="inline-error" data-error role="alert" hidden></p>
                <div class="actions">
                    <button class="btn primary" type="submit" value="players">${A.icon("add")}${tr("bulk.create")}</button>
                    <button class="btn" type="submit" value="tournament">${A.icon("cup")}${tr("bulk.createAndCompete")}</button>
                    <button class="btn" type="submit" value="autoplay">${A.icon("people")}${tr("bulk.queueSetup")}</button>
                </div>
            </form>`;
        const form = A.query(root, "form"), fields = form.elements;
        const preview = A.query(root, "[data-bulk-preview]");
        const read = () => ({
            source: fields.source.value, prefix: fields.prefix.value, count: Number(fields.count.value), names: fields.names.value,
            style: fields.style.value, engine: A.engineFromForm(form, defaults), random: fields.strengthType.value === "random",
            low: fields.lowestSkill.valueAsNumber, high: fields.highestSkill.valueAsNumber
        });
        function appearance(i, style) {
            const theme = fields.theme.value;
            const colors = [...fields.palette].filter(c=>c.checked).map(c=>c.value);
            if (!colors.length && !A.profileColors.includes(theme)) A.fail("theme.choose");
            const index = theme === "style" ? Math.floor(A.seeded("theme","style/"+style)*colors.length) :
                theme === "random" ? Math.floor(A.seeded(seed,"color/"+i)*colors.length) : i % colors.length;
            return { color: A.profileColors.includes(theme) ? theme : colors[index],
                avatar: fields.piece.value === "auto" ? A.avatars[i%A.avatars.length] : fields.piece.value === "none" ? null : fields.piece.value,
                category: fields.group.value };
        }
        const styleFor = (style, i) => style === "mixed" ? mixed[i % mixed.length] : style;
        const styleLabel = style => A.store.data.presets.find(row => style === "user:" + row.id)?.name || A.styleName(style);
        const engineFor = (input, i) => !input.random ? input.engine : { ...input.engine,
            strengthMode: "skill", skillLevel: input.low + Math.floor(A.seeded(seed, "skill/" + i) * (input.high - input.low + 1)) };
        function validateSkillRange(input) {
            const [low, high] = A.engineRange("Skill Level", [minSkill, maxSkill]);
            if (input.random && (!A.integer(input.low, low, high) || !A.integer(input.high, input.low, high))) {
                A.fail("bulk.skillRangeError");
            }
        }
        let saving = false;
        A.bindEngineFields(form);
        function update(clearError = true) {
            A.query(form,"[data-palette]").hidden = A.profileColors.includes(fields.theme.value);
            const input = read(), named = input.source === "names";
            A.query(form, "[data-bulk-prefix]").hidden = named;
            A.query(form, "[data-bulk-names]").hidden = !named;
            fields.names.disabled = !named;
            fields.prefix.disabled = fields.count.disabled = named;
            A.query(form, "[data-skill-range]").hidden = !input.random;
            fields.lowestSkill.disabled = fields.highestSkill.disabled = !input.random;
            (fields.strengthMode.closest(".hint-field") || fields.strengthMode.closest("label")).hidden = input.random;
            for (const [mode, field] of [["skill", fields.skillLevel], ["elo", fields.targetElo]]) {
                const hidden = input.random || fields.strengthMode.value !== mode;
                field.closest("[data-strength]").hidden = hidden;
                field.disabled = hidden;
            }
            let valid = false, size = 0;
            try {
                validateSkillRange(input);
                const names = batchNames(input, A.players());
                size = names.length;
                preview.innerHTML = A.table(["player.name", "common.style", "engine.strength"],
                    names.slice(0, 8).map((name, i) => {
                        const style=styleFor(input.style,i), {avatar,color}=appearance(i,style);
                        return [A.avatar(avatar,24,color)+" "+A.escape(name),A.escape(styleLabel(style)),
                            A.escape(A.strength(engineFor(input,i)))];
                    }))
                    + (names.length > 8 ? `<p class="table-note">${A.txt("bulk.more", { count: A.num(names.length - 8) })}</p>` : "");
                valid=true;
                if (clearError) A.formError(form, null);
            } catch (error) {
                preview.innerHTML = A.empty(A.errorText(error));
            }
            for (const button of A.list(form, "button[type=submit]")) button.disabled = saving || !valid || (button.value === "tournament" && (size < 2 || size > A.maxTournamentPlayers));
        }
        form.addEventListener("input", update);
        form.addEventListener("change", update);
        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (saving) return;
            const intoTournament = event.submitter?.value === "tournament";
            const intoAutoplay = event.submitter?.value === "autoplay";
            saving = true;
            update();
            try {
                const input = read();
                validateSkillRange(input);
                const ids = await A.store.transact("players", db => {
                    const names = batchNames(input, db.players);
                    if (intoTournament && !A.integer(names.length, 2, A.maxTournamentPlayers)) A.fail("tournament.playersError");
                    if (db.players.length + names.length > 4000) A.fail("bulk.capacity");
                    const added = names.map((name, i) => {
                        const style = styleFor(input.style, i);
                        const custom = db.presets.find(row => style === "user:" + row.id);
                        const preset = custom ? "custom" : style;
                        if (!A.own(A.presets, preset)) A.fail("error.data");
                        const player = A.makePlayer(name, preset, engineFor(input, i));
                        if (custom) player.personality = A.clone(custom.personality);
                        Object.assign(player, appearance(i,style));
                        return A.checkedPlayer(player);
                    });
                    db.players.push(...added);
                    return added.map(player => player.id);
                });
                A.notice("bulk.created", "ok", { count: ids.length });
                if (intoTournament) A.pendingTournamentPlayers = ids;
                if (intoAutoplay) A.pendingQueuePlayers = ids;
                location.hash = intoTournament ? "#tournaments/new" : intoAutoplay ? "#queues/new" : "#players";
            } catch (error) { A.formError(form, A.errorText(error)); }
            finally {
                saving = false;
                if (root.isConnected) update(false);
            }
        });
        update();
        return { engine: update, language: update, store(reason) { if (reason === "external") update(); } };
    };
})(Arena);
