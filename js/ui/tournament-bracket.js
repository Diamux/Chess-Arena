(function (A) {
    "use strict";
    const tr = A.label;
    const groups = ["winners", "losers", "final", "bronze"];
    const label = node => A.t("tournament.bracketCode", { group: A.t("tournament.bracket.short." + node.group),
        round: A.num(node.stage), number: A.num(node.number) });

    function contestant(slot, node, index) {
        const winner = Boolean(slot.side && node.winner === slot.side);
        const name = slot.side ? A.dot(slot.side)+A.profileLink(slot.side.name, slot.side.playerId) : "";
        const origin = slot.from && (!slot.ready || slot.side) ? `<button class="filter-link bracket-source" type="button" data-bracket-source="${slot.from.index}">
            ${A.txt(slot.drop ? "tournament.fromLoser" : "tournament.fromWinner", { match: label(slot.from) })}</button>` : "";
        return `<div class="bracket-player${winner ? " advanced" : ""}">
            <div class="bracket-person">${name}${winner ? A.icon("status") + '<span class="sr-only">' + tr("tournament.advance") + '</span>' : ""}
                ${origin || (!name ? tr("tournament.bye") : "")}</div>
            <strong class="bracket-score"${node.games.length ? " data-series-score" : ""}>${node.games.length ? A.num(node.points[index], 1) : "·"}</strong>
        </div>`;
    }

    function card(node, live) {
        const running = node.fixtures.map(fixture => live.get(fixture.index)).find(match => match?.live);
        const status = running ? "live" : node.done ? (node.games.length ? "done" : "bye") :
            node.fixtures.length ? "ready" : "waiting";
        const matches = node.games.map((game, i) => {
            const title = A.txt(node.fixtures[i].tiebreak ? "tournament.tiebreakResult" : "tournament.gameResult",
                { number: A.num(i + 1), result: game.result });
            return `<li><a href="${A.route("history", game.id)}" title="${A.escape(game.white.name + " / " + game.black.name)}">${title}</a></li>`;
        }).join("");
        return `<article class="bracket-match${running ? " current" : ""}" data-bracket-node="${node.index}" tabindex="-1"
            aria-label="${A.txt("tournament.bracket.series", { code: label(node) })}">
            <div class="bracket-caption"><strong>${A.escape(label(node))}</strong>
                <small class="badge" data-series-length>${A.txt("tournament.seriesLabel", { length: A.num(node.length) })}</small>
                <small class="bracket-state" data-state="${status}">${tr("tournament.bracket.state." + status)}</small></div>
            ${node.slots.map((slot, index) => contestant(slot, node, index)).join("")}
            ${matches || running || node.tie ? `<div class="bracket-actions">
                ${running ? A.linkBtn("live.watch", A.route("battle", running.record.id), "small", "play") : ""}
                ${matches ? `<details data-bracket-games><summary>${A.txt("tournament.bracket.games", { count: A.num(node.games.length) })}</summary>
                    <ol>${matches}</ol></details>` : ""}
                ${node.tie ? `<small>${tr("tournament.seedAdvance")}</small>` : ""}</div>` : ""}
        </article>`;
    }

    function stageHeading(group, round, stages) {
        if (group === "bronze") return A.t("tournament.bracket.bronze");
        if (round[0].championship) return A.t("tournament.grandFinal");
        if (group === "final") return A.t("tournament.finalReset");
        const stage = round[0].stage;
        if (group === "winners" && stage === stages.at(-1)) return A.t("tournament.bracket.upperFinal");
        if (group === "winners" && stage === stages.at(-1) - 1) return A.t("tournament.bracket.semifinal");
        return A.t("tournament.roundLabel", { round: A.num(stage) });
    }

    function markup(bracket, live, lazy) {
        return groups.map(group => {
            const nodes = bracket.nodes.filter(node => node.group === group && !node.skipped && (!node.done || node.winner));
            if (!nodes.length) return "";
            const stages = [...new Set(nodes.map(node => node.stage))];
            return `<div class="bracket-scroll" id="bracket-${group}" data-bracket-lane="${group}" role="region" tabindex="0"
                aria-label="${A.txt("tournament.bracket." + group)}">${stages.map(stage => {
                    const round = nodes.filter(node => node.stage === stage);
                    return `<section class="bracket-stage" data-bracket-stage="${stage}"><h3>${A.escape(stageHeading(group, round, stages))}</h3>
                        <div class="bracket-round-matches">${lazy ? "" : round.map(node => card(node, live)).join("")}</div></section>`;
                }).join("")}</div>`;
        }).join("");
    }

    A.tournamentBracketControls = () => `<div class="bracket-controls" data-bracket-controls hidden>
        <div class="bracket-toolbar">
            <div class="actions" data-bracket-groups role="group" data-aria="tournament.bracket.sections" hidden>
                ${groups.map(group => `<button type="button" class="btn small" data-bracket-group="${group}"
                    aria-pressed="false">${tr("tournament.bracket.nav." + group)}</button>`).join("")}
            </div>
            <label class="bracket-round-picker" data-bracket-round-picker hidden>${tr("tournament.round")}
                <select data-bracket-round></select></label>
        </div>
        <div class="bracket-scroll-controls" data-bracket-scroll-controls hidden>
            <button type="button" class="btn small bracket-arrow" data-bracket-step="-1" data-aria="tournament.bracket.left"
                data-title="tournament.bracket.left">${A.icon("back")}</button>
            <input type="range" min="0" max="100" value="0" data-bracket-position data-aria="tournament.bracket.scroll">
            <button type="button" class="btn small bracket-arrow" data-bracket-step="1" data-aria="tournament.bracket.right"
                data-title="tournament.bracket.right">${A.icon("forward")}</button>
        </div>
    </div><div data-event-bracket></div>`;

    A.mountTournamentBracket = panel => {
        const el = selector => A.query(panel, selector);
        const canvas = el("[data-event-bracket]"), controls = el("[data-bracket-controls]");
        const groupPicker = el("[data-bracket-groups]"), scrollControls = el("[data-bracket-scroll-controls]");
        const roundPicker = el("[data-bracket-round-picker]"), roundList = el("[data-bracket-round]");
        const buttons = A.list(groupPicker, "[data-bracket-group]"), range = el("[data-bracket-position]");
        const steps = A.list(scrollControls, "[data-bracket-step]");
        const positions = new Map(), rounds = new Map();
        let group = "winners", lastMarkup, lazy, current, games;
        const activeLane = () => A.query(canvas, "[data-bracket-lane]:not([hidden])");
        const scrollMax = lane => lane.scrollWidth - lane.clientWidth;
        function sync() {
            const lane = activeLane();
            const max = lane ? scrollMax(lane) : 0;
            scrollControls.hidden = max <= 1;
            controls.hidden = groupPicker.hidden && roundPicker.hidden && scrollControls.hidden;
            if (!lane || scrollControls.hidden) return;
            range.value = Math.round(lane.scrollLeft / max * 100);
            range.setAttribute("aria-controls", lane.id);
            steps[0].setAttribute("aria-disabled", String(lane.scrollLeft <= 1));
            steps[1].setAttribute("aria-disabled", String(max - lane.scrollLeft <= 1));
        }
        function rememberPosition() {
            const lane = activeLane();
            if (lane && !lane.hasAttribute("data-single-round")) positions.set(group, lane.scrollLeft);
        }
        function showRound() {
            const lane = activeLane();
            const stages = lane ? A.list(lane, "[data-bracket-stage]") : [];
            let round = rounds.get(group) || "";
            if (!stages.some(stage => stage.dataset.bracketStage === round)) round = "";
            if (lazy && !round) {
                round = stages[0]?.dataset.bracketStage;
                rounds.set(group,round);
            }
            roundPicker.hidden = stages.length < 2;
            if (lane) {
                if (!roundPicker.hidden) {
                    roundList.setAttribute("aria-controls", lane.id);
                    const choices = (lazy ? "" : A.option("", A.t("tournament.bracket.allRounds"), round)) + stages.map(stage =>
                        A.option(stage.dataset.bracketStage, A.query(stage, "h3").textContent, round)).join("");
                    if (roundList.innerHTML !== choices) roundList.innerHTML = choices;
                    roundList.value = round;
                }
                lane.toggleAttribute("data-single-round", Boolean(round));
                for (const stage of stages) stage.hidden = Boolean(round && stage.dataset.bracketStage !== round);
                if (lazy) for (const stage of stages) {
                    const list = A.query(stage, ".bracket-round-matches");
                    list.innerHTML = stage.hidden ? "" : current.nodes.filter(n => n.group === group &&
                        n.stage === Number(round) && !n.skipped && (!n.done || n.winner)).map(n=>card(n,games)).join("");
                }
                lane.scrollLeft = round ? 0 : (positions.get(group) ?? 0);
            }
            sync();
        }
        function select(next) {
            rememberPosition();
            group = next;
            for (const lane of A.list(canvas, "[data-bracket-lane]")) lane.hidden = group !== lane.dataset.bracketLane;
            for (const button of buttons) button.setAttribute("aria-pressed", String(group === button.dataset.bracketGroup));
            showRound();
        }
        function scrollToControls() {
            if (panel.getBoundingClientRect().top < 0 && controls.getBoundingClientRect().top <= 1) {
                panel.scrollIntoView({ block: "start" });
            }
        }
        groupPicker.addEventListener("click", event => {
            const button = event.target.closest("[data-bracket-group]");
            if (!button || button.hidden || group === button.dataset.bracketGroup) return;
            scrollToControls();
            select(button.dataset.bracketGroup);
        });
        roundList.addEventListener("change", () => {
            scrollToControls();
            rememberPosition();
            rounds.set(group, roundList.value);
            showRound();
        });
        canvas.addEventListener("click", event => {
            const button = event.target.closest("[data-bracket-source]");
            if (!button) return;
            if (lazy) {
                const source = current.nodes.find(n=>n.index === Number(button.dataset.bracketSource));
                if (!source) return;
                rounds.set(source.group,String(source.stage));
                select(source.group);
            }
            const card = A.query(canvas, `[data-bracket-node="${button.dataset.bracketSource}"]`);
            if (!card) return;
            const lane = card.closest("[data-bracket-lane]");
            const selected = rounds.get(lane.dataset.bracketLane);
            if (selected) rounds.set(lane.dataset.bracketLane, card.closest("[data-bracket-stage]").dataset.bracketStage);
            if (!lazy) select(lane.dataset.bracketLane);
            card.focus({ preventScroll: true });
            card.scrollIntoView({ block: "center", inline: "nearest" });
        });
        for (const button of steps) button.addEventListener("click", () => {
            const lane = activeLane();
            if (!lane || button.getAttribute("aria-disabled") === "true") return;
            const stage = A.query(lane, ".bracket-stage");
            lane.scrollLeft += Number(button.dataset.bracketStep) * (stage.offsetWidth + parseFloat(getComputedStyle(lane).columnGap));
            sync();
        });
        range.addEventListener("input", () => {
            const lane = activeLane();
            if (lane) lane.scrollLeft = Number(range.value) / 100 * scrollMax(lane);
        });
        canvas.addEventListener("scroll", sync, true);
        const observer = new ResizeObserver(sync);
        observer.observe(canvas);
        return {
            show(bracket, live) {
                current = bracket;
                games = live;
                lazy = bracket?.nodes.length > 128;
                const next = bracket ? markup(bracket, live, lazy) : A.empty("tournament.playoffPending");
                if (!lazy && next === lastMarkup) return;
                lastMarkup = next;
                const focused = document.activeElement;
                const restoreFocus = activeLane()?.contains(focused);
                const node = restoreFocus && focused.closest("[data-bracket-node]")?.dataset.bracketNode;
                const open = new Set(A.list(canvas, "[data-bracket-games][open]").map(detail =>
                    detail.closest("[data-bracket-node]").dataset.bracketNode));
                rememberPosition();
                canvas.innerHTML = next;
                const lanes = A.list(canvas, "[data-bracket-lane]");
                const available = lanes.map(lane => lane.dataset.bracketLane);
                for (const button of buttons) {
                    const key = button.dataset.bracketGroup;
                    button.hidden = !available.includes(key);
                    if (!button.hidden) button.setAttribute("aria-controls", "bracket-" + key);
                    else button.removeAttribute("aria-controls");
                }
                groupPicker.hidden = available.length < 2;
                for (const lane of lanes) lane.hidden = true;
                select(available.includes(group) ? group : available[0] || "winners");
                for (const detail of A.list(canvas, "[data-bracket-games]")) {
                    detail.open = open.has(detail.closest("[data-bracket-node]").dataset.bracketNode);
                }
                if (restoreFocus) {
                    const lane = activeLane();
                    const card = node && lane && A.query(lane, `[data-bracket-node="${node}"]`);
                    const replacement = card && A.list(card, "a, button, summary").find(item =>
                        item.tagName === focused.tagName && item.getAttribute("href") === focused.getAttribute("href") &&
                        item.dataset.bracketSource === focused.dataset.bracketSource);
                    (replacement || card || lane)?.focus({ preventScroll: true });
                }
            },
            destroy() { observer.disconnect(); }
        };
    };
})(Arena);
