(function (A) {
    "use strict";
    const tr = A.label;
    const groups = ["winners", "losers", "final", "bronze"];
    const label = (node) =>
        A.t("tournament.bracketCode", {
            group: A.t("tournament.bracket.short." + node.group),
            round: A.num(node.stage),
            number: A.num(node.number),
        });

    const score = (points) => points.map((n) => A.num(n, 1)).join("–");
    const followButton = (side, id) => {
        const selected = A.followed(id) === side.playerId;
        const key = selected ? "watch.unfollow" : "watch.follow";
        return `<button type="button" class="filter-link follow-player" data-follow="${A.escape(side.playerId)}"
            aria-pressed="${selected}" aria-label="${A.txt(key)} · ${A.escape(side.name)}">${tr(key)}</button>`;
    };
    const gameRows = (node, count = node.games.length) =>
        A.seriesScores(node)
            .slice(0, count)
            .map(({ game, winner, points }, i) => {
                const title = node.fixtures[i].tiebreak ? tr("watch.tie") : A.txt("watch.game", { n: A.num(i + 1) });
                return `<li><a href="${A.route("history", game.id)}">${title} · ${winner ? A.escape(winner.name) : tr("battle.result.draw")}</a>
            <strong>${score(points)}</strong><small>${tr("common.white")} ${A.escape(game.white.name)} · ${tr("common.black")} ${A.escape(game.black.name)} · ${A.escape(game.result)}</small></li>`;
            })
            .join("");
    const verdict = (node, points, done = node.done) => {
        if (done && node.winner)
            return A.txt(node.games.length ? "watch.won" : "watch.bye", { name: node.winner.name });
        return points[0] === points[1]
            ? tr("watch.equal")
            : A.txt("watch.leads", { name: node.slots[points[0] > points[1] ? 0 : 1].side.name });
    };
    A.seriesPanel = (record, compact = false, finished = false) => {
        const event = record.event && A.tournamentById(record.event.tournamentId);
        if (
            !event ||
            record.imported ||
            !event.roster ||
            !(A.hasBracket(event.format) || A.hasSwissRounds(event.format))
        )
            return "";
        const progress = A.tournamentProgress(event),
            fixture = progress.fixtures.get(record.event.fixture);
        if (!fixture) return "";
        const node = A.seriesNode(record);
        const sides = node ? node.slots.map((slot) => slot.side) : [record.white, record.black];
        const count = node
            ? node.fixtures.findIndex((f) => f.index === fixture.index) +
              Number(finished && progress.results.get(fixture.index)?.id === record.id)
            : 0;
        const points = node && (A.seriesScores(node)[count - 1]?.points || [0, 0]);
        const end = node?.done && count === node.games.length;
        const game = !node
            ? ""
            : fixture.tiebreak
              ? tr("watch.tie")
              : A.txt("watch.game", { n: A.num(fixture.game) }) + "/" + A.num(node?.length);
        const live =
            !compact &&
            A.liveMatches().find(
                (m) =>
                    m.record.id !== record.id &&
                    m.record.event?.tournamentId === event.id &&
                    ((node && node.fixtures.some((f) => f.index === m.record.event.fixture)) ||
                        (A.followed(event.id) && A.playerColor(m.record, A.followed(event.id))))
            );
        return `<div class="series-panel">
            <div class="series-meta">${A.escape(A.fixtureStage(fixture))}${node ? " · BO" + A.num(node.length) + " · " + game : ""}</div>
            <div class="series-line">${sides
                .map(
                    (side, i) => `<div><strong>${A.escape(side.name)}</strong>
                ${node ? `<b>${A.num(points[i], 1)}</b>` : ""}
                <small>${tr(record.white.playerId === side.playerId ? "common.white" : "common.black")} · ${followButton(side, event.id)}</small></div>`
                )
                .join("")}</div>
            ${
                !compact && node
                    ? `<div role="status">${verdict(node, points, end)}
                ${end && node.tie ? tr("tournament.seedAdvance") : ""}</div>
                ${count ? `<ol class="series-games">${gameRows(node, count)}</ol>` : ""}`
                    : ""
            }
            ${live ? A.linkBtn("live.watch", A.route("battle", live.record.id), "small", "play") : ""}
        </div>`;
    };

    function contestant(slot, node, index, id) {
        const winner = Boolean(slot.side && node.winner === slot.side);
        const name = slot.side ? A.dot(slot.side) + A.profileLink(slot.side.name, slot.side.playerId) : "";
        const origin =
            slot.from && (!slot.ready || slot.side)
                ? `<button class="filter-link bracket-source" type="button" data-bracket-source="${slot.from.index}">
            ${A.txt(slot.drop ? "tournament.fromLoser" : "tournament.fromWinner", { match: label(slot.from) })}</button>`
                : "";
        return `<div class="bracket-player${winner ? " advanced" : ""}">
            <div class="bracket-person">${name}${winner ? A.icon("status") + '<span class="sr-only">' + tr("tournament.advance") + "</span>" : ""}
                ${slot.side && id ? followButton(slot.side, id) : ""}${origin || (!name ? tr("tournament.bye") : "")}</div>
            <strong class="bracket-score"${node.games.length ? " data-series-score" : ""}>${node.games.length ? A.num(node.points[index], 1) : "·"}</strong>
        </div>`;
    }

    function card(node, live, id) {
        const running = node.fixtures.map((fixture) => live.get(fixture.index)).find((match) => match?.live);
        const status = running
            ? "live"
            : node.done
              ? node.games.length
                  ? "done"
                  : "bye"
              : node.fixtures.length
                ? "ready"
                : "waiting";
        const matches = node.games.length;
        return `<article class="bracket-match${running ? " current" : ""}" data-bracket-node="${node.index}" tabindex="-1"
            aria-label="${A.txt("tournament.bracket.series", { code: label(node) })}">
            <div class="bracket-caption"><strong>${A.escape(label(node))}</strong>
                <small class="badge" data-series-length>${A.txt("tournament.seriesLabel", { length: A.num(node.length) })}</small>
                <small class="bracket-state" data-state="${status}">${tr("tournament.bracket.state." + status)}</small></div>
            ${node.slots.map((slot, index) => contestant(slot, node, index, id)).join("")}
            ${node.winner || matches ? `<div class="series-verdict">${verdict(node, node.points)}</div>` : ""}
            ${
                matches || running || node.tie
                    ? `<div class="bracket-actions">
                ${running ? A.linkBtn("live.watch", A.route("battle", running.record.id), "small", "play") : ""}
                ${
                    matches
                        ? `<details data-bracket-games><summary>${A.txt("tournament.bracket.games", { count: A.num(node.games.length) })}</summary>
                    <ol class="series-games"></ol></details>`
                        : ""
                }
                ${node.tie ? `<small>${tr("tournament.seedAdvance")}</small>` : ""}</div>`
                    : ""
            }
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

    function markup(bracket, live, id) {
        return groups
            .map((group) => {
                const nodes = bracket.nodes.filter(
                    (node) => node.group === group && !node.skipped && (!node.done || node.winner)
                );
                if (!nodes.length) return "";
                const stages = [...new Set(nodes.map((node) => node.stage))];
                return `<div class="bracket-scroll" id="bracket-${group}" data-bracket-lane="${group}" role="region" tabindex="0"
                aria-label="${A.txt("tournament.bracket." + group)}"><div class="bracket-tree">${stages
                    .map((stage) => {
                        const round = nodes.filter((node) => node.stage === stage);
                        return `<section class="bracket-stage" data-bracket-stage="${stage}"><h3>${A.escape(stageHeading(group, round, stages))}</h3>
                        <div class="bracket-round-matches">${round.map((node) => card(node, live, id)).join("")}</div></section>`;
                    })
                    .join("")}</div></div>`;
            })
            .join("");
    }

    A.tournamentBracketControls = () => `<div class="bracket-controls" data-bracket-controls hidden>
        <div class="bracket-toolbar">
            <div class="actions" data-bracket-groups role="group" data-aria="tournament.bracket.sections" hidden>
                ${groups
                    .map(
                        (group) => `<button type="button" class="btn small" data-bracket-group="${group}"
                    aria-pressed="false">${tr("tournament.bracket.nav." + group)}</button>`
                    )
                    .join("")}
            </div>
            <label class="bracket-round-picker" data-bracket-round-picker hidden>${tr("watch.from")}
                <select data-bracket-round></select></label>
            <button type="button" class="btn small" data-active-round>${tr("watch.active")}</button>
        </div>
        <div class="bracket-scroll-controls" data-bracket-scroll-controls hidden>
            <button type="button" class="btn small bracket-arrow" data-bracket-step="-1" data-aria="tournament.bracket.left"
                data-title="tournament.bracket.left">${A.icon("back")}</button>
            <input type="range" min="0" max="100" value="0" data-bracket-position data-aria="tournament.bracket.scroll">
            <button type="button" class="btn small bracket-arrow" data-bracket-step="1" data-aria="tournament.bracket.right"
                data-title="tournament.bracket.right">${A.icon("forward")}</button>
        </div>
    </div><div data-event-bracket></div>`;

    const views = new Map();
    A.mountTournamentBracket = (panel, event, follow) => {
        const id = event?.id;
        const saved = views.get(id) || {};
        let bracket, live, lastLang, lastFollow, layoutFrame;
        const cards = new Map();
        const opened = saved.opened || new Set();
        const el = (selector) => A.query(panel, selector);
        const canvas = el("[data-event-bracket]"),
            controls = el("[data-bracket-controls]");
        const groupPicker = el("[data-bracket-groups]"),
            scrollControls = el("[data-bracket-scroll-controls]");
        const roundPicker = el("[data-bracket-round-picker]"),
            roundList = el("[data-bracket-round]");
        const buttons = A.list(groupPicker, "[data-bracket-group]"),
            range = el("[data-bracket-position]");
        const steps = A.list(scrollControls, "[data-bracket-step]");
        const positions = saved.positions || new Map(),
            rounds = saved.rounds || new Map();
        let group = saved.group || "winners";
        const activeLane = () => A.query(canvas, "[data-bracket-lane]:not([hidden])");
        const scrollMax = (lane) => lane.scrollWidth - lane.clientWidth;
        // Use the actual source slots so byes and uneven rounds stay connected.
        function connect() {
            const lane = activeLane();
            if (!lane) return;
            lane.querySelector(".bracket-lines")?.remove();

            const tree = lane.firstElementChild;
            const paths = [],
                route = [],
                possible = [];
            const future = new Set();
            for (const link of lane.querySelectorAll("[data-bracket-source]")) {
                const from = cards.get(Number(link.dataset.bracketSource))?.element;
                if (!from || !from.offsetWidth || !link.offsetWidth) continue;
                const to = link.closest(".bracket-player");
                const a = from.getBoundingClientRect(),
                    b = to.getBoundingClientRect();
                const x = from.offsetLeft + from.offsetWidth,
                    y = from.offsetTop + from.offsetHeight / 2;
                const end = x + b.left - a.right,
                    mid = (x + end) / 2;
                const target = from.offsetTop + b.top - a.top + b.height / 2;
                const source = bracket.nodes[Number(link.dataset.bracketSource)];
                const targetCard = to.closest(".bracket-match");
                const destination = bracket.nodes[Number(targetCard.dataset.bracketNode)];
                const slot = destination.slots.find((s) => s.from?.index === source.index);
                let lines = paths;
                if (from.matches(".tracked") && targetCard.matches(".tracked")) lines = route;
                else if (!source.done && !slot?.drop && (from.matches(".tracked") || future.has(source.index))) {
                    future.add(destination.index);
                    lines = possible;
                }
                if (end > x) lines.push(`M${x} ${y}H${mid}V${target}H${end}`);
            }
            if (paths.length || route.length || possible.length)
                tree.insertAdjacentHTML(
                    "afterbegin",
                    `<svg class="bracket-lines" aria-hidden="true" width="${tree.scrollWidth}" height="${tree.offsetHeight}"><path d="${paths.join(" ")}"/><path class="future-path" d="${possible.join(" ")}"/><path class="tracked-path" d="${route.join(" ")}"/></svg>`
                );
        }
        function sync() {
            const lane = activeLane();
            const max = lane ? scrollMax(lane) : 0;
            scrollControls.hidden = max <= 1;
            controls.hidden = !lane || (groupPicker.hidden && roundPicker.hidden && scrollControls.hidden);
            if (!lane || scrollControls.hidden) return;
            range.value = Math.round((lane.scrollLeft / max) * 100);
            range.setAttribute("aria-controls", lane.id);
            steps[0].setAttribute("aria-disabled", String(lane.scrollLeft <= 1));
            steps[1].setAttribute("aria-disabled", String(max - lane.scrollLeft <= 1));
        }
        function rememberPosition() {
            const lane = activeLane();
            if (lane) positions.set(group, [lane.scrollLeft, lane.scrollTop]);
        }
        function showRound() {
            const lane = activeLane();
            const stages = lane ? A.list(lane, "[data-bracket-stage]") : [];
            let round = rounds.get(group) || "";
            if (!stages.some((stage) => stage.dataset.bracketStage === round)) round = "";
            roundPicker.hidden = stages.length < 2;
            if (lane) {
                if (!roundPicker.hidden) {
                    roundList.setAttribute("aria-controls", lane.id);
                    const choices =
                        A.option("", A.t("tournament.bracket.allRounds"), round) +
                        stages
                            .map((stage) =>
                                A.option(stage.dataset.bracketStage, A.query(stage, "h3").textContent, round)
                            )
                            .join("");
                    if (roundList.innerHTML !== choices) roundList.innerHTML = choices;
                    roundList.value = round;
                }
                for (const stage of stages) stage.hidden = Number(stage.dataset.bracketStage) < Number(round);
                const [x, y] = positions.get(group) || [0, 0];
                lane.querySelector(".bracket-lines")?.remove();
                lane.scrollTo(x, y);
            }
            connect();
            sync();
        }
        function select(next) {
            rememberPosition();
            group = next;
            for (const lane of A.list(canvas, "[data-bracket-lane]")) lane.hidden = group !== lane.dataset.bracketLane;
            for (const button of buttons)
                button.setAttribute("aria-pressed", String(group === button.dataset.bracketGroup));
            showRound();
        }
        function scrollToControls() {
            if (panel.getBoundingClientRect().top < 0 && controls.getBoundingClientRect().top <= 1) {
                panel.scrollIntoView({ block: "start" });
            }
        }
        groupPicker.addEventListener("click", (event) => {
            const button = event.target.closest("[data-bracket-group]");
            if (!button || button.hidden || group === button.dataset.bracketGroup) return;
            scrollToControls();
            select(button.dataset.bracketGroup);
        });
        roundList.addEventListener("change", () => {
            scrollToControls();
            rememberPosition();
            rounds.set(group, roundList.value);
            positions.delete(group);
            showRound();
        });
        canvas.addEventListener("click", (event) => {
            const button = event.target.closest("[data-bracket-source]");
            if (!button) return;
            const card = A.query(canvas, `[data-bracket-node="${button.dataset.bracketSource}"]`);
            if (!card) return;
            const lane = card.closest("[data-bracket-lane]");
            const selected = rounds.get(lane.dataset.bracketLane);
            if (Number(selected) > Number(card.closest("[data-bracket-stage]").dataset.bracketStage))
                rounds.set(lane.dataset.bracketLane, card.closest("[data-bracket-stage]").dataset.bracketStage);
            select(lane.dataset.bracketLane);
            card.focus({ preventScroll: true });
            card.scrollIntoView({ block: "center", inline: "nearest" });
        });
        for (const button of steps)
            button.addEventListener("click", () => {
                const lane = activeLane();
                if (!lane || button.getAttribute("aria-disabled") === "true") return;
                const stage = A.query(lane, ".bracket-stage:not([hidden])");
                lane.scrollLeft +=
                    Number(button.dataset.bracketStep) *
                    (stage.offsetWidth + parseFloat(getComputedStyle(lane).columnGap));
                sync();
            });
        range.addEventListener("input", () => {
            const lane = activeLane();
            if (lane) lane.scrollLeft = (Number(range.value) / 100) * scrollMax(lane);
        });
        canvas.addEventListener(
            "scroll",
            (e) => {
                if (e.target === activeLane()) sync();
            },
            true
        );
        function layout() {
            if (layoutFrame) return;
            layoutFrame = requestAnimationFrame(() => {
                layoutFrame = null;
                connect();
                sync();
            });
        }
        const observer = new ResizeObserver(layout);
        observer.observe(canvas);
        function expand(detail) {
            const index = Number(detail.closest("[data-bracket-node]").dataset.bracketNode);
            if (detail.open) {
                opened.add(index);
                const list = detail.querySelector("ol");
                if (!list.childElementCount) list.innerHTML = gameRows(bracket.nodes[index]);
            } else opened.delete(index);
        }
        canvas.addEventListener(
            "toggle",
            (e) => {
                if (!e.target.matches("[data-bracket-games]")) return;
                expand(e.target);
                layout();
            },
            true
        );
        canvas.addEventListener("click", (e) => {
            const button = e.target.closest("[data-follow]");
            if (button) follow?.(button.dataset.follow);
        });
        let drag;
        canvas.addEventListener("pointerdown", (e) => {
            if (e.pointerType !== "mouse" || e.button || e.target.closest("button,a,summary,.bracket-match")) return;
            const lane = activeLane();
            if (!lane || (e.target === lane && (e.offsetX >= lane.clientWidth || e.offsetY >= lane.clientHeight)))
                return;
            drag = [e.clientX + lane.scrollLeft, e.clientY + lane.scrollTop];
            lane.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener("pointermove", (e) => {
            if (drag && e.buttons === 1) activeLane()?.scrollTo(drag[0] - e.clientX, drag[1] - e.clientY);
        });
        canvas.addEventListener("lostpointercapture", () => (drag = null));
        function locate(node) {
            if (!node) return;
            if (Number(rounds.get(node.group)) > node.stage) rounds.delete(node.group);
            select(node.group);
            const card = cards.get(node.index)?.element;
            card?.focus({ preventScroll: true });
            card?.scrollIntoView({ block: "center", inline: "nearest" });
        }
        el("[data-active-round]").onclick = () =>
            locate(
                bracket.nodes.find((n) => n.fixtures.some((f) => live.get(f.index)?.live)) ||
                    bracket.nodes.find((n) => !n.done && n.fixtures.length)
            );
        function signature(node) {
            return [
                node.winner?.playerId,
                node.done,
                node.length,
                ...node.slots.map((s) => s.side?.playerId || s.ready),
                ...node.games.map((g) => g.id),
                ...node.fixtures.map((f) => live.get(f.index)?.live && live.get(f.index).record.id),
            ].join("/");
        }
        function register(node, element, key) {
            cards.set(node.index, { element, key });
            const detail = element.querySelector("details");
            if (detail && opened.has(node.index)) {
                detail.open = true;
                expand(detail);
            }
        }
        let structure;
        return {
            locate,
            show(next, current) {
                live = current;
                bracket = next;
                const tracked = A.followed(id);
                const nodes = next?.nodes.filter((n) => !n.skipped && (!n.done || n.winner)) || [];
                const shape = nodes.map((n) => n.index + "-" + n.length).join();
                const rebuild = structure !== shape || lastLang !== A.i18n.language;
                structure = shape;
                lastLang = A.i18n.language;
                const active = el("[data-active-round]");
                active.disabled = !nodes.some((n) => !n.done && n.fixtures.length);
                if (rebuild) {
                    rememberPosition();
                    cards.clear();
                    canvas.innerHTML = next ? markup(next, live, id) : A.empty("tournament.playoffPending");
                    for (const element of canvas.querySelectorAll("[data-bracket-node]")) {
                        const node = next.nodes[Number(element.dataset.bracketNode)];
                        register(node, element, signature(node));
                    }
                }
                let changed = rebuild || tracked !== lastFollow;
                for (const node of nodes) {
                    const old = cards.get(node.index);
                    const key = signature(node);
                    const selected = !!tracked && node.slots.some((s) => s.side?.playerId === tracked);
                    let element = old.element;
                    if (
                        !rebuild &&
                        (old.key !== key || (lastFollow !== tracked && (selected || element.matches(".tracked"))))
                    ) {
                        const focused = document.activeElement;
                        const restore = element.contains(focused);
                        const template = document.createElement("template");
                        template.innerHTML = card(node, live, id);
                        element = template.content.firstElementChild;
                        old.element.replaceWith(element);
                        register(node, element, key);
                        if (restore)
                            (
                                Array.from(element.querySelectorAll("a,button,summary")).find(
                                    (item) =>
                                        item.tagName === focused.tagName &&
                                        item.dataset.follow === focused.dataset.follow &&
                                        item.dataset.bracketSource === focused.dataset.bracketSource &&
                                        item.href === focused.href
                                ) || element
                            ).focus({ preventScroll: true });
                        changed = true;
                    }
                    element.classList.toggle("tracked", selected);
                }
                lastFollow = tracked;
                canvas.classList.toggle("tracking", !!tracked);
                if (rebuild) {
                    const lanes = A.list(canvas, "[data-bracket-lane]");
                    const available = lanes.map((l) => l.dataset.bracketLane);
                    for (const button of buttons) {
                        button.hidden = !available.includes(button.dataset.bracketGroup);
                        if (!button.hidden)
                            button.setAttribute("aria-controls", "bracket-" + button.dataset.bracketGroup);
                    }
                    groupPicker.hidden = available.length < 2;
                    for (const lane of lanes) lane.hidden = true;
                    select(available.includes(group) ? group : available[0] || "winners");
                    active.hidden = !next;
                    sync();
                } else if (changed) layout();
            },
            destroy() {
                rememberPosition();
                if (id) views.set(id, { group, rounds, positions, opened });
                cancelAnimationFrame(layoutFrame);
                observer.disconnect();
            },
        };
    };
})(Arena);
