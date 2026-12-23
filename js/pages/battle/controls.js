(function (A) {
    "use strict";
    const tr = A.label;
    const sideKey = (color) => (color === "w" ? "common.white" : "common.black");
    function controls(replay) {
        return `<div class="battle-actions">
            <div class="battle-toolbar" data-aria="battle.controls">
                ${A.btn("battle.play", "play", "primary", "play")}
                ${A.btn("battle.flip", "flip")}
                ${A.btn("battle.focus", "focus-board")}
                ${!replay ? A.btn("watch.pin", "pin", "small") : ""}
            </div>
            ${
                replay
                    ? ""
                    : `<details class="info"><summary>${tr("watch.manage")}</summary><div class="battle-toolbar">${[
                          A.btn("battle.pauseMatch", "pause"),
                          A.btn("battle.resumeMatch", "resume", "primary", "play"),
                          A.btn("battle.step", "step"),
                          A.btn("battle.stop", "stop"),
                          A.btn("battle.restart", "restart"),
                          A.btn("common.save", "save"),
                      ].join("")}</div></details>`
            }
            <div class="battle-toolbar">
                ${A.btn("battle.first", "first", "small")}${A.btn("battle.back", "back", "small")}
                ${A.btn("battle.forward", "forward", "small")}${A.btn("battle.latest", "latest", "small")}
            </div>
            <p class="subtle">${tr("battle.keys")}</p>
            <span class="sr-only" role="status" data-key-position></span>
            <div class="actions">
                ${A.btn("battle.pgn", "pgn", "", "download")}${A.btn("battle.fenCopy", "fen")}
                ${replay ? A.btn("history.json", "json", "", "download") + A.btn("history.rematch", "rematch") : ""}
            </div>
            ${replay ? `<p class="note warn" data-self-play-note hidden>${tr("error.selfPlay")}</p>` : ""}
        </div>`;
    }

    function participant(snapshot, arenaId, color, matches, upper) {
        const rating = snapshot.playerId ? A.arenaElo(arenaId, snapshot) : null;
        const stats = snapshot.playerId
            ? A.statsFor(matches, (match) => A.playerColor(match, snapshot.playerId))
            : null;
        const side = color === "w" ? "white" : "black";
        const detail = stats?.games
            ? A.t("setup.meetings", { wins: stats.wins, draws: stats.draws, losses: stats.losses })
            : "";
        return `<article class="match-player ${side}" data-side="${color}" aria-label="${A.txt(sideKey(color))}">
            <div class="player-avatar">${A.avatar(snapshot.avatar, 36, snapshot.color)}</div>
            <div class="match-identity">
                <div class="player-side"><span class="side-dot"></span>${tr(sideKey(color))}
                    <span class="board-side">${tr(upper ? "battle.boardTop" : "battle.boardBottom")}</span>
                    <span class="turn-badge" data-winner hidden>${A.icon("cup")} ${tr("watch.winner")}</span>
                    <span class="turn-badge" data-side-turn hidden>${tr("battle.onTurn")}</span></div>
                <div class="name">${A.profileLink(snapshot.name, snapshot.playerId)}</div>
                <div class="player-details">${A.escape(A.styleLabel(snapshot.personality))} ·
                    ${A.txt("engine.strength")} ${A.escape(A.strength(snapshot.engine, true))}
                    ${rating ? " · " + A.txt("rating.arenaElo") + " " + A.escape(A.ratingText(rating)) : ""}</div>
                ${detail ? `<div class="player-details">${A.escape(detail)}</div>` : ""}
            </div>
            <div class="clock" data-clock="${color}">∞</div>
        </article>`;
    }

    function matchMarkup(record, replay, speed, continuous) {
        const transport = replay
            ? ""
            : `<div class="view-mode" role="group" data-aria="battle.viewMode">
            ${A.btn("battle.watch", "view-watch")}${A.btn("battle.live", "view-live")}</div>`;
        const event = record.event && A.tournamentById(record.event.tournamentId);
        const queue = A.queueById(A.queueIdFor(record));
        return `<header class="page-title"><h1>${A.icon(replay ? "archive" : "play")}${tr(replay ? "history.replay" : "battle.title")}</h1>
            <div class="actions">${A.linkBtn("nav.watch", "#live", "", "play")}
                ${A.linkBtn("setup.newMatch", A.route("battle", record.arenaId), "", "add")}</div></header>
        ${
            replay
                ? ""
                : `<div class="table-switch">
            ${A.btn("watch.prev", "table-prev", "small", "back")}
            <select data-tables data-aria="watch.tables"></select>
            ${A.btn("watch.next", "table-next", "small", "forward")}
            <label>${tr("watch.auto")} <select data-continuous>${["off", "next", "series", "player", "event", "queue"].map((k) => A.keyOption(k, "watch." + k, continuous)).join("")}</select></label>
            <span data-countdown role="status"></span>
        </div>`
        }
        <section class="battle-header">
            <div class="match-meta"><strong class="arena-name">${A.escape(A.arenaName(record.arenaId))}</strong>
                <span data-match-control>${A.escape(A.controlLabel(record.control))}</span>
                <span class="badge${record.rated ? " gold" : ""}">${tr(record.rated ? "mode.rated" : "mode.friendly")}</span>
                <strong class="match-phase" data-phase role="status"></strong>
                ${replay ? "" : `<a class="replay-link" data-replay-link href="${A.route("history", record.id)}" hidden>${tr("battle.openReplay")}</a>`}
            </div>
            <div class="match-provenance">${
                event
                    ? `<a class="match-event" href="${A.route("tournaments", event.id)}">${A.icon("cup")} ${A.escape(event.name)}</a>`
                    : record.source === "autoplay"
                      ? `<a href="${A.route("queues", queue?.id)}">${queue ? A.escape(A.queueName(queue)) : tr("nav.queues")}</a>${A.targetNote(record)}`
                      : ""
            }
                ${record.runtime ? '<span class="subtle" data-thread-usage></span>' : ""}</div>
            <div data-series-panel></div>
            <div class="match-rating" data-rating-effect hidden></div>
            <div class="match-lineup">
                <div data-player-slot="w"></div><span class="versus" aria-hidden="true">VS</span><div data-player-slot="b"></div>
            </div>
            <div class="watch-controls">
                ${transport}
                <label class="watch-speed">${tr("battle.speed")} <select name="speed">${A.speedOptions(speed)}</select></label>
                <span class="subtle watch-status" data-view-status></span>
            </div>
        </section>
        <div class="inline-error" data-error role="alert" hidden></div>
        <div class="battle-grid">
            ${A.panel(
                "battle.board",
                `<div class="battle-board">
                <div class="variant-toolbar note" data-variant hidden>
                    <strong data-variant-status></strong>
                    <div class="actions">
                        ${A.btn("battle.back", "review-back", "small")}
                        ${A.btn("battle.forward", "review-next", "small")}
                        ${A.btn("review.return", "review-return", "small")}
                    </div>
                </div>
                <div class="board-layout" data-board></div>
                <div class="position-label" data-position></div>
                <p class="subtle" data-move-time hidden></p>
                <details class="info" data-board-text><summary>${tr("battle.textBoard")}</summary><div class="details-body" data-piece-list></div></details>
                <div class="captures" data-captures></div>
                ${controls(replay)}
            </div>`,
                { icon: "house" }
            )}
            <div class="analysis-column">
                ${A.panel(
                    "battle.moves",
                    `<div class="move-row move-columns">
                    <span>#</span><strong>${tr("common.white")}</strong><strong>${tr("common.black")}</strong>
                </div><div class="moves" data-moves></div>`,
                    { icon: "archive", flush: true }
                )}
                ${A.panel(
                    "battle.chart",
                    '<canvas class="chart" data-chart width="600" height="164" role="img" data-aria="battle.chart"></canvas><div data-chart-legend></div>' +
                        '<p class="subtle">' +
                        tr("battle.chartHint") +
                        "</p>",
                    { icon: "chart" }
                )}
                ${A.panel("battle.why", "<div data-why></div>", { icon: "help" })}
                ${A.panel("battle.analysis", "<div data-analysis></div>", { icon: "timer" })}
                ${A.reviewMarkup()}
            </div>
        </div>`;
    }

    function moveList(view, record) {
        const buttons = [];
        let row,
            number,
            cursor = 0,
            language;
        function select(index, selected) {
            const button = buttons[index - 1];
            if (!button) return;
            button.classList.toggle("selected", selected);
            if (selected) button.setAttribute("aria-current", "step");
            else button.removeAttribute("aria-current");
        }
        return (visible, active, review, scroll) => {
            if (visible < buttons.length) {
                buttons.length = 0;
                view.replaceChildren();
            }
            if (!visible) {
                const shown = A.query(view, ".empty span");
                if (shown) shown.textContent = A.t("empty.moves");
                else view.innerHTML = A.empty("empty.moves");
                return;
            }
            if (!buttons.length) {
                view.replaceChildren();
                number = Number(record.initialFen.split(" ")[5]);
            }
            for (let i = buttons.length; i < visible; i++) {
                const move = record.moves[i];
                if (i === 0 || record.moves[i - 1].color === "b") {
                    row = document.createElement("div");
                    row.className = "move-row";
                    row.innerHTML = `<span class="move-number">${A.num(number++)}.</span><div></div><div></div>`;
                    view.append(row);
                }
                const button = document.createElement("button");
                button.type = "button";
                button.dataset.action = "go-move";
                button.dataset.ply = i + 1;
                button.setAttribute("aria-label", A.t(sideKey(move.color)) + " " + move.san);
                button.innerHTML = `<span class="move-san">${A.escape(move.san)}</span><span class="move-mark"></span>`;
                row.children[move.color === "w" ? 1 : 2].replaceChildren(button);
                buttons.push(button);
            }
            if (review || language !== A.i18n.language) {
                for (const [index, button] of buttons.entries()) {
                    const assessed = index < (review?.rows.length || 0);
                    const mark = assessed ? A.reviewMark(review.rows[index], true) : "";
                    const holder = A.query(button, ".move-mark");
                    if (holder.innerHTML !== mark) holder.innerHTML = mark;
                    const move = record.moves[index];
                    const grade = assessed
                        ? " · " + A.t("review.grade." + (review.rows[index]?.grade || "unrated"))
                        : "";
                    button.setAttribute("aria-label", A.t(sideKey(move.color)) + " " + move.san + grade);
                }
                language = A.i18n.language;
            }
            select(cursor, false);
            select(active, true);
            cursor = active;
            if (scroll) {
                const focus = buttons[cursor - 1];
                if (focus) view.scrollTop = Math.max(0, focus.offsetTop - view.clientHeight / 2);
            }
        };
    }
    A.battleControls = { matchMarkup, participant, moveList, sideKey };
})(Arena);
