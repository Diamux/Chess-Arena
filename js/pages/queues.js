(function (A) {
    "use strict";
    const tr = A.label;
    const queueLink = (id) => A.route("queues", id);
    const timerMs = 1500;
    const countGames = (id, games = A.liveMatches()) => games.filter((match) => A.queueIdFor(match.record) === id);
    const statusText = (queue) =>
        A.autoplayStatus(queue) + (queue.goal ? " · " + A.num(A.queuePlayed(queue)) + " / " + A.num(queue.goal) : "");
    const toggleLabel = (queue) => (queue.enabled ? "queue.pause" : "queue.start");
    const controlText = A.queueModeLabel;
    const helpLinks = () =>
        `<div class="actions">${A.linkBtn("nav.live", "#live", "", "play")}${A.linkBtn("nav.tournaments", "#tournaments", "", "cup")}</div>`;
    const stopButton = () => A.btn("automation.emergencyStop", "stop-queue", "small danger");

    function list(root) {
        root.innerHTML = `<header class="page-title"><h1>${A.icon("people")}${tr("nav.queues")}</h1>
            ${A.linkBtn("queue.new", "#queues/new", "primary", "add")}</header>
            <p class="page-intro">${tr("queue.intro")}</p>
            ${helpLinks()}
            <p class="inline-error" data-error role="alert" hidden></p>
            <div class="queue-grid" data-queue-list></div><div data-queue-empty></div>`;
        const el = (selector) => A.query(root, selector);
        let pending = null;
        function counts() {
            const games = A.liveMatches();
            for (const card of A.list(root, "[data-queue]")) {
                const queue = A.queueById(card.dataset.queue);
                if (!queue) continue;
                const count = countGames(queue.id, games).length;
                const limit = Math.min(A.autoTableLimit(), queue.parallel);
                const label = A.t("live.counter", { count: A.num(count), max: A.num(limit) });
                const state = statusText(queue);
                const field = A.query(card, "[data-queue-status]");
                if (field.textContent !== state) field.textContent = state;
                A.query(card, "[data-queue-tables]").textContent = label;
                const stop = A.query(card, '[data-action="stop-queue"]');
                stop.hidden = queue.pauseReason === "emergency";
                stop.disabled = Boolean(pending);
                A.query(card, '[data-action="toggle-queue"]').disabled =
                    Boolean(pending) ||
                    (!queue.enabled && (A.engineStatus !== "ready" || A.autoplayPlayers(queue).length < 2));
            }
        }
        function render() {
            const queues = A.store.data.queues;
            el("[data-queue-list]").innerHTML = queues
                .map(
                    (queue) => `<article class="queue-card" data-queue="${queue.id}">
                <h2><a href="${queueLink(queue.id)}">${A.escape(A.queueName(queue))}</a></h2>
                <div>${A.escape(controlText(queue))} · ${tr(queue.rated ? "mode.rated" : "mode.friendly")} · ${tr(queue.matchmaking?.target50 ? "target.on" : "target.off")}</div>
                <p class="subtle" data-queue-status></p><strong data-queue-tables></strong>
                <div class="actions">${A.btn(toggleLabel(queue), "toggle-queue", queue.enabled ? "" : "primary", queue.enabled ? "pause" : "play")}
                    ${stopButton()}
                    ${A.linkBtn("queue.details", queueLink(queue.id), "", "cog")}</div>
            </article>`
                )
                .join("");
            el("[data-queue-empty]").innerHTML = queues.length
                ? ""
                : `<div class="stack">${A.empty("queue.empty")}
                ${A.linkBtn("bulk.title", "#creator/bulk", "", "people")}</div>`;
            counts();
        }
        A.onAction(root, async (action, node) => {
            if (!["toggle-queue", "stop-queue"].includes(action) || pending) return;
            const id = node.closest("[data-queue]").dataset.queue,
                queue = A.queueById(id);
            if (!queue) return;
            pending = id;
            counts();
            try {
                if (action === "stop-queue") await A.store.emergencyStop("queues", id);
                else await A.store.toggleQueue(id, !queue.enabled);
                A.formError(root, null);
            } catch (error) {
                A.formError(root, A.errorText(error));
            } finally {
                pending = null;
                counts();
                const button = el(`[data-queue="${id}"] [data-action="toggle-queue"]`);
                if (root.isConnected) button?.focus({ preventScroll: true });
            }
        });
        const timer = setInterval(counts, timerMs);
        render();
        return {
            destroy: () => clearInterval(timer),
            engine: counts,
            active: counts,
            language: render,
            store(reason) {
                if (["queues", "automation-stop", "players", "import", "history", "reset", "external"].includes(reason))
                    render();
            },
        };
    }

    function editor(root, original) {
        const picked = A.pendingQueuePlayers;
        A.pendingQueuePlayers = null;
        const config = original || {
            ...A.defaults.queue,
            id: A.id(),
            playerIds: picked || null,
            parallel: A.autoTableLimit(),
            rotation: A.leagueArenas,
        };
        const options = { ...A.matchDefaults, ...config.matchmaking };
        const profiles = {
            standard: {},
            ranked: { initial: 25, maximum: 100 },
            target: { target50: true, maximum: 100 },
            casual: { initial: 150, maximum: 500 },
            random: { byElo: false, random: true, avoid: false, balance: false, newcomers: false, expand: false },
        };
        const preset =
            Object.keys(profiles).find((k) => A.same({ ...A.matchDefaults, ...profiles[k] }, options)) || "custom";
        const option = (key) =>
            typeof options[key] === "boolean"
                ? A.toggle("mm" + key, "club." + key, options[key])
                : A.numberField("mm" + key, "club." + key, options[key], 0, 3000);
        const selected = new Set(config.playerIds || []);
        const rotation = new Set(config.rotation.length ? config.rotation : A.leagueArenas);
        const title = original ? A.escape(A.queueName(original)) : tr("queue.new");
        const name = original
            ? A.queueName(original)
            : A.t("queue.nameDefault", { number: A.num(A.store.data.queues.length + 1) });
        root.innerHTML = `<header class="page-title"><h1>${A.icon("people")}${title}</h1>
            ${A.linkBtn("nav.queues", "#queues", "", "people")}</header>
            ${
                original
                    ? `<section class="autoplay-bar"><p data-current-queue role="status"></p>
                <div class="actions">${A.btn("queue.pause", "pause-queue", "small")}${stopButton()}
                    ${A.btn("queue.delete", "delete-queue", "small danger")}</div></section>`
                    : ""
            }
            <form class="stack" id="queue-form">
                ${A.panel(
                    "autoplay.options",
                    `<div class="stack">
                    ${A.field("queue.name", `<input name="name" maxlength="64" value="${A.escape(name)}" required>`)}
                    ${A.field(
                        "queue.mode",
                        `<select name="rotationMode">
                        ${A.keyOption("mix", "queue.mixed", config.rotation.length ? "mix" : "fixed")}
                        ${A.keyOption("fixed", "queue.fixed", config.rotation.length ? "mix" : "fixed")}</select>`
                    )}
                    <fieldset class="arena-picks" data-arena-mix><legend>${tr("queue.mixArenas")}</legend>
                        ${A.ratedArenas
                            .map(
                                (arena) => `<label class="toggle"><input type="checkbox" name="rotateArena"
                            value="${arena}"${rotation.has(arena) ? " checked" : ""}>${A.escape(A.arenaName(arena))}</label>`
                            )
                            .join("")}
                    </fieldset>
                    <div class="form-grid two" data-fixed-tempo>
                        ${A.field("common.arena", `<select name="arena">${A.arenaOptions(config.arenaId, false)}</select>`)}
                        ${A.field("common.tempo", '<select name="tempo"></select>')}
                    </div>
                    <div class="form-grid three">
                        ${A.numberField("parallel", "tournament.parallel", config.parallel, 1, A.maxTables - 1)}
                        ${A.field(
                            "tournament.roster",
                            `<select name="roster">
                            ${A.keyOption("all", "autoplay.allPlayers", config.playerIds ? "selected" : "all")}
                            ${A.keyOption("selected", "autoplay.selected", config.playerIds ? "selected" : "all")}</select>`
                        )}
                        ${A.toggle("rated", "tournament.rated", config.rated)}
                    </div>
                    <div class="stack" data-roster-box>
                        ${A.field("common.search", '<input name="find" type="search" data-placeholder="player.find">')}
                        <div class="roster-picks" data-roster></div><small data-remaining></small>
                    </div>
                    ${A.field("club.pairs", `<select name="profile">${[...Object.keys(profiles), "custom"].map((k) => A.keyOption(k, "profile." + k, preset)).join("")}</select>`)}
                    <details class="info" data-pairs ${preset === "custom" ? "open" : ""}><summary>${tr("ui.rules")} <small data-range></small></summary>
                        <div class="details-body stack">
                            <div class="form-grid two">${option("byElo")}${option("expand")}</div>
                            <div class="form-grid two" data-range-fields>${option("initial")}${option("maximum")}</div>
                            <p class="subtle" data-steps>${tr("club.steps")}</p>
                            <div class="form-grid two">${["avoid", "balance", "random", "target50"].map(option).join("")}</div>
                            <p class="subtle" data-target>${tr("target.help")}</p>
                        </div>
                    </details>
                    <details class="info"><summary>${tr("ui.advanced")}</summary><div class="details-body form-grid two">
                        ${A.numberField("rest", "autoplay.rest", config.rest, 0, 120)}
                        ${option("newcomers")}
                    </div></details>
                    <p class="subtle" data-queue-count></p>
                </div>`,
                    { icon: "cog" }
                )}
                <p class="inline-error" data-error role="alert" hidden></p>
                <div class="actions"><button class="btn primary" type="submit" value="start">${tr("queue.saveAndStart")}</button>
                    <button class="btn" type="submit" value="save">${tr("common.save")}</button></div>
            </form>
            ${
                original
                    ? `<div class="live-grid" data-queue-games></div>
                ${A.panel("queue.arenaResults", "<div data-queue-results></div>", { icon: "chart", flush: true })}
                <details class="info" data-queue-presence><summary>${tr("autoplay.rosterStatus")}</summary>
                    <div class="details-body" data-queue-players></div></details>`
                    : ""
            }`;
        const el = (selector) => A.query(root, selector);
        const form = el("form"),
            fields = form.elements,
            roster = el("[data-roster]");
        const gameGrid = el("[data-queue-games]"),
            tables = gameGrid && A.mountLiveTables(gameGrid);
        const presence = el("[data-queue-presence]");
        let saving = false,
            managing = false,
            eligible = [],
            lastPresence = "",
            lastResults = "";
        function showRoster() {
            const lookup = fields.find.value.trim().toLocaleLowerCase(A.i18n.locale);
            const filtered = fields.roster.value === "selected";
            const players = !filtered
                ? []
                : eligible.filter((player) => player.name.toLocaleLowerCase(A.i18n.locale).includes(lookup));
            roster.innerHTML = players.length
                ? players
                      .slice(0, 60)
                      .map(
                          (player) => `<label class="roster-pick">
                <input type="checkbox" name="entrant" value="${player.id}"${selected.has(player.id) ? " checked" : ""}>
                ${A.avatar(player.avatar, 22, player.color)}<span>${A.escape(player.name)}</span></label>`
                      )
                      .join("")
                : A.empty("empty.filter");
            const remaining = el("[data-remaining]");
            remaining.hidden = players.length <= 60;
            if (!remaining.hidden)
                remaining.textContent = A.t("queue.searchMore", { count: A.num(players.length - 60) });
            A.localize(roster);
            updateForm();
        }
        function updateForm() {
            const targeting = fields.mmtarget50.checked;
            if (targeting) {
                fields.mmbyElo.checked = true;
                fields.mmrandom.checked = false;
            }
            fields.mmbyElo.disabled = fields.mmrandom.disabled = targeting;
            const elo = fields.mmbyElo.checked;
            const max = Math.min(+fields.mmmaximum.value, targeting ? 100 : 3000);
            const first = Math.min(+fields.mminitial.value, max);
            fields.mminitial.disabled = fields.mmmaximum.disabled = fields.mmexpand.disabled = !elo;
            el("[data-range-fields]").hidden = !elo;
            el("[data-target]").hidden = !targeting;
            el("[data-steps]").hidden = !elo || !fields.mmexpand.checked;
            el("[data-range]").textContent = elo
                ? "Elo ±" + first + (fields.mmexpand.checked && first < max ? " → ±" + max : "")
                : A.t("ui.noLimit");
            fields.mmmaximum.setCustomValidity(
                elo && +fields.mminitial.value > +fields.mmmaximum.value ? A.t("club.rangeError") : ""
            );
            const filter = fields.roster.value === "selected";
            const mix = fields.rotationMode.value === "mix";
            el("[data-arena-mix]").hidden = !mix;
            el("[data-fixed-tempo]").hidden = mix;
            el("[data-roster-box]").hidden = !filter;
            const count = filter ? eligible.filter((player) => selected.has(player.id)).length : eligible.length;
            const limit = Math.min(Math.floor(count / 2), Number(fields.parallel.value) || 0, A.autoTableLimit());
            el("[data-queue-count]").textContent = A.t("autoplay.capacity", {
                players: A.num(count),
                tables: A.num(limit),
            });
            const start = el('[value="start"]');
            start.disabled = saving || managing || count < 2 || A.engineStatus !== "ready" || (mix && !rotation.size);
            start.hidden = Boolean(original && A.queueById(config.id)?.enabled);
            el('[value="save"]').disabled = saving || managing || (mix && !rotation.size);
            for (const input of A.list(roster, "input"))
                input.disabled = selected.size >= A.maxBulkPlayers && !input.checked;
        }
        function loadRoster() {
            eligible = A.autoplayPlayers({ playerIds: null });
            if (A.engineStatus === "ready") {
                const ids = new Set(eligible.map((player) => player.id));
                for (const id of selected) if (!ids.has(id)) selected.delete(id);
            }
            showRoster();
        }
        function tempos(previous = fields.tempo.value || config.tempo) {
            fields.tempo.innerHTML = A.arenas[fields.arena.value].controls
                .map((control) => A.option(control.id, A.controlLabel(control), previous))
                .join("");
        }
        function status() {
            if (!original) return;
            const current = A.queueById(config.id);
            if (!current) {
                location.hash = "#queues";
                return;
            }
            const line = el("[data-current-queue]"),
                message = statusText(current);
            if (line.textContent !== message) line.textContent = message;
            el('[data-action="pause-queue"]').hidden = !current.enabled;
            el('[data-action="stop-queue"]').hidden = current.pauseReason === "emergency";
            for (const action of ["pause-queue", "stop-queue", "delete-queue"]) {
                el('[data-action="' + action + '"]').disabled = managing || saving;
            }
            tables.show(countGames(current.id));
            const results = A.table(
                ["common.arena", "stats.games", "queue.ratedGames", "queue.rankedBots"],
                A.queueArenaStats(current).map((row) => [
                    `<a href="${A.route("leaderboard", row.arenaId)}">${A.escape(A.arenaName(row.arenaId))}</a>`,
                    A.num(row.games),
                    A.num(row.ratedGames),
                    A.num(row.players.size),
                ])
            );
            if (results !== lastResults) {
                lastResults = results;
                el("[data-queue-results]").innerHTML = results;
            }
            if (!presence.open || document.hidden) return;
            const area = el("[data-queue-players]");
            const people = A.autoplayPresence(current).sort(
                (a, b) =>
                    Number(Boolean(b.game)) - Number(Boolean(a.game)) ||
                    a.player.name.localeCompare(b.player.name, A.i18n.locale)
            );
            const markup = people.length
                ? A.table(
                      ["common.player", "history.status"],
                      people
                          .slice(0, 24)
                          .map(({ player, game, state }) => [
                              A.profileLink(player.name, player.id),
                              game
                                  ? `<a href="${A.route("battle", game)}">${tr("autoplay.player.playing")}</a>`
                                  : tr("autoplay.player." + state),
                          ])
                  ) +
                  (people.length > 24
                      ? `<p class="table-note">${A.txt("autoplay.morePlayers", { count: A.num(people.length - 24) })}</p>`
                      : "")
                : A.empty("empty.players");
            if (lastPresence === markup) return;
            lastPresence = markup;
            area.innerHTML = markup;
        }
        form.addEventListener("change", (event) => {
            const { name: field, value, checked } = event.target;
            if (field === "profile") {
                if (value === "custom") el("[data-pairs]").open = true;
                else {
                    for (const [k, v] of Object.entries({ ...A.matchDefaults, ...profiles[value] })) {
                        fields["mm" + k][typeof v === "boolean" ? "checked" : "value"] = v;
                    }
                    el("[data-pairs]").open = false;
                }
            }
            if (field.startsWith("mm")) fields.profile.value = "custom";
            if (field === "arena") tempos();
            if (field === "rotateArena") {
                if (checked) rotation.add(value);
                else rotation.delete(value);
            }
            if (field === "roster") {
                showRoster();
                return;
            }
            if (field === "entrant") {
                if (checked) selected.add(value);
                else selected.delete(value);
            }
            updateForm();
        });
        form.addEventListener("input", (e) => {
            if (e.target.name.startsWith("mm")) updateForm();
        });
        fields.find.addEventListener("input", showRoster);
        presence?.addEventListener("toggle", status);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (saving || managing) return;
            saving = true;
            updateForm();
            status();
            A.formError(form, null);
            try {
                const selectedArenas = fields.rotationMode.value === "mix" ? [...rotation] : [];
                if (fields.rotationMode.value === "mix" && !selectedArenas.length) A.fail("queue.mixRequired");
                const queue = await A.store.saveQueue(
                    {
                        id: config.id,
                        name: fields.name.value,
                        arenaId: fields.arena.value,
                        goal: config.goal && A.queuePlayed(config) < config.goal ? config.goal : undefined,
                        weights: config.weights,
                        tempo: fields.tempo.value,
                        rated: fields.rated.checked,
                        rest: Number(fields.rest.value),
                        parallel: Number(fields.parallel.value),
                        matchmaking: Object.fromEntries(
                            Object.entries(options).map(([key, val]) => [
                                key,
                                typeof val === "boolean"
                                    ? fields["mm" + key].checked
                                    : Number(fields["mm" + key].value),
                            ])
                        ),
                        playerIds: fields.roster.value === "all" ? null : [...selected],
                        rotation: selectedArenas,
                    },
                    event.submitter?.value === "start",
                    Boolean(original)
                );
                if (!root.isConnected) return;
                if (original) el("h1").textContent = A.queueName(queue);
                else location.hash = queueLink(queue.id);
                A.notice("queue.saved");
            } catch (error) {
                A.formError(form, A.errorText(error));
            } finally {
                saving = false;
                updateForm();
                status();
            }
        });
        A.onAction(root, async (action) => {
            if (!["pause-queue", "stop-queue", "delete-queue"].includes(action) || saving || managing) return;
            managing = true;
            updateForm();
            status();
            try {
                if (action === "delete-queue") {
                    if (!(await A.confirm("queue.confirmDelete"))) return;
                    await A.store.deleteQueue(config.id);
                    A.notice("queue.deleted");
                    if (root.isConnected) location.hash = "#queues";
                } else if (action === "stop-queue") await A.store.emergencyStop("queues", config.id);
                else await A.store.toggleQueue(config.id, false);
                A.formError(form, null);
            } catch (error) {
                A.formError(form, A.errorText(error));
            } finally {
                managing = false;
                updateForm();
                if (root.isConnected) {
                    status();
                    if (action !== "delete-queue") el('[value="start"]').focus();
                }
            }
        });
        const timer = original && setInterval(status, timerMs);
        tempos();
        loadRoster();
        status();
        return {
            destroy() {
                clearInterval(timer);
                tables?.destroy();
            },
            engine: loadRoster,
            active: status,
            language() {
                tempos();
                showRoster();
                tables?.language();
                status();
            },
            store(reason) {
                if (["players", "external", "import", "reset"].includes(reason)) loadRoster();
                if (reason === "settings") tables?.redraw();
                if (["queues", "automation-stop", "history", "settings", "external"].includes(reason)) updateForm();
                status();
            },
        };
    }

    A.pages.queues = (root, id) => {
        if (!id) return list(root);
        const queue = A.queueById(id);
        if (queue || id === "new") return editor(root, queue);
        root.innerHTML = `${A.empty("queue.missing")}${A.linkBtn("nav.queues", "#queues")}`;
    };
})(Arena);
