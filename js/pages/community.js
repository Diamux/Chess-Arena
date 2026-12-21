(function (A) {
    "use strict";
    const tr = A.label;
    const scenarios = {
        quick: [32, 250, 7, 3, 2, 6],
        activeClub: [100, 1000, 30, 10, 4, 8],
        largeClub: [256, 5000, 90, 25, 8, 12],
        bigArena: [512, 10000, 180, 50, 12, 12],
        maximum: [1024, 50000, 365, 100, 16, 16],
        start: [32, 32, 7, 4, 4, 4],
        mini: [32, 500, 7, 1, 1, 8],
        league: [128, 2500, 30, 2, 2, 8],
        club: [512, 10000, 90, 4, 4, 8],
        portal: [1024, 25000, 180, 12, 8, 16],
        stress: [1024, 50000, 365, 24, 8, 16],
        day: [32, 100, 1, 0, 1, 4],
        week: [128, 700, 7, 1, 2, 8],
        month: [512, 3000, 30, 4, 4, 8],
        year: [1024, 36500, 365, 12, 8, 16],
    };
    const select = (name, choices) =>
        A.field(
            "sim." + name,
            '<select name="' +
                name +
                '">' +
                choices.map((k) => A.keyOption(k, "sim." + k, choices[0])).join("") +
                "</select>"
        );
    const changed = A.createSignal();
    const disk = () =>
        A.store.archive
            ? A.store.archive.blocks.reduce((n, b) => n + b.size, 0) + (A.store.archive.manifestSize || 0)
            : A.store.saved?.length || 0;
    let message = "",
        failure = "";
    const warn = (e) => {
        e.preventDefault();
        e.returnValue = true;
    };
    function notify() {
        const node = document.querySelector("[data-sim-state]");
        if (node) {
            const job = A.generatorJob || A.store.data.pending;
            const notice = node.closest("#sim-notice");
            notice.hidden = !job && !A.simulation;
            notice.querySelector("strong").textContent = A.t(A.simulation ? "sim.legacy" : "sim.title");
            notice.querySelector('[data-t="sim.back"]').hidden = !A.simulation;
            node.textContent = job
                ? " · " +
                  (A.generatorJob ? "" : A.t("sim.paused") + " ") +
                  A.num(job.done) +
                  " / " +
                  A.num(job.options.games)
                : "";
        }
        changed.emit();
    }
    A.generatorStatus = notify;
    async function run(config) {
        if (A.generatorJob || (!config && !A.store.data.pending)) return;
        const start = A.store.data.pending?.done || 0;
        const options = config || A.store.data.pending.options;
        const job = (A.generatorJob = {
            start,
            done: start,
            options,
            clock: performance.now(),
            bytes: disk(),
            workers: 0,
        });
        const controller = new AbortController();
        job.controller = controller;
        failure = message = "";
        A.pauseRequested = false;
        window.addEventListener("beforeunload", warn);
        notify();
        try {
            await A.generateCommunity(
                config,
                (done, workers) => {
                    job.done = done;
                    job.workers = workers;
                    notify();
                },
                controller.signal
            );
            if (!A.store.data.pending) {
                const { games, cups, queues } = options;
                message = options.liveOnly
                    ? A.t("sim.started")
                    : A.t("sim.done", { games: A.num(games), cups, queues });
                if (!options.fresh)
                    message +=
                        " " +
                        A.t("sim.lines", {
                            count: new Set(A.store.data.matches.slice(-games).map((m) => m.sample)).size,
                        });
            }
        } catch (error) {
            if (!controller.signal.aborted) failure = A.errorText(error);
        } finally {
            A.generatorJob = null;
            A.pauseRequested = false;
            window.removeEventListener("beforeunload", warn);
            notify();
        }
    }
    A.communityPanel = () => {
        const existing = A.players().some((p) => !p.archived);
        return A.panel(
            "sim.title",
            `<form id="community" class="stack">
            <p class="note">${tr("sim.intro")}</p>
            <fieldset class="stack fieldset">
            <div class="form-grid two">
                ${A.field(
                    "sim.scenario",
                    '<select name="scenario">' +
                        Object.keys(scenarios)
                            .concat("manual")
                            .map((k) => A.keyOption(k, "sim." + k, existing ? "day" : "start"))
                            .join("") +
                        "</select>"
                )}
                ${A.field("sim.method", '<select name="method">' + ["fresh", "quickPlay", "library", "realTime"].map((k) => A.keyOption(k, "sim." + k, "fresh")).join("") + "</select>")}
            </div>
            <p class="note" data-method></p>
            <div class="form-grid two">
                ${select("format", ["single", "return", "swiss"])}
                ${select("spread", ["even", "popular", "customMix", "one"])}
                ${A.toggle("forever", "sim.forever", false)}
            </div>
            <div class="form-grid three" data-weights hidden>${A.ratedArenas
                .map((id) => A.numberField("weight" + id, "arena." + id, 1, 0, 100))
                .join("")}</div>
            <details class="info" data-plan-settings><summary>${tr("roster.plan")} · ${tr("roster.title")}</summary><div class="details-body stack">
            <h3>${tr("roster.plan")}</h3>
                <div class="form-grid three" data-plan>
                    ${A.numberField("games", "stats.games", 10000, 1, 50000)}
                    ${A.numberField("days", "sim.days", 90, 1, 3650)}
                    ${A.numberField("cups", "nav.tournaments", 4, 0, 100)}
                    ${A.numberField("size", "sim.size", 8, 2, 32)}
                    ${A.numberField("queues", "nav.queues", 4, 1, 32)}
                </div>
            <p class="subtle" data-capacity></p>
            <h3>${tr("roster.title")}</h3>
            <div class="form-grid two">
                ${A.field(
                    "roster.source",
                    '<select name="source">' +
                        ["active", "copy", "new", "mix"]
                            .map((k) => A.keyOption(k, "roster." + k, existing ? "active" : "new"))
                            .join("") +
                        "</select>"
                )}
                ${A.numberField("players", "roster.count", 32, 1, 1024)}
            </div>
            <p class="note" data-source-hint></p>
            <div data-copy hidden>
                <label class="toggle"><input type="checkbox" name="allCopies">${tr("roster.all")}</label>
                <div class="copy-list" data-list></div>
            </div>
            <fieldset class="stack fieldset" data-create>
                <legend>${tr("roster.setup")}</legend>
                <div class="form-grid two">${A.field("bulk.source", '<select name="nick">' + A.nickOptions() + A.keyOption("names", "bulk.byNames", "random") + A.keyOption("prefix", "bulk.byPrefix", "random") + "</select>")}
                    ${A.field("bulk.prefix", '<input name="namePrefix" maxlength="35">')}
                    ${A.field("bulk.names", '<textarea name="nickList" rows="5" maxlength="51200"></textarea>')}
                    ${A.field("player.category", '<select name="group">' + (A.store?.data.categories || []).map((c) => A.option(c.id, A.categoryName(c.id), "other")).join("") + "</select>")}
                    ${A.toggle("randomLook", "sim.look", false)}</div>
                <fieldset class="stack fieldset" data-personal>
                    ${A.field("common.style", '<select name="playstyle">' + A.keyOption("mixed", "bulk.mixed", "mixed") + A.keyOption("weighted", "sim.styleMix", "mixed") + A.styleOptions("mixed", false, !!A.store) + "</select>")}
                    <details class="info"><summary>${A.label("evo.title")}</summary><div class="details-body">
                        ${A.growthField()}
                        ${A.field("evo.start", '<select name="startXP">' + [0, 100, 500, 1000].map((n) => A.option(n, A.num(n), 0)).join("") + "</select>")}
                        ${A.toggle("randomTemper", "evo.random", false)}</div></details>
                    <div data-style-mix hidden class="form-grid three">${A.simStyles.map((k, i) => A.numberField("mix" + i, "style." + k, 1, 0, 100)).join("")}</div>
                    ${A.distributionFields()}
                    <p class="note" data-strength-help></p>
                    <details class="info"><summary>${tr("prefs.engine")}</summary><div class="details-body">
                        ${A.engineFields(A.effectiveEngine(A.defaults.engine))}
                        ${A.note("guide.engineText")}</div></details>
                </fieldset>
            </fieldset>
            </div></details>
            <details class="info" data-advanced><summary>${tr("ui.advanced")}</summary><div class="details-body stack">
                <div class="form-grid two">
                    ${select("calendar", ["flat", "evening", "weekend", "season", "hours"])}
                    ${select("pairMode", ["standard", "ranked", "target", "customGap"])}
                    ${A.numberField("fromHour", "sim.fromHour", 17, 0, 23)}
                    ${A.numberField("toHour", "sim.toHour", 23, 1, 24)}
                    ${A.numberField("gap", "club.maximum", 150, 1, 1000)}
                </div>
                <p class="note" data-target hidden>${tr("tip.club.target50")}</p>
                <fieldset class="fieldset stack" data-fresh>
                    <legend>${tr("sim.fresh")}</legend>
                    <div class="form-grid two">${select("power", ["balanced", "eco", "fast"])}
                    ${select("tempo", ["depth4", "depth3", "depth6", "depth9", "depth12", "depth80"])}</div>
                    ${A.note("sim.limits")}
                </fieldset>
                ${A.note("guide.pairing")}
                ${A.toggle("live", "sim.autoplay", false)}
                ${A.note("sim.rules")}
            </div></details>
            <h3>${tr("roster.summary")}</h3><div data-estimate></div>
            <p id="plan-warning" data-warning role="alert" class="inline-error" hidden></p>
            <div class="actions"><button type="submit" class="btn primary">${A.icon("play")}${tr("sim.create")}</button>
                ${A.btn("sim.fit", "sim-fit")}${A.btn("sim.reset", "sim-reset")}
                </div>
            </fieldset>
            <div data-working hidden class="stack">
                <progress data-aria="sim.generator"></progress><div data-speed></div>
                <div data-events></div>
                <div class="actions" data-running>${A.btn("battle.pause", "sim-pause", "", "pause")}${A.btn("sim.stop", "sim-stop")}</div>
                <div class="actions" data-paused>${A.btn("battle.resume", "sim-resume", "primary", "play")}${A.btn("sim.keep", "sim-keep")}${A.btn("sim.discard", "sim-discard", "danger")}</div>
            </div>
            <p role="status" data-progress></p>
            <p class="inline-error" data-error role="alert" hidden></p>
            <div class="actions" data-done hidden>${A.linkBtn("nav.watch", "#live", "", "play")}${A.linkBtn("nav.statistics", "#statistics", "primary", "chart")}
                ${A.linkBtn("nav.tournaments", "#tournaments")}${A.linkBtn("nav.queues", "#queues")}
                ${A.btn("sim.more", "sim-more")}</div>
            ${A.simulation ? "" : '<a href="?club=sim#settings/tools">' + tr("sim.open") + "</a>"}
        </form>`,
            { icon: "people" }
        );
    };
    A.bindCommunity = (root) => {
        const form = root.querySelector("#community");
        if (!form) return;
        const el = (s) => form.querySelector(s),
            f = form.elements,
            keys = ["players", "games", "days", "cups", "queues", "size"];
        const active = A.players().filter((p) => !p.archived);
        for (const k of ["active", "mix"]) f.source.querySelector('[value="' + k + '"]').disabled = !active.length;
        let main = null;
        const list = el("[data-list]");
        const chosen = () => main?.filter((p, i) => list.children[i].firstElementChild.checked) || [];
        async function loadMain() {
            main = [];
            el("[data-list]").textContent = A.t("roster.loading");
            try {
                main = A.simulation ? await A.mainClubPlayers() : active;
                el("[data-list]").innerHTML =
                    main
                        .map((p) => `<label class="toggle"><input type="checkbox" checked>${A.escape(p.name)}</label>`)
                        .join("") || A.txt("roster.empty");
                f.allCopies.checked = !!main.length;
            } catch {
                el("[data-list]").textContent = A.t("roster.failed");
            }
            update();
        }
        A.bindEngineFields(form);
        const opts = () => ({
            ...Object.fromEntries(keys.map((k) => [k, Number(f[k].value)])),
            live: f.live.checked || f.method.value === "realTime",
            fresh: f.method.value !== "library",
            source: f.source.value,
            liveOnly: f.method.value === "realTime",
            forever: f.forever.checked,
            format: f.format.value,
            fast: f.method.value === "quickPlay",
            nick: f.nick.value,
            power: f.power.value,
            calendar: f.calendar.value,
            fromHour: +f.fromHour.value,
            toHour: +f.toHour.value,
            tempo: f.method.value === "quickPlay" ? "depth3" : f.tempo.value,
            prefix: f.nick.value === "prefix" ? f.namePrefix.value.trim() : "",
            randomLook: f.randomLook?.checked,
        });
        function config() {
            const o = opts();
            if (["new", "mix"].includes(o.source)) {
                o.category = f.group.value;
                if (o.nick === "names") {
                    o.names = f.nickList.value
                        .split(/\r?\n/)
                        .map((x) => x.trim())
                        .filter(Boolean);
                    if (o.names.length !== o.players || o.names.some((n) => n.length > 48)) A.fail("bulk.namesError");
                    const used = new Set(A.store.data.players.map((p) => p.name.toLowerCase()));
                    for (const n of o.names) {
                        if (used.has(n.toLowerCase())) A.fail("bulk.duplicateName");
                        used.add(n.toLowerCase());
                    }
                }
            }
            if (o.fresh && f.spread.value !== "one") {
                const weights = A.ratedArenas.map((id, i) =>
                    f.spread.value === "customMix"
                        ? +f["weight" + id].value
                        : f.spread.value === "popular"
                          ? [1, 2, 3, 2, 1, 1][i]
                          : 1
                );
                o.rotation = A.ratedArenas.filter((id, i) => weights[i]);
                if (!o.rotation.length) A.fail("dist.invalid");
                o.weights = Object.fromEntries(A.ratedArenas.map((id, i) => [id, weights[i]]));
            }
            if (o.source === "copy") {
                o.copies = chosen();
                if (o.copies.length < 2) A.fail("sim.pick");
                o.players = o.copies.length;
            } else if (o.source === "active") o.players = active.length;
            else if (o.source === "mix") o.players += active.length;
            if (o.players > 1024 || o.players < 2 * o.queues || (o.cups && o.size > o.players)) A.fail("sim.bounds");
            if (o.liveOnly) o.days = 1;
            if (o.liveOnly && o.forever) o.games = o.cups * A.cupCount(o.size, o.format) + o.queues;
            if (!o.liveOnly && o.calendar === "hours" && o.fromHour >= o.toHour) A.fail("sim.hourError");
            const mode = f.pairMode.value,
                maximum = mode === "standard" ? 250 : mode === "customGap" ? +f.gap.value : 100;
            o.matchmaking = { target50: mode === "target", initial: maximum, maximum };
            if (o.liveOnly && o.rotation) o.tempo = "depth4";
            if (o.fresh && ["mix", "new"].includes(o.source)) {
                o.growth = f.growth.value;
                o.startXP = +f.startXP.value;
                o.randomTemper = f.randomTemper.checked;
                o.style = f.playstyle.value;
                if (o.style === "weighted") {
                    o.mix = A.simStyles.map((_, i) => +f["mix" + i].value);
                    if (!o.mix.some(Boolean)) A.fail("dist.invalid");
                }
                o.distribution = A.distribution(form, A.engineFromForm(form, A.defaults.engine));
                if (o.tempo === "depth80" && o.distribution.engine.searchMode === "clock") A.fail("sim.manualLimit");
            }
            return o;
        }
        function show(field, active) {
            field.disabled = !active;
            field.closest("label").hidden = !active;
        }
        function update() {
            const { games, days, cups, queues, size, fresh, source } = opts();
            const create = source === "new" || source === "mix",
                copy = source === "copy";
            const old = source === "active" || source === "mix" ? active.length : 0;
            const copies = copy ? chosen() : [];
            const count = copy ? copies.length : create ? Number(f.players.value) : 0;
            const players = count + old;
            const live = f.method.value === "realTime";
            show(f.players, create);
            show(f.nick, create);
            show(f.nickList, create && f.nick.value === "names");
            show(f.namePrefix, create && f.nick.value === "prefix");
            show(f.spread, fresh);
            show(f.forever, live);
            show(f.days, !live);
            show(f.games, !(live && f.forever.checked));
            show(f.calendar, !live);
            show(f.live, !live);
            show(f.power, !live && fresh);
            show(f.tempo, f.method.value === "fresh" || (live && f.spread.value === "one"));
            show(f.format, !!cups);
            el("[data-weights]").hidden = !fresh || f.spread.value !== "customMix";
            for (const id of A.ratedArenas) f["weight" + id].disabled = el("[data-weights]").hidden;
            el("[data-copy]").hidden = !copy;
            if (copy && !main) loadMain();
            if (copy && main.length) {
                f.allCopies.checked = count === main.length;
                f.allCopies.indeterminate = count > 0 && count < main.length;
            }
            el("[data-create]").hidden = el("[data-create]").disabled = !create;
            el("[data-personal]").hidden = el("[data-personal]").disabled = !fresh;
            el("[data-source-hint]").textContent =
                A.t("roster." + source + "Hint", { count: active.length }) + " " + (fresh ? "" : A.t("sim.custom"));
            el("[data-strength-help]").textContent = A.t("guide." + f.strengthType.value);
            show(f.size, !!cups);
            show(f.fromHour, !live && f.calendar.value === "hours");
            show(f.toHour, !live && f.calendar.value === "hours");
            show(f.gap, f.pairMode.value === "customGap");
            el("[data-target]").hidden = f.pairMode.value !== "target";
            el("[data-fresh]").disabled = el("[data-fresh]").hidden = !fresh || (live && f.spread.value !== "one");
            if (f.playstyle) {
                const box = el("[data-style-mix]");
                box.hidden = f.playstyle.value !== "weighted";
                box.querySelectorAll("input").forEach((x) => (x.disabled = box.hidden));
            }
            el("[data-method]").textContent = A.t(
                "sim." +
                    { realTime: "liveHint", quickPlay: "quickHint", fresh: "freshHint", library: "fastHint" }[
                        f.method.value
                    ]
            );
            const cost =
                games * (fresh ? { eco: 550, standard: 2600, full: 18000 }[A.store.data.settings.detail] : 215) +
                players * 260 +
                cups * size * 130;
            const strength = f.strengthType.value;
            const rows = [
                ["roster.existing", old],
                [copy ? "roster.copied" : "roster.count", count],
                ["roster.total", players],
            ];
            if (create && fresh)
                rows.push([
                    "bulk.strength",
                    A.t("dist." + strength) +
                        (["elo", "skill", "bell"].includes(strength)
                            ? " · " + f.lowestSkill.value + "–" + f.highestSkill.value
                            : strength === "fixed"
                              ? " · " + A.strength(A.engineFromForm(form, A.defaults.engine))
                              : ""),
                ]);
            const fixtures = cups * A.cupCount(size, f.format.value);
            const { matches, queues: existing, tournaments, players: all } = A.store.data;
            const free = 50000 - matches.length,
                minGames = fixtures + queues;
            el("[data-capacity]").textContent = A.t("sim.free", {
                n: A.num(Math.max(0, free)),
                used: A.num(matches.length),
            });
            const requested = live && f.forever.checked ? minGames : games;
            rows.push(
                ["stats.games", live && f.forever.checked ? "∞" : games],
                ["roster.fixtures", fixtures],
                ["nav.tournaments", cups],
                ["nav.queues", queues],
                ["sim.method", A.t("sim." + f.method.value)],
                ["roster.space", A.num(cost / 1048576, 2) + " MiB"]
            );
            const minimum = Math.max(2 * queues, cups ? size : 0);
            const incompatible =
                !fresh &&
                (copy ? copies : create && !old ? [] : active).some((p) => !A.librarySide(p, p.personality.preset));
            const warning =
                create &&
                f.nick.value === "names" &&
                f.nickList.value.split(/\r?\n/).filter((s) => s.trim()).length !== count
                    ? A.t("sim.nameCount", { n: count })
                    : requested > free
                      ? A.t("sim.free", { n: A.num(Math.max(0, free)), used: A.num(matches.length) })
                      : requested < minGames
                        ? A.t("sim.minimum", { n: A.num(minGames) })
                        : queues + existing.length > A.maxQueues
                          ? A.t("sim.queueCap", { n: A.maxQueues - existing.length })
                          : cups + tournaments.length > 1000
                            ? A.t("sim.cupCap", { n: 1000 - tournaments.length })
                            : all.length + count > 4000
                              ? A.t("sim.playerCap", { n: 4000 - all.length })
                              : fresh &&
                                  f.spread.value === "customMix" &&
                                  !A.ratedArenas.some((id) => +f["weight" + id].value)
                                ? A.t("dist.invalid")
                                : incompatible
                                  ? A.t("roster.incompatible")
                                  : players > 1024
                                    ? A.t("roster.cap")
                                    : players < minimum
                                      ? A.t("roster.need", { count: minimum })
                                      : "";
            el("[data-estimate]").innerHTML = A.detailList(
                rows.filter(([k, v]) => v !== 0 && !(live && k === "roster.space"))
            );

            const error = el("[data-warning]");
            error.textContent = warning;
            error.hidden = !warning;
            f.games.setAttribute("aria-describedby", "plan-warning");
            f.games.setAttribute("aria-invalid", String(requested > free || requested < minGames));
            el('[data-action="sim-fit"]').hidden = !(requested > free || requested < minGames) || minGames > free;
            el('[data-action="sim-fit"]').onclick = () => {
                f.games.value = Math.min(free, Math.max(minGames, games));
                f.scenario.value = "manual";
                update();
            };
            el('[type="submit"]').disabled = !!warning;
        }
        function apply() {
            const values = scenarios[f.scenario.value];
            if (values) keys.forEach((k, i) => (f[k].value = values[i]));
            else el("[data-plan-settings]").open = true;
            if (f.scenario.value === "maximum") f.games.value = Math.max(1, 50000 - A.store.data.matches.length);
            update();
        }
        function render() {
            const job = A.generatorJob,
                pending = A.store.data.pending,
                state = job || pending;
            const done = !!message && !state;
            el("fieldset").hidden = !!state || done;
            el("fieldset").disabled = !!state || done;
            el("[data-working]").hidden = !state;
            el("[data-running]").hidden = !job;
            el("[data-paused]").hidden = !!job;
            el("[data-done]").hidden = !done;
            const status = el("[data-progress]");
            status.textContent = message;
            A.formError(form, failure);
            if (!state) return;
            const n = state.done,
                max = state.options.games,
                saved = pending?.done ?? 0;
            const bar = el("progress");
            bar.max = max;
            bar.value = n;
            const options = state.options;
            const fixtures = A.cupCount(options.size, options.format);
            const ordinary = max - fixtures * options.cups;
            let completed = 0;
            while (
                completed < options.cups &&
                n >= Math.round((ordinary * (completed + 1)) / (options.cups + 1)) + (completed + 1) * fixtures
            )
                completed++;
            el("[data-events]").textContent = options.cups
                ? A.t("nav.tournaments") + " · " + completed + " / " + options.cups
                : "";
            status.textContent = A.t("sim.progress", {
                n: A.num(n),
                max: A.num(max),
                saved: A.num(saved),
                pct: A.percent(n / max),
            });
            const rate = job ? ((n - job.start) * 1000) / Math.max(1, performance.now() - job.clock) : 0;
            const remaining = Math.ceil((max - n) / rate);
            const eta = rate
                ? Math.floor(remaining / 3600) +
                  "h " +
                  Math.floor((remaining / 60) % 60) +
                  "m " +
                  (remaining % 60) +
                  "s"
                : "…";
            const bytes =
                job && saved > job.start ? ((disk() - job.bytes) * (max - job.start)) / (saved - job.start) : 0;
            el("[data-speed]").textContent = !job
                ? A.t("sim.paused")
                : n === max || A.pauseRequested
                  ? A.t("sim.saving")
                  : A.t("sim.speed", {
                        rate: A.num(rate, 2),
                        workers: state.options.fresh ? job.workers : "SIM",
                        eta,
                        size: bytes > 0 ? A.num(bytes / 1048576, 2) : "…",
                    });
        }
        const prefKey = "SzachArena.plan." + A.simulation;
        const preferences = [
            ...keys,
            "method",
            "scenario",
            "nick",
            "power",
            "tempo",
            "format",
            "spread",
            "calendar",
            "pairMode",
            "gap",
            "fromHour",
            "toHour",
            ...A.ratedArenas.map((id) => "weight" + id),
        ];
        form.addEventListener(
            "invalid",
            (e) => {
                for (let parent = e.target.parentElement; parent && parent !== form; parent = parent.parentElement)
                    if (parent.tagName === "DETAILS") parent.open = true;
            },
            true
        );
        form.oninput = (e) => {
            failure = "";
            A.formError(form, null);
            if (e.target === f.nickList)
                f.players.value = f.nickList.value.split(/\r?\n/).filter((s) => s.trim()).length;
            if (e.target === f.allCopies)
                for (const input of form.querySelectorAll("[data-list] input")) input.checked = f.allCopies.checked;
            if (e.target === f.scenario) {
                if (["quick", "activeClub", "largeClub", "bigArena", "maximum"].includes(f.scenario.value)) {
                    f.source.value = "new";
                    f.randomLook.checked = true;
                    if (f.method.value === "fresh") f.method.value = "quickPlay";
                }
                return apply();
            }
            if (keys.includes(e.target.name)) f.scenario.value = "manual";
            update();
        };
        form.onsubmit = (e) => {
            e.preventDefault();
            if (A.generatorJob || el("fieldset").hidden) return;
            try {
                const plan = config();
                try {
                    localStorage.setItem(
                        prefKey,
                        JSON.stringify(Object.fromEntries(preferences.map((k) => [k, f[k].value])))
                    );
                } catch {}
                run(plan);
            } catch (error) {
                A.formError(form, A.errorText(error));
            }
        };
        A.onAction(form, async (action) => {
            try {
                if (action === "sim-reset") {
                    try {
                        localStorage.removeItem(prefKey);
                    } catch {}
                    form.reset();
                    f.scenario.value = active.length ? "day" : "start";
                    f.source.value = active.length ? "active" : "new";
                    f.strengthType.dispatchEvent(new Event("change", { bubbles: true }));
                    apply();
                }
                if (action === "sim-more") {
                    message = "";
                    A.refreshRoute();
                }
                if (action === "sim-pause") {
                    A.pauseRequested = true;
                    render();
                }
                if (action === "sim-stop") A.generatorJob?.controller.abort();
                if (action === "sim-resume") run(null);
                if (["sim-keep", "sim-discard"].includes(action)) {
                    const discard = action === "sim-discard";
                    if (discard && !(await A.confirm("sim.confirm"))) return;
                    await A.finishCommunity(discard);
                    failure = message = "";
                    A.refreshRoute();
                }
            } catch (error) {
                A.formError(form, A.errorText(error));
            }
        });
        apply();
        try {
            const saved = JSON.parse(localStorage.getItem(prefKey));
            for (const k of preferences)
                if (typeof saved?.[k] === "string" && !(k === "nick" && ["prefix", "names"].includes(saved[k]))) {
                    const field = f[k],
                        before = field.value;
                    field.value = saved[k];
                    if (!field.value || !field.validity.valid) field.value = before;
                }
            update();
        } catch {}
        render();
        return {
            destroy: changed.on(render),
            update() {
                update();
                render();
            },
        };
    };
})(Arena);
