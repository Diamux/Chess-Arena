(function (A) {
    "use strict";
    const tr = A.label;
    const eventFormat = event => A.t("tournament.format." + event.format);
    const eventPhase = (event, progress) => A.t("tournament.phase." + (progress.complete ? "finished" : event.phase));
    const eventLink = event => `<a href="${A.route("tournaments", event.id)}">${A.escape(event.name)}</a>`;
    const pair = fixture => [fixture.white,fixture.black].map(s=>A.dot(s)+A.escape(s.name));
    const countLabel = (done, total) => total === null ? A.num(done) : A.num(done) + " / " + (total === Infinity ? "∞" : A.num(total));
    const formatOptions = selected => A.tournamentFormats.map(id =>
        A.keyOption(id, "tournament.format." + id, selected)).join("");
    const seriesName = length => A.t("tournament.seriesLabel", { length: A.num(length) });
    const seriesFields = () => Object.entries(A.defaults.series).map(([stage, length]) =>
        A.field("tournament.series." + stage, `<select name="series-${stage}">${A.seriesLengths.map(value =>
            A.option(value, seriesName(value), length)).join("")}</select>`)).join("");
    const splitHint = (split, participants) => "prize.split." + (split === "podium" && participants === 2 ? "two" : split);
    const prizeOptions = (splits, group) => `<optgroup label="${A.txt(group)}" data-group-label="${group}">${splits.map(split =>
        A.keyOption(split, "prize.option." + split, "professional")).join("")}</optgroup>`;
    const prizeBudgetMarkup = budget => `<div class="metrics prize-budget">${A.prizeComponents.map(key =>
        A.metric("prize.part." + key, A.num(budget[key]))).join("")}</div>`;

    function legacyPrizeRows(rows, prize) {
        const byPlace = new Map();
        for (const row of rows) {
            if (!byPlace.has(row.place)) byPlace.set(row.place, []);
            byPlace.get(row.place).push(row);
        }
        return [...byPlace.values()].map(group => {
            const first = group[0];
            const perPlayer = group.every(row => row.earnings === first.earnings);
            const players = group.map(row => {
                const link = A.profileLink(row.side.name, row.side.playerId);
                return prize && !perPlayer ? link + " (" + A.num(row.earnings) + ")" : link;
            }).join(", ");
            let credits = "";
            if (prize) {
                if (!perPlayer) credits = A.txt("prize.groupTotal", { amount: A.num(group.reduce((sum, row) => sum + row.earnings, 0)) });
                else credits = group.length > 1 ? A.txt("prize.each", { amount: A.num(first.earnings) }) : A.num(first.earnings);
            }
            return [A.placementLabel(first.place, first.lastPlace), players, ...(prize ? [credits] : [])];
        });
    }
    function prizeTable(event, progress, budget) {
        const rows = A.tournamentPlacements(event, progress);
        const headers = ["rating.place", "common.player", ...(event.prize ? ["prize.earnings"] : [])];
        if (!budget) return A.table(headers, legacyPrizeRows(rows, event.prize));
        const components = A.prizeComponents.filter(key => budget[key]);
        const detailed = components.length > 1;
        const showRate = A.prizePresets[event.prize.split][2] > 0;
        const result = rows.map((row, index) => {
            const placement = A.placementLabel(row.place, row.lastPlace);
            const rate = row.score === null ? A.txt("common.na") : A.percent(row.score / 1000);
            const details = [
                ...(showRate ? [["prize.score", rate]] : []),
                ...(detailed ? components.map(key => ["prize.part." + key, A.num(row.breakdown[key])]) : [])
            ];
            const mobile = details.length ? `<details class="prize-mobile-detail"><summary>${tr("prize.details")}</summary>
                <dl>${details.map(([key, value]) => `<dt>${tr(key)}</dt><dd>${value}</dd>`).join("")}</dl></details>` : "";
            return [
                rows[index - 1]?.place === row.place ? `<span class="sr-only">${placement}</span>` : placement,
                A.profileLink(row.side.name, row.side.playerId) + mobile,
                `<strong class="prize-total">${A.num(row.earnings)}</strong>`,
                ...details.map(([, value]) => value)
            ];
        });
        return A.table([...headers, ...(showRate ? ["prize.score"] : []),
            ...(detailed ? components.map(key => "prize.part." + key) : [])], result, "prize-table");
    }

    function wizard(root) {
        const picked = A.pendingTournamentPlayers;
        A.pendingTournamentPlayers = null;
        const eligible = () => A.players().filter(player => !player.archived);
        const selected = new Set(picked || eligible().slice(0, 6).map(player => player.id));
        const settings = A.store.data.settings;
        const arenaId = A.ratedArenas.includes(settings.arena) ? settings.arena : "blitz";
        const parallel = A.autoTableLimit();
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("tournament.new")}</h1>
            ${A.linkBtn("nav.tournaments", "#tournaments", "", "archive")}</header>
            <form class="stack" id="tournament-form">
                ${A.panel("tournament.options", `<div class="stack">
                    ${A.field("tournament.name", `<input name="name" maxlength="64" required
                        value="${A.txt("tournament.autoName", { number: A.store.data.tournaments.length + 1 })}">`)}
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
                </div>`, { icon: "cog" })}
                <details class="info"><summary>${tr("club.admission")}</summary><div class="details-body stack">
                    <div class="form-grid three">
                    ${A.field("club.template", '<select name="tier">'+["Open","Amateur","Challenger","Professional","Masters","Grandmasters","Elite"].map(x=>A.option(x,x,"Open")).join("")+'</select>')}
                    ${A.numberField("capacity","club.capacity",Math.max(128,selected.size),2,1024)}
                    ${A.field("club.seed", '<select name="seeding">'+["classic","near","qualified","random"].map(x=>A.keyOption(x,"club.seed."+x,"classic")).join("")+'</select>')}
                    </div>
                    ${A.toggle("requireEntry","club.admit",false)}
                    <div class="form-grid three" data-criteria hidden>
                    ${A.field("club.arena", '<select name="rankArena">'+A.arenaOptions(arenaId,false)+'</select>')}
                    ${Object.entries({min:5000,max:5000,games:1000000,top:4000,wins:100,skill:20}).map(([key,max])=>A.numberField("q"+key,"club."+key,0,0,max)).join("")}
                    ${A.toggle("established","club.established",false)}
                    <p class="subtle">${tr("club.zero")}</p></div>
                    <p class="subtle" data-limits></p>
                </div></details>
                <details class="info" data-prizes><summary>${tr("prize.title")}</summary>
                <fieldset class="fieldset stack" data-prize-options><legend>${tr("prize.title")}</legend>
                    <div class="form-grid two">
                        ${A.numberField("prizePool", "prize.poolField", 0, 0, A.maxPrizePool)}
                        ${A.field("prize.distribution", `<select name="prizeSplit">${prizeOptions(Object.keys(A.prizePresets), "prize.group.new")}
                            ${prizeOptions(A.prizeSplits.filter(split => !A.own(A.prizePresets, split)), "prize.group.classic")}</select>`)}
                    </div>
                    <div data-paid>${A.field("club.paid",'<select name="paid">'+[8,16,32,64].map(n=>A.option(n,n,16)).join("")+'</select>')}</div>
                    <div data-weights hidden>${A.field("club.weights",'<input name="weights" value="60 30 10" maxlength="255">')}</div>
                    <p class="subtle" data-prize-hint></p>
                    <div class="stack" data-prize-preview hidden></div>
                </fieldset></details>
                ${A.panel("tournament.roster", `<div class="stack">
                    <div class="actions">
                        ${A.btn("tournament.selectAll", "select-all", "small")}
                        ${A.btn("club.best","best","small")}${A.btn("club.draw","draw","small")}
                        ${A.btn("tournament.selectNone", "select-none", "small")}
                        ${A.linkBtn("bulk.title", "#creator/bulk", "small", "add")}
                    </div>
                    <div class="form-grid two">${A.field("common.search",'<input type="search" name="find">')}
                    ${A.toggle("rejected","club.rejected",false)}</div>
                    <p data-screen role="status"></p><div class="roster-picks" data-picks></div><div data-pager></div>
                    <p class="note" data-compact hidden>${tr("club.compact")}</p>
                    <p class="subtle" data-count></p>
                </div>`, { icon: "people" })}
                <p class="inline-error" data-error role="alert" hidden></p>
                <div class="actions"><button type="submit" class="btn primary">${A.icon("play")}${tr("tournament.start")}</button>
                    ${A.linkBtn("common.cancel", "#tournaments")}</div>
            </form>`;
        const form = A.query(root, "form"), fields = form.elements;
        const panel = A.query(form, "[data-picks]");
        const seriesOptions = A.query(form, "[data-series-options]"), prizeFieldset = A.query(form, "[data-prize-options]");
        const preview = A.query(form, "[data-prize-preview]");
        let submitting = false;
        function syncControl(keep) {
            const controls = A.arenas[fields.arena.value].controls;
            const preferred = keep || fields.tempo.value || settings.tempo;
            fields.tempo.innerHTML = controls.map(control =>
                A.option(control.id, A.controlLabel(control), preferred)).join("");
        }
        let page = 0, accepted = [];
        const limit = () => Math.min(A.rosterLimit(fields.format.value), Number(fields.capacity.value) || 2);
        const rules = () => !fields.requireEntry.checked ? null : {
            arena: fields.rankArena.value, established: fields.established.checked,
            ...Object.fromEntries(["min","max","games","top","wins","skill"].map(key=>[key,Number(fields["q"+key].value)]))
        };
        const payout = () => A.checkedPayout({ pool:Number(fields.prizePool.value), split:fields.prizeSplit.value,
            paid:Number(fields.paid.value), weights:fields.weights.value.trim().split(/[ ,]+/).map(Number) },selected.size);
        function syncRoster() {
            const cap = A.rosterLimit(fields.format.value);
            fields.seeding.disabled = ["round-robin","cycle"].includes(fields.format.value);
            for (const field of A.list(form, "[data-criteria] input, [data-criteria] select")) field.disabled = !fields.requireEntry.checked;
            fields.capacity.max = cap;
            if (Number(fields.capacity.value)>cap) fields.capacity.value = cap;
            A.query(form,"[data-criteria]").hidden = !fields.requireEntry.checked;
            A.query(form,"[data-limits]").textContent = A.t("club.limit",{limit:cap});
            const rows = A.screenRoster(eligible(),rules(),A.store.ratings.pools,fields.arena.value);
            accepted = rows.filter(r=>!r.reason);
            const known = new Set(accepted.map(r=>r.player.id));
            for (const id of selected) if (!known.has(id)) selected.delete(id);
            if (selected.size > limit()) {
                const keep = accepted.filter(r=>selected.has(r.player.id)).slice(0,limit());
                selected.clear();
                keep.forEach(r=>selected.add(r.player.id));
            }
            const query = fields.find.value.toLowerCase().trim();
            const pager = A.paginate(rows.filter(r=>Boolean(r.reason)===fields.rejected.checked &&
                r.player.name.toLowerCase().includes(query)), page, 48);
            page = pager.active;
            panel.innerHTML = pager.rows.map(({player,reason,snapshot}) => `<label class="roster-pick">
                <input type="checkbox" name="entrant" value="${A.escape(player.id)}"${reason ? " disabled data-excluded" : selected.has(player.id) ? " checked" : ""}>
                ${A.avatar(player.avatar,22,player.color)}
                <span><strong>${A.escape(player.name)}</strong><small>${snapshot.elo ?? "–"} Elo · ${reason ? A.txt("club."+reason) : A.escape(A.styleName(player.personality.preset))}</small></span>
            </label>`).join("") || A.empty("empty.filter");
            const nav = A.query(form,"[data-pager]");
            nav.innerHTML = pager.html;
            pager.enable(nav);
            A.query(form,"[data-screen]").textContent = A.t("club.screen",{all:rows.length,pass:accepted.length,
                fail:rows.length-accepted.length,reserve:Math.max(0,accepted.length-limit())});
        }
        function update() {
            const format = fields.format.value, roundRobin = format === "round-robin", swiss = A.hasSwissRounds(format);
            A.query(form, "[data-legs]").hidden = !roundRobin;
            fields.legs.disabled = !roundRobin;
            const count = selected.size;
            A.query(form,"[data-compact]").hidden = count <= 32 || A.store.data.settings.detail==="full";
            seriesOptions.hidden = seriesOptions.disabled = !A.hasBracket(format);
            prizeFieldset.parentElement.hidden = prizeFieldset.disabled = format === "cycle";
            const pool = Number(fields.prizePool.value), split = fields.prizeSplit.value;
            fields.prizeSplit.disabled = !pool;
            A.query(form,"[data-paid]").hidden = !pool || split !== "professional";
            A.query(form,"[data-weights]").hidden = !pool || split !== "custom";
            fields.weights.setCustomValidity("");
            if (pool && split === "custom" && count >= 2 && !prizeFieldset.disabled) {
                try { payout(); } catch { fields.weights.setCustomValidity(A.t("club.badSplit")); }
            }
            const needsMore = !prizeFieldset.disabled && pool > 0 && pool < A.minimumPrizePool(split, count);
            const error = needsMore ? A.t("prize.minimumAll", { count: A.num(count) }) : "";
            fields.prizePool.setCustomValidity(error);
            A.query(form, "[data-prize-hint]").textContent = error || A.t(pool ? splitHint(split, count) : "prize.optional");
            preview.hidden = prizeFieldset.disabled || !pool || count < 2 || !fields.prizePool.validity.valid || !fields.weights.validity.valid;
            if (!preview.hidden) {
                const budget = A.prizeBudget({ pool, split }, count);
                let markup;
                if (budget) {
                    markup = prizeBudgetMarkup(budget) + `<p class="subtle">${A.txt("prize.minimumPerPlayer", {
                        amount: A.num(Math.floor(budget.participation / count))
                    })}</p>`;
                } else {
                    const awards = A.prizesByPlace(payout(), count);
                    markup = `<p class="subtle">${A.txt("prize.allPreview", {
                        first: A.num(awards[0]), last: A.num(awards[count - 1] ?? 0)
                    })}</p><details><summary>${tr("club.preview")}</summary><p>${awards.map((v,i)=>"#"+(i+1)+" · "+A.num(v)).join(" / ")}</p></details>`;
                }
                if (preview.innerHTML !== markup) preview.innerHTML = markup;
            }
            fields.rounds.disabled = !swiss;
            A.query(form, "[data-swiss-rounds]").hidden = !swiss;
            fields.rounds.max = String(A.swissRoundLimit(count));
            if (Number(fields.rounds.value) > Number(fields.rounds.max)) fields.rounds.value = fields.rounds.max;
            const games = roundRobin ? count * (count - 1) / 2 * Number(fields.legs.value) :
                swiss ? Math.floor(count / 2) * Number(fields.rounds.value) : null;
            A.query(form, "[data-count]").textContent = A.t(games || format === "cycle" ? "tournament.preview" : "tournament.playersPreview", {
                players: A.num(count), games: games === null ? "∞" : A.num(games)
            });
            A.query(form, "[data-format-hint]").textContent = A.t("tournament.hint." + format) +
                (format === "single-elimination" && count >= 4 ? " " + A.t("tournament.bronzeHint") : "");
            A.query(form, "[type=submit]").disabled = submitting || count < (format === "swiss-playoff" ? 4 : 2);
            for (const input of A.list(panel, "input")) input.disabled = input.hasAttribute("data-excluded") || count >= limit() && !input.checked;
            const estimate = games ?? (format === "cycle" ? Infinity : Math.max(0,count-1)*(format==="double-elimination"?2:1));
            if (Number.isFinite(estimate)) A.query(form,"[data-count]").textContent += " · " +
                A.t("club.estimate",{games:A.num(estimate),size:A.num(estimate*0.025,1)});
            fields.qmax.setCustomValidity(fields.requireEntry.checked && +fields.qmax.value && +fields.qmax.value < +fields.qmin.value ? A.t("club.rangeError") : "");
        }
        form.addEventListener("change", event => {
            const field = event.target;
            if (field.name === "entrant") {
                if (field.checked && selected.size < limit()) selected.add(field.value);
                else selected.delete(field.value);
            }
            if (field.name === "arena") { syncControl(); fields.rankArena.value = fields.arena.value; }
            if (field.name === "tier") {
                const [min,games,capacity] = [[0,0,128],[0,5,64],[1600,10,64],[1900,20,32],[2200,30,16],[2400,50,16],[0,50,8]][field.selectedIndex];
                fields.requireEntry.checked = field.selectedIndex > 0;
                fields.qmin.value = min; fields.qgames.value = games; fields.capacity.value = capacity;
                fields.qtop.value = field.selectedIndex === 6 ? 8 : 0;
                fields.qmax.value = fields.qskill.value = fields.qwins.value = 0;
                fields.established.checked = games >= 10;
            }
            if (field.name !== "entrant") { page = 0; syncRoster(); }
            update();
        });
        form.addEventListener("input", e => {
            if (e.target.name === "find") { page = 0; syncRoster(); }
            update();
        });
        A.onAction(form, action => {
            if (action === "previous" || action === "next") page += action === "next" ? 1 : -1;
            else if (["select-all","select-none","best","draw"].includes(action)) {
                selected.clear();
                const pool = action === "draw" ? A.shuffleRoster([...accepted]) : action === "select-all" ?
                    accepted.filter(r=>r.player.name.toLowerCase().includes(fields.find.value.trim().toLowerCase())) : accepted;
                if (action !== "select-none") for (const row of pool.slice(0,limit())) selected.add(row.player.id);
            } else return;
            syncRoster();
            update();
        });
        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (submitting) return;
            submitting = true;
            update();
            A.formError(form, null);
            try {
                const arenaId = fields.arena.value;
                const tournament = await A.createTournament({
                    name: fields.name.value, arenaId, control: A.arenas[arenaId].controls.find(control => control.id === fields.tempo.value),
                    entry: rules(), seeding: fields.seeding.disabled ? "classic" : fields.seeding.value, ids: [...selected], format: fields.format.value, legs: Number(fields.legs.value), rounds: Number(fields.rounds.value),
                    series: seriesOptions.disabled ? null : Object.fromEntries(Object.keys(A.defaults.series).map(stage =>
                        [stage, Number(fields["series-" + stage].value)])),
                    prize: prizeFieldset.disabled || !Number(fields.prizePool.value) ? null :
                        payout(),
                    parallel: Number(fields.parallel.value), rated: fields.rated.checked
                });
                location.hash = A.route("tournaments", tournament.id);
            } catch (error) { A.formError(form, A.errorText(error)); }
            finally { submitting = false; update(); }
        });
        syncControl();
        syncRoster();
        update();
        return {
            language() { syncControl(); syncRoster(); update(); },
            store(reason) { if (["import", "external", "players", "match"].includes(reason)) { syncRoster(); update(); } }
        };
    }

    function lobby(root) {
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${tr("nav.tournaments")}</h1>
            <div class="actions">${A.linkBtn("bulk.title", "#creator/bulk", "", "people")}
                ${A.linkBtn("nav.queues", "#queues", "", "play")}
                ${A.linkBtn("tournament.new", "#tournaments/new", "primary", "add")}</div></header>
            <p class="page-intro">${tr("tournament.intro")}</p>
            ${A.panel("nav.tournaments", '<div data-tournaments></div>', { icon: "cup", flush: true })}
            ${A.note("tournament.openTab")}`;
        const target = A.query(root, "[data-tournaments]");
        function render() {
            const list = [...A.store.data.tournaments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const rows = list.map(tournament => {
                const progress = A.tournamentProgress(tournament);
                return [eventLink(tournament), A.escape(eventFormat(tournament)), A.escape(A.arenaName(tournament.arenaId)),
                    countLabel(progress.results.size, progress.total), tournament.prize ? A.num(tournament.prize.pool) : "·",
                    A.escape(eventPhase(tournament, progress))];
            });
            target.innerHTML = rows.length ? A.table(["tournament.name", "tournament.format", "common.arena", "stats.games",
                "prize.poolColumn", "history.status"], rows)
                : A.empty("tournament.empty");
        }
        render();
        return { language: render, store(reason) {
            if (["tournament", "tournament-delete", "automation-stop", "import", "external", "match", "history", "reset"].includes(reason)) render();
        } };
    }

    const fixtureStage = A.fixtureStage;
    function roundMarkup(swiss, progress, live) {
        return swiss.rounds.map(round => {
            const rows = round.fixtures.map(fixture => {
                const match = progress.results.get(fixture.index), current = live.get(fixture.index);
                const status = match ? A.matchLink(match) + " · " + A.escape(match.result) : current?.live ?
                    A.linkBtn("live.watch", A.route("battle", current.record.id), "small", "play") : tr("tournament.fixture.queued");
                return [...pair(fixture), status];
            });
            if (round.bye) rows.push([A.profileLink(round.bye.name, round.bye.playerId), tr("tournament.bye"), "+1"]);
            return `<details class="info" data-swiss-round="${round.round}"><summary>${A.txt("tournament.roundLabel", {
                round: A.num(round.round)
            })}</summary><div class="details-body">${A.table(["common.white", "common.black", "history.result"], rows)}</div></details>`;
        }).join("");
    }
    function dashboard(root, id) {
        const initial = A.tournamentById(id);
        if (!initial) {
            root.innerHTML = `${A.empty("tournament.missing")}${A.linkBtn("nav.tournaments", "#tournaments")}`;
            return;
        }
        root.innerHTML = `<header class="page-title"><h1>${A.icon("cup")}${A.escape(initial.name)}</h1>
            <div class="actions">${initial.prize ? A.btn("prize.jump", "show-prizes", "", "cup") : ""}
                ${A.linkBtn("nav.watch", "#live", "", "play")} ${A.linkBtn("nav.tournaments", "#tournaments", "", "archive")}</div></header>
            <div class="tournament-progress stack">
                <div data-event-meta></div><div class="metrics" data-event-metrics></div>
                <p class="note" data-event-winner hidden></p>
                <p class="note warn" data-event-warning hidden></p>
                <div class="actions">
                    ${A.btn("tournament.pause", "tournament-pause")}${A.btn("tournament.resume", "tournament-resume", "primary", "play")}
                    ${A.btn("automation.emergencyStop", "stop-tournament", "danger")}
                    ${A.btn("club.archive","archive-event","","download")}
                    ${A.btn("tournament.delete", "delete-tournament", "danger")}
                </div>
            </div>
            <p class="inline-error" data-error role="alert" hidden></p>
            <nav class="lab-tabs" data-event-tabs>${Object.entries({
                overview:"lab.overview",table:"tournament.table",...(A.hasBracket(initial.format)?{bracket:"tournament.bracketTitle"}:{}),
                ...(A.hasSwissRounds(initial.format)?{swiss:"lab.rounds"}:{}),games:"stats.games",stats:"nav.statistics",prizes:"lab.prizes"
            }).map(([key,title])=>`<button type="button" class="btn small" data-action="event-tab" data-view="${key}">${tr(title)}</button>`).join("")}</nav>
            ${A.panel("nav.statistics",'<div data-event-report></div>',{id:"event-stats",icon:"chart"})}
            ${A.panel("tournament.bracketTitle", A.tournamentBracketControls(), { id: "event-bracket", icon: "cup" })}
            ${A.panel("tournament.swissTitle", '<div class="stack" data-event-swiss></div>', { id: "event-swiss", icon: "people" })}
            ${A.panel("prize.results", '<div class="stack" data-event-prizes></div>', { id: "event-prizes", icon: "cup" })}
            ${A.panel("tournament.readyGames", '<div data-event-queue></div>', { icon: "timer", flush: true })}
            ${A.panel("tournament.table", '<div data-tournament-table></div>', { icon: "cup", flush: true })}
            ${A.panel("stats.games", '<div data-event-results></div>', { icon: "archive", flush: true })}
            ${A.note("tournament.openTab")}`;
        const el = selector => A.query(root, selector);
        const bracketView = A.hasBracket(initial.format) ? A.mountTournamentBracket(el("#event-bracket")) : null;
        const prizePanel = el("#event-prizes"), prizeHeading = A.query(prizePanel, "h2");
        prizeHeading.tabIndex = -1;
        let busy = false, lastPrizes, page = 0, swissPage = -1, resultPage=0, tab="overview", cached;
        const sections = {
            overview:el("[data-event-queue]").closest(".panel"),table:el("[data-tournament-table]").closest(".panel"),
            bracket:el("#event-bracket"),swiss:el("#event-swiss"),games:el("[data-event-results]").closest(".panel"),
            stats:el("#event-stats"),prizes:prizePanel
        };
        el("[data-event-swiss]").addEventListener("change", e => {
            if (e.target.matches("[data-round-select]")) { swissPage = Number(e.target.value); render(); }
        });
        function render() {
            const event = A.tournamentById(id);
            if (!event) { location.hash = "#tournaments"; return; }
            const progress = A.tournamentProgress(event);
            for (const [k,panel] of Object.entries(sections)) panel.hidden = k!==tab;
            for (const button of A.list(root,"[data-view]")) {
                button.setAttribute("aria-pressed",button.dataset.view===tab);
                button.hidden=button.dataset.view==="prizes" && !event.prize && !progress.complete;
            }
            if (tab==="stats" && (cached?.progress!==progress || cached.lang!==A.i18n.language)) {
                cached={progress,lang:A.i18n.language,report:A.eventReport(event,progress,A.store.ratings.changes)};
                el("[data-event-report]").innerHTML=A.eventMarkup(cached.report);
            }
            const active = A.currentMatches().filter(match =>
                (match.live || match.saving) && match.record.event?.tournamentId === id);
            const byFixture = new Map(active.map(match => [match.record.event.fixture, match]));
            const phase = eventPhase(event, progress);
            const expanded=el("[data-event-meta] details")?.open;
            el("[data-event-meta]").innerHTML = `<div class="actions tournament-meta">
                <strong>${A.escape(eventFormat(event))} · ${A.escape(A.arenaName(event.arenaId))} ${A.escape(A.controlLabel(event.control))}</strong>
                <span class="badge${event.rated ? " gold" : ""}">${tr(event.rated ? "mode.rated" : "mode.friendly")}</span>
                <span class="tournament-state">${A.escape(phase)}</span>
                ${event.rated ? `<a href="${A.route("leaderboard", event.arenaId)}">${tr("nav.leaderboard")}</a>` : ""}
            </div>`;
            if (event.entry) {
                const meta = el("[data-event-meta]");
                meta.insertAdjacentHTML("beforeend", `<details class="info" ${expanded?"open":""}><summary>${tr("club.admission")} · ${A.escape(A.arenaName(event.entry.arena))}</summary>
                    <div class="details-body">${Object.entries(event.entry).filter(([k,v])=>v && k!=="arena")
                        .map(([k,v])=>A.txt("club."+k)+(v===true?"":" "+A.num(v))).join(" · ")}
                    <div data-admission></div></div></details>`);
                const disclosure=A.query(meta,"details"), area=A.query(meta,"[data-admission]");
                const fill=()=>{
                    if (disclosure.open && !area.childElementCount) area.innerHTML=A.table(
                        ["common.player","rating.arenaElo","stats.games"],event.qualified.map(s=>[
                            A.profileLink(A.playerById(s.playerId)?.name || s.playerId,s.playerId),A.num(s.elo),A.num(s.games)]));
                };
                disclosure.ontoggle=fill;
                fill();
            }
            el("[data-event-metrics]").innerHTML =
                A.metric("tournament.done", countLabel(progress.results.size, progress.total)) +
                A.metric("tournament.running", A.num(active.filter(match => match.live).length)) +
                A.metric("tournament.round", fixtureStage(progress.nextFixture)) +
                A.metric("tournament.roster", A.num(event.roster.length));
            const winner = el("[data-event-winner]");
            winner.hidden = !progress.champion;
            if (progress.champion) winner.innerHTML = `${tr("tournament.winner")} <strong>${A.profileLink(progress.champion.name, progress.champion.playerId)}</strong>`;
            const warning = el("[data-event-warning]");
            warning.hidden = !event.pauseReason;
            warning.textContent = event.pauseReason ? A.t("tournament.pauseReason." + event.pauseReason) : "";
            const pause = el('[data-action="tournament-pause"]'), resume = el('[data-action="tournament-resume"]');
            const stop = el('[data-action="stop-tournament"]'), remove = el('[data-action="delete-tournament"]');
            pause.hidden = progress.complete || event.phase !== "running";
            resume.hidden = progress.complete || event.phase !== "paused";
            stop.hidden = progress.complete || event.phase === "finished" || event.pauseReason === "emergency";
            pause.disabled = resume.disabled = stop.disabled = remove.disabled = busy;
            if (tab==="prizes") {
            const prizes = el("[data-event-prizes]");
            const budget = A.prizeBudget(event.prize, event.roster.length);
            prizePanel.hidden = !event.prize && !progress.complete;
            const prizeMarkup = (event.prize ? `<div class="prize-summary">
                ${A.metric("prize.poolColumn", A.num(event.prize.pool))}
                <div><strong>${tr("prize.option." + event.prize.split)}</strong>
                    <div class="subtle">${tr(splitHint(event.prize.split, event.roster.length))}</div></div></div>
                ${budget ? prizeBudgetMarkup(budget) : ""}
                ${progress.complete ? "" : `<p class="subtle">${tr("prize.pending")}</p>`}` : "") +
                (progress.complete ? prizeTable(event, progress, budget) : "");
            if (prizeMarkup !== lastPrizes) { lastPrizes = prizeMarkup; prizes.innerHTML = prizeMarkup; }
            }
            if (tab==="overview") {
            const queue = progress.waiting.map(fixture => {
                const live = byFixture.get(fixture.index), attempt = progress.attempts.get(fixture.index);
                const status = live ? (live.live ? "live" : "saving") :
                    attempt?.status === "interrupted" ? "retry" : "queued";
                const link = live ? A.linkBtn("nav.watch", A.route("battle", live.record.id), "small", "play") :
                    attempt ? A.linkBtn("history.replay", A.route("history", attempt.id), "small") : "";
                return [A.escape(fixtureStage(fixture)) + (fixture.tiebreak ? " · " + tr("tournament.tiebreak") : ""),
                    ...pair(fixture), A.txt("tournament.fixture." + status), link];
            });
            el("[data-event-queue]").innerHTML = queue.length ?
                A.table(["tournament.round", "common.white", "common.black", "history.status", "history.match"], queue) : A.empty("tournament.queueEmpty");
            }
            const swiss = el("[data-event-swiss]");
            if (tab==="bracket") bracketView?.show(progress.bracket, byFixture);
            if (tab==="swiss" && progress.swiss) {
                const opened = new Set(A.list(swiss, "details[open]").map(node => Number(node.dataset.swissRound)));
                const lastRound = Number(A.list(swiss, "details").at(-1)?.dataset.swissRound || 0);
                const rounds = progress.swiss.rounds;
                const paged = event.roster.length > 64;
                const pageRound = rounds[swissPage] || rounds.at(-1);
                swiss.innerHTML = paged ? A.field("tournament.round", '<select data-round-select>' +
                    rounds.map((r,i)=>A.option(i,A.num(r.round),pageRound.round-1)).join("") + '</select>') +
                    roundMarkup({ rounds:[pageRound] }, progress, byFixture) : roundMarkup(progress.swiss, progress, byFixture);
                for (const detail of A.list(swiss, "details")) {
                    const round = Number(detail.dataset.swissRound);
                    detail.open = paged || opened.has(round) || round > lastRound && round === progress.swiss.rounds.at(-1).round;
                }
            }
            if (tab==="table") {
            const official = new Map(A.tournamentPlacements(event,progress).map(r=>[r.side.playerId,r.place]));
            const knockout = progress.complete && A.hasBracket(event.format);
            const ordered = knockout ? A.tournamentTable(event,progress.results).sort((a,b)=>official.get(a.side.playerId)-official.get(b.side.playerId)) :
                progress.swiss?.standings || A.tournamentTable(event,progress.results);
            const pager = A.paginate(ordered,page,64);
            page = pager.active;
            const standings = pager.rows.map((entry, i) => [
                A.num(official.get(entry.side.playerId) || page*64 + i + 1), A.dot(entry.side)+A.profileLink(entry.side.name, entry.side.playerId), "<strong>" + A.num(entry.points, 1) + "</strong>",
                ...(progress.swiss && !knockout ? [A.num(entry.buchholz, 1), A.num(entry.byes)] : []),
                A.num(entry.games), A.num(entry.wins), A.num(entry.draws), A.num(entry.losses),
                event.rated ? A.escape(A.ratingText(A.arenaElo(event.arenaId, entry.side))) : "·"
            ]);
            el("[data-tournament-table]").innerHTML = A.table(["rating.place", "common.player", "tournament.points",
                ...(progress.swiss && !knockout ? ["tournament.buchholz", "tournament.byes"] : []),
                "stats.games", "stats.w", "stats.d", "stats.l", "rating.arenaElo"], standings) + pager.html;
            pager.enable(el("[data-tournament-table]"));
            }
            if (tab!=="games") return;
            const resultPager=A.paginate([...progress.results.entries()].sort(([, a], [, b]) => A.byFinish(b,a)),resultPage,32);
            resultPage=resultPager.active;
            const results = resultPager.rows.map(([ordinal, record]) => [
                A.escape(fixtureStage(progress.fixtures.get(ordinal))),
                A.matchLink(record), A.escape(record.result), A.escape(A.date(record.endedAt, true))
            ]);
            el("[data-event-results]").innerHTML = results.length ?
                A.table(["tournament.round", "history.match", "history.result", "common.date"], results)+resultPager.html : A.empty("empty.matches");
            resultPager.enable(el("[data-event-results]"));
        }
        A.onAction(root, async (action,node) => {
            if (action==="event-tab") {tab=node.dataset.view;render();return;}
            if (["event-xlsx","event-csv","event-html"].includes(action)) {
                node.disabled=true;
                try { await A.exportEvent(action,A.tournamentById(id),cached.report); }
                catch (error) { A.notice(A.errorText(error),"warn"); }
                finally { node.disabled=false; }
                return;
            }
            if (action === "previous" || action === "next") {
                if (tab==="games") resultPage+=action==="next"?1:-1;
                else page+=action==="next"?1:-1;
                render(); return;
            }
            if (action === "archive-event") {
                A.exportJSON("chess-arena-" + id + ".json", await A.store.backup(id), 0);
                return;
            }
            if (action === "show-prizes") {
                tab="prizes"; render();
                prizeHeading.focus({ preventScroll: true });
                prizePanel.scrollIntoView({ block: "start" });
                return;
            }
            if (!["tournament-pause", "tournament-resume", "stop-tournament", "delete-tournament"].includes(action) || busy) return;
            busy = true;
            render();
            try {
                if (action === "delete-tournament") {
                    if (!await A.confirm("tournament.confirmDelete")) return;
                    await A.store.deleteTournament(id);
                    A.notice("tournament.deleted");
                    if (root.isConnected) location.hash = "#tournaments";
                } else if (action === "stop-tournament") await A.store.emergencyStop("tournament", id);
                else await A.store.tournamentPhase(id, action === "tournament-pause" ? "paused" : "running");
                A.formError(root, null);
            } catch (error) { A.formError(root, A.errorText(error)); }
            finally { busy = false; if (root.isConnected) render(); }
        });
        render();
        return {
            language: render, active: render, engine: render,
            destroy() { bracketView?.destroy(); },
            store(reason) { if (["match", "tournament", "tournament-delete", "automation-stop", "external", "import", "history",
                "reset"].includes(reason)) render(); }
        };
    }
    A.pages.tournaments = (root, id) => id === "new" ? wizard(root) : id ? dashboard(root, id) : lobby(root);
})(Arena);
