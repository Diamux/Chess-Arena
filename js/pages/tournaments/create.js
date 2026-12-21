(function (A) {
    "use strict";
    const tr = A.label;
    const formatOptions = (selected) =>
        A.tournamentFormats.map((id) => A.keyOption(id, "tournament.format." + id, selected)).join("");
    const seriesName = (length) => A.t("tournament.seriesLabel", { length: A.num(length) });
    const seriesFields = () =>
        Object.entries(A.defaults.series)
            .map(([stage, length]) =>
                A.field(
                    "tournament.series." + stage,
                    `<select name="series-${stage}">${A.seriesLengths
                        .map((value) => A.option(value, seriesName(value), length))
                        .join("")}</select>`
                )
            )
            .join("");
    const prizeOptions = (splits, group) =>
        `<optgroup label="${A.txt(group)}" data-group-label="${group}">${splits
            .map((split) => A.keyOption(split, "prize.option." + split, "professional"))
            .join("")}</optgroup>`;
    A.tournamentWizard = function (root) {
        const picked = A.pendingTournamentPlayers;
        A.pendingTournamentPlayers = null;
        const eligible = () => A.players().filter((player) => !player.archived);
        const selected = new Set(
            picked ||
                eligible()
                    .slice(0, 6)
                    .map((player) => player.id)
        );
        const settings = A.store.data.settings;
        const arenaId = A.ratedArenas.includes(settings.arena) ? settings.arena : "blitz";
        const parallel = A.autoTableLimit();
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("tournament.new")}</h1>
            ${A.linkBtn("nav.tournaments", "#tournaments", "", "archive")}</header>
            <form class="stack" id="tournament-form">
                ${A.panel(
                    "tournament.options",
                    `<div class="stack">
                    ${A.field(
                        "tournament.name",
                        `<input name="name" maxlength="64" required
                        value="${A.txt("tournament.autoName", { number: A.store.data.tournaments.length + 1 })}">`
                    )}
                    <div class="form-grid three">
                        ${A.field("tournament.format", `<select name="format">${formatOptions(selected.size > 128 ? "swiss" : "round-robin")}</select>`)}
                        ${A.field("common.arena", `<select name="arena">${A.arenaOptions(arenaId, false)}</select>`)}
                        ${A.field("common.tempo", '<select name="tempo"></select>')}
                    </div>
                    <div class="form-grid three">
                        <div data-legs>${A.numberField("legs", "tournament.legs", 1, 1, 4)}</div>
                        <div data-swiss-rounds>${A.numberField("rounds", "tournament.swissRounds", 3, 1, 15)}</div>
                        ${A.numberField("parallel", "tournament.parallel", parallel, 1, parallel)}
                        ${A.toggle("rated", "tournament.rated", true)}
                    </div>
                    <p class="note" data-format-hint></p>
                    <fieldset class="fieldset stack" data-series-options><legend>${tr("tournament.series")}</legend>
                        <div class="form-grid three">${seriesFields()}</div>
                        <p class="subtle">${tr("tournament.seriesHint")}</p>
                    </fieldset>
                </div>`,
                    { icon: "cog" }
                )}
                <details class="info"><summary>${tr("club.admission")}</summary><div class="details-body stack">
                    <div class="form-grid three">
                    ${A.field("club.template", '<select name="tier">' + ["Open", "Amateur", "Challenger", "Professional", "Masters", "Grandmasters", "Elite"].map((x) => A.option(x, x, "Open")).join("") + "</select>")}
                    ${A.numberField("capacity", "club.capacity", Math.max(128, selected.size), 2, 1024)}
                    ${A.field("club.seed", '<select name="seeding">' + ["classic", "near", "qualified", "random"].map((x) => A.keyOption(x, "club.seed." + x, "classic")).join("") + "</select>")}
                    </div>
                    ${A.toggle("requireEntry", "club.admit", false)}
                    <div class="form-grid three" data-criteria hidden>
                    ${A.field("club.arena", '<select name="rankArena">' + A.arenaOptions(arenaId, false) + "</select>")}
                    ${Object.entries({ min: 5000, max: 5000, games: 1000000, top: 4000, wins: 100, skill: 20 })
                        .map(([key, max]) => A.numberField("q" + key, "club." + key, 0, 0, max))
                        .join("")}
                    ${A.toggle("established", "club.established", false)}
                    <p class="subtle">${tr("club.zero")}</p></div>
                    <p class="subtle" data-limits></p>
                </div></details>
                <details class="info" data-prizes><summary>${tr("prize.title")}</summary>
                <fieldset class="fieldset stack" data-prize-options><legend>${tr("prize.title")}</legend>
                    <div class="form-grid two">
                        ${A.numberField("prizePool", "prize.poolField", 0, 0, A.maxPrizePool)}
                        ${A.field(
                            "prize.distribution",
                            `<select name="prizeSplit">${prizeOptions(Object.keys(A.prizePresets), "prize.group.new")}
                            ${prizeOptions(
                                A.prizeSplits.filter((split) => !A.own(A.prizePresets, split)),
                                "prize.group.classic"
                            )}</select>`
                        )}
                    </div>
                    <div data-paid>${A.field("club.paid", '<select name="paid">' + [8, 16, 32, 64].map((n) => A.option(n, n, 16)).join("") + "</select>")}</div>
                    <div data-weights hidden>${A.field("club.weights", '<input name="weights" value="60 30 10" maxlength="255">')}</div>
                    <p class="subtle" data-prize-hint></p>
                    <div class="stack" data-prize-preview hidden></div>
                </fieldset></details>
                ${A.panel(
                    "tournament.roster",
                    `<div class="stack">
                    <div class="actions">
                        ${A.btn("tournament.selectAll", "select-all", "small")}
                        ${A.btn("club.best", "best", "small")}${A.btn("club.draw", "draw", "small")}
                        ${A.btn("tournament.selectNone", "select-none", "small")}
                        ${A.linkBtn("bulk.title", "#creator/bulk", "small", "add")}
                    </div>
                    <div class="form-grid two">${A.field("common.search", '<input type="search" name="find">')}
                    ${A.toggle("rejected", "club.rejected", false)}</div>
                    <p data-screen role="status"></p><div class="roster-picks" data-picks></div><div data-pager></div>
                    <p class="note" data-compact hidden>${tr("club.compact")}</p>
                    <p class="subtle" data-count></p>
                </div>`,
                    { icon: "people" }
                )}
                <p class="inline-error" data-error role="alert" hidden></p>
                <div class="actions"><button type="submit" class="btn primary">${A.icon("play")}${tr("tournament.start")}</button>
                    ${A.linkBtn("common.cancel", "#tournaments")}</div>
            </form>`;
        const form = A.query(root, "form"),
            fields = form.elements;
        const panel = A.query(form, "[data-picks]");
        const seriesOptions = A.query(form, "[data-series-options]"),
            prizeFieldset = A.query(form, "[data-prize-options]");
        const preview = A.query(form, "[data-prize-preview]");
        let submitting = false;
        function syncControl(keep) {
            const controls = A.arenas[fields.arena.value].controls;
            const preferred = keep || fields.tempo.value || settings.tempo;
            fields.tempo.innerHTML = controls
                .map((control) => A.option(control.id, A.controlLabel(control), preferred))
                .join("");
        }
        let page = 0,
            accepted = [];
        const limit = () => Math.min(A.rosterLimit(fields.format.value), Number(fields.capacity.value) || 2);
        const rules = () =>
            !fields.requireEntry.checked
                ? null
                : {
                      arena: fields.rankArena.value,
                      established: fields.established.checked,
                      ...Object.fromEntries(
                          ["min", "max", "games", "top", "wins", "skill"].map((key) => [
                              key,
                              Number(fields["q" + key].value),
                          ])
                      ),
                  };
        const payout = () =>
            A.checkedPayout(
                {
                    pool: Number(fields.prizePool.value),
                    split: fields.prizeSplit.value,
                    paid: Number(fields.paid.value),
                    weights: fields.weights.value.trim().split(/[ ,]+/).map(Number),
                },
                selected.size
            );
        function syncRoster() {
            const cap = A.rosterLimit(fields.format.value);
            fields.seeding.disabled = ["round-robin", "cycle"].includes(fields.format.value);
            for (const field of A.list(form, "[data-criteria] input, [data-criteria] select"))
                field.disabled = !fields.requireEntry.checked;
            fields.capacity.max = cap;
            if (Number(fields.capacity.value) > cap) fields.capacity.value = cap;
            A.query(form, "[data-criteria]").hidden = !fields.requireEntry.checked;
            A.query(form, "[data-limits]").textContent = A.t("club.limit", { limit: cap });
            const rows = A.screenRoster(eligible(), rules(), A.store.ratings.pools, fields.arena.value);
            accepted = rows.filter((r) => !r.reason);
            const known = new Set(accepted.map((r) => r.player.id));
            for (const id of selected) if (!known.has(id)) selected.delete(id);
            if (selected.size > limit()) {
                const keep = accepted.filter((r) => selected.has(r.player.id)).slice(0, limit());
                selected.clear();
                keep.forEach((r) => selected.add(r.player.id));
            }
            const query = fields.find.value.toLowerCase().trim();
            const pager = A.paginate(
                rows.filter(
                    (r) => Boolean(r.reason) === fields.rejected.checked && r.player.name.toLowerCase().includes(query)
                ),
                page,
                48
            );
            page = pager.active;
            panel.innerHTML =
                pager.rows
                    .map(
                        ({ player, reason, snapshot }) => `<label class="roster-pick">
                <input type="checkbox" name="entrant" value="${A.escape(player.id)}"${reason ? " disabled data-excluded" : selected.has(player.id) ? " checked" : ""}>
                ${A.avatar(player.avatar, 22, player.color)}
                <span><strong>${A.escape(player.name)}</strong><small>${snapshot.elo ?? "–"} Elo · ${reason ? A.txt("club." + reason) : A.escape(A.styleLabel(player.personality))}</small></span>
            </label>`
                    )
                    .join("") || A.empty("empty.filter");
            const nav = A.query(form, "[data-pager]");
            nav.innerHTML = pager.html;
            pager.enable(nav);
            A.query(form, "[data-screen]").textContent = A.t("club.screen", {
                all: rows.length,
                pass: accepted.length,
                fail: rows.length - accepted.length,
                reserve: Math.max(0, accepted.length - limit()),
            });
        }
        function update() {
            const format = fields.format.value,
                roundRobin = format === "round-robin",
                swiss = A.hasSwissRounds(format);
            A.query(form, "[data-legs]").hidden = !roundRobin;
            fields.legs.disabled = !roundRobin;
            const count = selected.size;
            A.query(form, "[data-compact]").hidden = count <= 32 || A.store.data.settings.detail === "full";
            seriesOptions.hidden = seriesOptions.disabled = !A.hasBracket(format);
            prizeFieldset.parentElement.hidden = prizeFieldset.disabled = format === "cycle";
            const pool = Number(fields.prizePool.value),
                split = fields.prizeSplit.value;
            fields.prizeSplit.disabled = !pool;
            A.query(form, "[data-paid]").hidden = !pool || split !== "professional";
            A.query(form, "[data-weights]").hidden = !pool || split !== "custom";
            fields.weights.setCustomValidity("");
            if (pool && split === "custom" && count >= 2 && !prizeFieldset.disabled) {
                try {
                    payout();
                } catch {
                    fields.weights.setCustomValidity(A.t("club.badSplit"));
                }
            }
            const needsMore = !prizeFieldset.disabled && pool > 0 && pool < A.minimumPrizePool(split, count);
            const error = needsMore ? A.t("prize.minimumAll", { count: A.num(count) }) : "";
            fields.prizePool.setCustomValidity(error);
            A.query(form, "[data-prize-hint]").textContent =
                error || A.t(pool ? A.prizeSplitHint(split, count) : "prize.optional");
            preview.hidden =
                prizeFieldset.disabled ||
                !pool ||
                count < 2 ||
                !fields.prizePool.validity.valid ||
                !fields.weights.validity.valid;
            if (!preview.hidden) {
                const budget = A.prizeBudget({ pool, split }, count);
                let markup;
                if (budget) {
                    markup =
                        A.prizeBudgetMarkup(budget) +
                        `<p class="subtle">${A.txt("prize.minimumPerPlayer", {
                            amount: A.num(Math.floor(budget.participation / count)),
                        })}</p>`;
                } else {
                    const awards = A.prizesByPlace(payout(), count);
                    markup = `<p class="subtle">${A.txt("prize.allPreview", {
                        first: A.num(awards[0]),
                        last: A.num(awards[count - 1] ?? 0),
                    })}</p><details><summary>${tr("club.preview")}</summary><p>${awards.map((v, i) => "#" + (i + 1) + " · " + A.num(v)).join(" / ")}</p></details>`;
                }
                if (preview.innerHTML !== markup) preview.innerHTML = markup;
            }
            fields.rounds.disabled = !swiss;
            A.query(form, "[data-swiss-rounds]").hidden = !swiss;
            fields.rounds.max = String(A.swissRoundLimit(count));
            if (Number(fields.rounds.value) > Number(fields.rounds.max)) fields.rounds.value = fields.rounds.max;
            const games = roundRobin
                ? ((count * (count - 1)) / 2) * Number(fields.legs.value)
                : swiss
                  ? Math.floor(count / 2) * Number(fields.rounds.value)
                  : null;
            A.query(form, "[data-count]").textContent = A.t(
                games || format === "cycle" ? "tournament.preview" : "tournament.playersPreview",
                {
                    players: A.num(count),
                    games: games === null ? "∞" : A.num(games),
                }
            );
            A.query(form, "[data-format-hint]").textContent =
                A.t("tournament.hint." + format) +
                (format === "single-elimination" && count >= 4 ? " " + A.t("tournament.bronzeHint") : "");
            A.query(form, "[type=submit]").disabled = submitting || count < (format === "swiss-playoff" ? 4 : 2);
            for (const input of A.list(panel, "input"))
                input.disabled = input.hasAttribute("data-excluded") || (count >= limit() && !input.checked);
            const estimate =
                games ??
                (format === "cycle" ? Infinity : Math.max(0, count - 1) * (format === "double-elimination" ? 2 : 1));
            if (Number.isFinite(estimate))
                A.query(form, "[data-count]").textContent +=
                    " · " + A.t("club.estimate", { games: A.num(estimate), size: A.num(estimate * 0.025, 1) });
            fields.qmax.setCustomValidity(
                fields.requireEntry.checked && +fields.qmax.value && +fields.qmax.value < +fields.qmin.value
                    ? A.t("club.rangeError")
                    : ""
            );
        }
        form.addEventListener("change", (event) => {
            const field = event.target;
            if (field.name === "entrant") {
                if (field.checked && selected.size < limit()) selected.add(field.value);
                else selected.delete(field.value);
            }
            if (field.name === "arena") {
                syncControl();
                fields.rankArena.value = fields.arena.value;
            }
            if (field.name === "tier") {
                const [min, games, capacity] = [
                    [0, 0, 128],
                    [0, 5, 64],
                    [1600, 10, 64],
                    [1900, 20, 32],
                    [2200, 30, 16],
                    [2400, 50, 16],
                    [0, 50, 8],
                ][field.selectedIndex];
                fields.requireEntry.checked = field.selectedIndex > 0;
                fields.qmin.value = min;
                fields.qgames.value = games;
                fields.capacity.value = capacity;
                fields.qtop.value = field.selectedIndex === 6 ? 8 : 0;
                fields.qmax.value = fields.qskill.value = fields.qwins.value = 0;
                fields.established.checked = games >= 10;
            }
            if (field.name !== "entrant") {
                page = 0;
                syncRoster();
            }
            update();
        });
        form.addEventListener("input", (e) => {
            if (e.target.name === "find") {
                page = 0;
                syncRoster();
            }
            update();
        });
        A.onAction(form, (action) => {
            if (action === "previous" || action === "next") page += action === "next" ? 1 : -1;
            else if (["select-all", "select-none", "best", "draw"].includes(action)) {
                selected.clear();
                const pool =
                    action === "draw"
                        ? A.shuffleRoster([...accepted])
                        : action === "select-all"
                          ? accepted.filter((r) =>
                                r.player.name.toLowerCase().includes(fields.find.value.trim().toLowerCase())
                            )
                          : accepted;
                if (action !== "select-none") for (const row of pool.slice(0, limit())) selected.add(row.player.id);
            } else return;
            syncRoster();
            update();
        });
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (submitting) return;
            submitting = true;
            update();
            A.formError(form, null);
            try {
                const arenaId = fields.arena.value;
                const tournament = await A.createTournament({
                    name: fields.name.value,
                    arenaId,
                    control: A.arenas[arenaId].controls.find((control) => control.id === fields.tempo.value),
                    entry: rules(),
                    seeding: fields.seeding.disabled ? "classic" : fields.seeding.value,
                    ids: [...selected],
                    format: fields.format.value,
                    legs: Number(fields.legs.value),
                    rounds: Number(fields.rounds.value),
                    series: seriesOptions.disabled
                        ? null
                        : Object.fromEntries(
                              Object.keys(A.defaults.series).map((stage) => [
                                  stage,
                                  Number(fields["series-" + stage].value),
                              ])
                          ),
                    prize: prizeFieldset.disabled || !Number(fields.prizePool.value) ? null : payout(),
                    parallel: Number(fields.parallel.value),
                    rated: fields.rated.checked,
                });
                location.hash = A.route("tournaments", tournament.id);
            } catch (error) {
                A.formError(form, A.errorText(error));
            } finally {
                submitting = false;
                update();
            }
        });
        syncControl();
        syncRoster();
        update();
        return {
            language() {
                syncControl();
                syncRoster();
                update();
            },
            store(reason) {
                if (["import", "external", "players", "match"].includes(reason)) {
                    syncRoster();
                    update();
                }
            },
        };
    };
})(Arena);
