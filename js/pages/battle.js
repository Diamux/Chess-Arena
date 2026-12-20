(function (A) {
    "use strict";
    const tr = A.label;
    const whyOpen = new Map();
    let continuous = "off", arrows = false;
    const order = ["depth", "seldepth", "nodes", "nps", "time", "hashfull", "multipv", "wdl"];
    const sideKey = color => color === "w" ? "common.white" : "common.black";
    const sideOf = (record, color) => color === "w" ? record.white : record.black;

    function controls(replay) {
        return `<div class="battle-actions">
            <div class="battle-toolbar" data-aria="battle.controls">
                ${A.btn("battle.play", "play", "primary", "play")}
                ${A.btn("battle.flip", "flip")}
                ${A.btn("battle.focus","focus-board")}
                ${!replay ? A.btn("watch.pin","pin","small") : ""}
            </div>
            ${replay ? "" : `<details class="info"><summary>${tr("watch.manage")}</summary><div class="battle-toolbar">${[
                    A.btn("battle.pauseMatch", "pause"), A.btn("battle.resumeMatch", "resume", "primary", "play"), A.btn("battle.step", "step"),
                    A.btn("battle.stop", "stop"), A.btn("battle.restart", "restart"), A.btn("common.save", "save")
                ].join("")}</div></details>`}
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
        const stats = snapshot.playerId ? A.statsFor(matches, match => A.playerColor(match, snapshot.playerId)) : null;
        const side = color === "w" ? "white" : "black";
        const detail = stats?.games ? A.t("setup.meetings", { wins: stats.wins, draws: stats.draws, losses: stats.losses }) : "";
        return `<article class="match-player ${side}" data-side="${color}" aria-label="${A.txt(sideKey(color))}">
            <div class="player-avatar">${A.avatar(snapshot.avatar, 36, snapshot.color)}</div>
            <div class="match-identity">
                <div class="player-side"><span class="side-dot"></span>${tr(sideKey(color))}
                    <span class="board-side">${tr(upper ? "battle.boardTop" : "battle.boardBottom")}</span>
                    <span class="turn-badge" data-winner hidden>${A.icon("cup")} ${tr("watch.winner")}</span>
                    <span class="turn-badge" data-side-turn hidden>${tr("battle.onTurn")}</span></div>
                <div class="name">${A.profileLink(snapshot.name, snapshot.playerId)}</div>
                <div class="player-details">${A.escape(A.styleName(snapshot.personality.preset))} ·
                    ${A.txt("engine.strength")} ${A.escape(A.strength(snapshot.engine, true))}
                    ${rating ? " · " + A.txt("rating.arenaElo") + " " + A.escape(A.ratingText(rating)) : ""}</div>
                ${detail ? `<div class="player-details">${A.escape(detail)}</div>` : ""}
            </div>
            <div class="clock" data-clock="${color}">∞</div>
        </article>`;
    }

    function matchMarkup(record, replay, speed) {
        const transport = replay ? "" : `<div class="view-mode" role="group" data-aria="battle.viewMode">
            ${A.btn("battle.watch", "view-watch")}${A.btn("battle.live", "view-live")}</div>`;
        const event = record.event && A.tournamentById(record.event.tournamentId);
        const queue = A.queueById(A.queueIdFor(record));
        return `<header class="page-title"><h1>${A.icon(replay ? "archive" : "play")}${tr(replay ? "history.replay" : "battle.title")}</h1>
            <div class="actions">${A.linkBtn("nav.watch", "#live", "", "play")}
                ${A.linkBtn("setup.newMatch", A.route("battle", record.arenaId), "", "add")}</div></header>
        ${replay ? "" : `<div class="table-switch">
            ${A.btn("watch.prev","table-prev","small","back")}
            <select data-tables data-aria="watch.tables"></select>
            ${A.btn("watch.next","table-next","small","forward")}
            <label>${tr("watch.auto")} <select data-continuous>${["off","next","series","event","queue"].map(k=>A.keyOption(k,"watch."+k,continuous)).join("")}</select></label>
            <span data-countdown role="status"></span>
        </div>`}
        <section class="battle-header">
            <div class="match-meta"><strong class="arena-name">${A.escape(A.arenaName(record.arenaId))}</strong>
                <span data-match-control>${A.escape(A.controlLabel(record.control))}</span>
                <span class="badge${record.rated ? " gold" : ""}">${tr(record.rated ? "mode.rated" : "mode.friendly")}</span>
                <strong class="match-phase" data-phase role="status"></strong>
                ${replay ? "" : `<a class="replay-link" data-replay-link href="${A.route("history", record.id)}" hidden>${tr("battle.openReplay")}</a>`}
            </div>
            <div class="match-provenance">${event ? `<a class="match-event" href="${A.route("tournaments", event.id)}">${A.icon("cup")} ${A.escape(event.name)}</a>` :
                record.source === "autoplay" ? `<a href="${A.route("queues", queue?.id)}">${queue ? A.escape(A.queueName(queue)) : tr("nav.queues")}</a>${A.targetNote(record)}` : ""}
                ${record.runtime ? '<span class="subtle" data-thread-usage></span>' : ""}</div>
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
            ${A.panel("battle.board", `<div class="battle-board">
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
            </div>`, { icon: "house" })}
            <div class="analysis-column">
                ${A.panel("battle.moves", `<div class="move-row move-columns">
                    <span>#</span><strong>${tr("common.white")}</strong><strong>${tr("common.black")}</strong>
                </div><div class="moves" data-moves></div>`, { icon: "archive", flush: true })}
                ${A.panel("battle.chart", '<canvas class="chart" data-chart width="600" height="164" role="img" data-aria="battle.chart"></canvas><div data-chart-legend></div>' +
                    '<p class="subtle">' + tr("battle.chartHint") + '</p>', { icon: "chart" })}
                ${A.panel("battle.why", '<div data-why></div>', { icon: "help" })}
                ${A.panel("battle.analysis", '<div data-analysis></div>', { icon: "timer" })}
                ${A.reviewMarkup()}
            </div>
        </div>`;
    }

    function moveList(view, record) {
        const buttons = [];
        let row, number, cursor = 0, language;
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
                    const grade = assessed ? " · " + A.t("review.grade." + (review.rows[index]?.grade || "unrated")) : "";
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
    function renderWhy(move,fen) {
        const why = move?.why;
        if (!why) return A.empty("empty.why");
        const line = (key, value) => `<div><dt>${A.txt(key)}</dt><dd>${A.escape(value)}</dd></div>`;
        const names = new Map(new Chess(fen).moves({verbose:true}).map(m=>[A.uciMove(m),m.san]));
        const traits = Object.entries(why.traits).filter(([, value]) => value).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        const candidates = why.candidates.length ? `<details class="info reason-details"><summary>${tr("battle.candidates")}</summary>
            ${A.table(["battle.move", "battle.eval", "battle.loss", "battle.why"], why.candidates.map(row => [
                A.escape(names.get(row.uci)||row.uci), A.escape(A.scoreLabel(row.score)), A.num(row.loss), A.txt("why." + row.reason)
            ]))}
            </details>` : A.note("watch.noCandidates");
        return `<p class="subtle">${tr("why." + why.reason)} · ${tr("review.perspective")}</p><dl class="detail-list reason-row">
            ${line("battle.engineBest", (names.get(why.best)||why.best) + " · " + A.scoreLabel(why.bestScore))}
            ${line("battle.chosen", move.san + " · " + A.scoreLabel(why.selectedScore))}
            ${line("battle.loss", A.num(why.loss))}
            </dl>
            ${traits.length ? "<p>"+traits.slice(0,2).map(([k,v])=>A.txt("trait."+k)+" "+A.signed(v)).join(" · ")+"</p>" : ""}
            <details class="info"><summary>${tr("ui.advanced")}</summary><dl class="detail-list reason-row">
            ${line("battle.bonus", A.signed(why.bonus))}
            ${line("battle.risk", A.num(why.risk))}
            ${line("battle.noise", A.signed(why.noise))}
            ${why.decision?line("evo.plan",A.t("plan."+why.decision.plan))+
                line("evo.choices",[why.decision.choices,why.decision.rows,why.decision.legal].join(" / "))+
                ["philosophy","specialty","strategy","learned"].map(k=>line("evo."+k,A.signed(why.decision[k]))).join(""):""}
            </dl>
            ${traits.length ? "<dl class=\"detail-list\">" + traits.map(([trait, value]) => line("trait." + trait, A.signed(value))).join("") + "</dl>" : ""}
            ${candidates}</details>`;
    }
    function renderInfo(info, color, best, record, variations) {
        if (!info) return A.empty("empty.analysis");
        const side = color === "w" ? record.white : record.black, sideKey = color === "w" ? "common.white" : "common.black";
        const line = (key, value) => `<div><dt>${tr(key)}</dt><dd>${A.escape(value)}</dd></div>`;
        return `<strong>${A.escape(side.name)} · ${A.txt(sideKey)}</strong>
            <dl class="analysis-metrics">
                ${line("battle.eval", A.scoreLabel(A.whiteScore(info.score, color)))}
                ${line("battle.engineBest", best || A.t("common.na"))}
                ${order.map(key => line("uci." + key, key === "wdl" ? info.wdl?.map(x => A.num(x / 10, 1) + "%").join(" / ") || A.t("common.na") :
                    key === "multipv" ? A.num(variations?.length || info.multipv) : A.num(info[key]))).join("")}
            </dl>
            ${variations?.length ? variations.slice(0, 12).map(row => `<div class="variation">${A.num(row.multipv || 1)}. ${A.escape(A.scoreLabel(A.whiteScore(row.score, color)))} · ${A.escape(row.pv?.slice(0, 8).join(" ") || "")}</div>`).join("") :
                info.pv?.length ? '<div class="variation">' + A.escape(info.pv.slice(0, 8).join(" ")) + "</div>" : ""}
            <div class="subtle">${tr("battle.evalHint")}</div>`;
    }
    A.matchView = (root, target, replay) => {
        if (target.archive || (target.sample!=null && !Array.isArray(target.moves)) || (target.batch && !target.moves[0]?.fen)) {
            root.innerHTML='<div class="loading-rows" aria-busy="true"></div>';
            let view, closed=false;
            A.store.detail(target).then(match=>{
                if (closed) return;
                view=A.matchView(root,match,true);
                A.localize(root);
            }).catch(()=>{ if (!closed) root.innerHTML=A.empty("storage.corrupt"); });
            return { destroy(){closed=true;view?.destroy?.();}, store(reason){view?.store?.(reason);},
                language(){view?.language?.();}, active(){view?.active?.();}, engine(){view?.engine?.();} };
        }
        const record = target.record || target, current = replay ? null : target;
        const state = current?.viewer || { mode: "manual", cursor: 0, speed: A.store.data.settings.speed };
        const historicalSelfPlay = A.isSelfPlay(record.white, record.black);
        let flipped = false, variant = null, frame = null, lastFrame = 0, endSound = false;
        let job = null, reviewFailure = null;
        const readReview = cache => {
            if (!cache) return null;
            try { return A.checkedReview(cache, record); } catch { return null; }
        };
        let review = readReview(record.review);
        root.innerHTML = matchMarkup(record, replay, state.speed);
        const el = selector => A.query(root, selector);
        const settings = () => A.store.data.settings;
        const board = new A.Board(el("[data-board]"));
        const drawMoves = moveList(el("[data-moves]"), record);
        const chart = el("[data-chart]");
        if (record.sample!=null || record.batch) root.insertAdjacentHTML("afterbegin",A.note(record.batch?"sim.played":"sim.fastHint"));
        const reviewPanel = el("#postgame-review"), reviewDetail = el("[data-review-detail]");
        const playback = new A.MatchPlayback(record.moves, state, drawFrame);
        const selectedMove = () => record.moves[playback.cursor - 1];
        const shownFen = () => variant ? variant.line[variant.step - 1]?.after || variant.fen :
            selectedMove()?.fen || record.initialFen;
        const viewLive = () => Boolean(current?.live && playback.mode === "live" && !variant);
        const picker = el("[data-tables]"), auto = el("[data-continuous]");
        let countdown, remaining, nextId, waiting=false;
        function seriesNode() {
            const event=record.event && A.tournamentById(record.event.tournamentId);
            return event?.series && A.tournamentProgress(event).bracket?.nodes.find(node=>
                node.fixtures.some(f=>f.index===record.event.fixture));
        }
        function tables(scope="next") {
            const series=scope==="series" && seriesNode();
            const {arena,source,queue} = state.filters || {};
            return A.liveMatches().filter(({record:m})=>{
                if (scope==="series") return series && m.event?.tournamentId===record.event.tournamentId &&
                    m.event.fixture>record.event.fixture && series.fixtures.some(f=>f.index===m.event.fixture);
                if (scope==="event") return record.event && m.event?.tournamentId===record.event.tournamentId;
                if (scope==="queue") return A.queueIdFor(record) && A.queueIdFor(m)===A.queueIdFor(record);
                if (!state.filters && record.event) return m.event?.tournamentId===record.event.tournamentId;
                if (!state.filters && record.source==="autoplay") return A.queueIdFor(m)===A.queueIdFor(record);
                return (!arena || m.arenaId===arena) && (!source || A.gameSource(m)===source) && (!queue || A.queueIdFor(m)===queue);
            });
        }
        function updateTables() {
            if (!picker) return;
            const list=tables();
            const i=list.indexOf(current);
            if (i>=0 && list.length>1) nextId=list[(i+1)%list.length].record.id;
            const items=i<0 ? [current,...list] : list;
            const options=items.map(({record:m},n)=>A.option(m.id,(n+1)+"/"+items.length+" · "+m.white.name+" – "+m.black.name,record.id)).join("");
            if (picker.innerHTML!==options) picker.innerHTML=options;
            for (const key of ["table-prev","table-next"]) setButton(key,items.length<2);
            auto.querySelector('[value="series"]').disabled=!seriesNode();
            auto.querySelector('[value="event"]').disabled=!record.event;
            auto.querySelector('[value="queue"]').disabled=record.source!=="autoplay";
            if (auto.selectedOptions[0]?.disabled) auto.value=continuous="off";
        }
        function stepTable(delta,scope) {
            const list=tables(scope), i=list.indexOf(current);
            const next=i<0 ? list.find(m=>m.record.id===nextId) || list.at(delta<0?-1:0) : list[(i+delta+list.length)%list.length];
            if (next && next!==current) {
                next.viewer.filters=state.filters;
                A.switchTable(next);
            }
        }
        function cancelNext() {
            clearInterval(countdown);
            countdown=null;
            waiting=false;
            if (picker) el("[data-countdown]").textContent="";
        }
        function scheduleNext() {
            cancelNext();
            if (!current || current.live || continuous==="off" || playback.mode==="manual" || !viewedFinish() || variant || job) return;
            remaining=settings().switchDelay ?? 5;
            const tick=()=>{
                if (document.hidden || document.querySelector("dialog[open]")) return;
                if (!remaining) {
                    if (!tables(continuous).length) {
                        const node=continuous==="series" && seriesNode();
                        if (continuous==="series" && (!node || node.done)) { cancelNext(); return; }
                        waiting=true;
                        el("[data-countdown]").textContent=A.t(node ? "watch.wait" : "watch.waitTable");
                        return;
                    }
                    cancelNext();
                    stepTable(1,continuous);
                    return;
                }
                el("[data-countdown]").textContent=A.t("watch.soon",{n:remaining--});
            };
            countdown=setInterval(tick,1000);
            tick();
        }
        if (picker) {
            picker.onchange=()=>{
                const target=A.matchById(picker.value);
                if (target?.live) { target.viewer.filters=state.filters; A.switchTable(target); }
                else updateTables();
            };
            auto.onchange=()=>{ continuous=auto.value; scheduleNext(); };
        }
        const textBoard = el("[data-board-text]");
        let lastTextPosition;
        function drawTextPosition() {
            if (!textBoard.open) return;
            const fen = shownFen(), key = fen + " " + A.i18n.language;
            if (lastTextPosition === key) return;
            lastTextPosition = key;
            const game = new Chess(fen), pieces = game.board().flat().filter(Boolean);
            el("[data-piece-list]").innerHTML = A.detailList(["w", "b"].map(color => [sideKey(color),
                pieces.filter(piece => piece.color === color).map(piece => A.t("piece." + piece.type) + " " + piece.square).join(", ")
            ])) + `<p>${A.txt("battle.turnWithColor", { side: A.t(sideKey(game.turn())) })}</p>`;
            A.localize(textBoard);
        }
        textBoard.addEventListener("toggle", drawTextPosition);
        const viewedFinish = () => record.status !== "in_progress" && playback.cursor === record.moves.length;
        const setButton = (action, disabled, hidden) => {
            const node = el('[data-action="' + action + '"]');
            if (!node) return;
            node.disabled = Boolean(disabled);
            if (hidden !== undefined) node.hidden = hidden;
        };
        function buttonLabel(action, key) {
            const label = el('[data-action="' + action + '"] [data-t]');
            if (label && label.dataset.t !== key) {
                if (action === "play") {
                    const icon = label.parentElement.querySelector("svg");
                    if (icon) icon.outerHTML = A.icon(key === "battle.pause" ? "pause" : "play");
                }
                label.dataset.t = key;
                label.textContent = A.t(key);
            }
        }

        function drawClocks() {
            const dynamic = viewLive(), move = selectedMove();
            const clocks = dynamic ? current.clock.snapshot() : viewedFinish() ? record.finalClocks : move?.clocks ||
                { w: record.control.whiteMs ?? null, b: record.control.blackMs ?? null };
            const onTurn = !viewedFinish() && !variant ? shownFen().split(" ")[1] : null;
            for (const color of ["w", "b"]) {
                const player = el('[data-side="' + color + '"]');
                const clock = A.query(player, "[data-clock]");
                const value = A.clockLabel(clocks[color], dynamic);
                if (clock.textContent !== value) {
                    clock.textContent = value;
                    clock.setAttribute("aria-label", A.t(sideKey(color)) + " " + value);
                }
                clock.hidden = Boolean(variant);
                clock.classList.toggle("active", Boolean(dynamic && current.clock.active === color));
                clock.classList.toggle("low", clocks[color] !== null && clocks[color] < 10000);
                A.query(player,"[data-winner]").hidden = !viewedFinish() || variant || record.result!==A.win(color);
                player.classList.toggle("on-turn", color === onTurn);
                A.query(player, "[data-side-turn]").hidden = color !== onTurn;
            }
        }

        function drawPlayers() {
            const players = A.completed(A.store.data.matches).filter(row => row.arenaId === record.arenaId);
            const upper = flipped ? "w" : "b";
            for (const color of ["w", "b"]) {
                el('[data-player-slot="' + color + '"]').innerHTML =
                    participant(sideOf(record, color), record.arenaId, color, players, color === upper);
            }
            drawClocks();
        }

        const playedScore = A.playedScore;
        function drawAnalysis() {
            const move = selectedMove(), online = viewLive() && current.liveInfo;
            const info = online ? current.liveInfo : move?.info;
            const color = online ? current.liveColor : move?.color;
            const reviewed = playback.cursor > 0 && playback.cursor <= (review?.rows.length || 0);
            const score = reviewed && review.rows[playback.cursor - 1] ? review.rows[playback.cursor - 1].playedScore :
                online ? info?.score : playedScore(move);
            board.setScore(variant ? null : A.whiteScore(score, color));
            el("[data-analysis]").hidden=!!variant;
            const vari = online ? current.liveVariations.filter(Boolean) : move?.variations;
            el("[data-analysis]").innerHTML = renderInfo(info, color, online ? null : move?.why?.best, record, vari);
        }

        function drawChart(visible) {
            const rows = record.moves.slice(0, visible);
            const verified=review?.rows || [];
            const series = ["w","b"].map((side,i)=>({
                name:sideOf(record,side).name+" ("+A.t(sideKey(side))+")",
                color:["#6b8f3f","#97603c"][i], dashed:!!verified.length,
                points:rows.flatMap((move,index)=>move.color===side ? [{x:index+1,
                    y:verified[index] ? null : A.evaluationPoint(playedScore(move),side)}] : [])
            }));
            if (verified.length) series.push({
                name:A.t("review.title"),color:"#3d7553",
                points:rows.slice(0,verified.length).map((move,i)=>({x:i+1,
                    y:A.evaluationPoint(verified[i]?.playedScore,move.color), alert:verified[i]?.grade==="blunder"}))
            });
            A.drawChart(chart, series, { low: -11, high: 11, end: visible, cursor: playback.cursor });
            el("[data-chart-legend]").innerHTML = A.chartLegend(series);
        }

        function chartPly(e) {
            const rect=chart.getBoundingClientRect();
            const x=(e.clientX-rect.left)*chart.width/rect.width;
            return A.clamp(Math.round((x-45)*listedMoves()/(chart.width-58)),0,listedMoves());
        }
        chart.onclick=e=>show("manual",chartPly(e),true);
        chart.onpointermove=e=>{
            const n=chartPly(e), m=record.moves[n-1];
            chart.title=m ? n+" · "+m.san+" · "+A.scoreLabel(A.whiteScore(review?.rows[n-1]?.playedScore ?? playedScore(m),m.color)) : A.t("battle.startPosition");
        };
        const depthPicker=el("[data-depth]");
        depthPicker.value=review?.depth || A.reviewMethod.depth;
        const arrowToggle=el('[name="reviewArrows"]');
        arrowToggle.checked=arrows;
        arrowToggle.onchange=()=>{ arrows=arrowToggle.checked; drawArrows(selectedMove()); };
        depthPicker.onchange=()=>refreshReviewSummary();
        function refreshReviewSummary() {
            const buffered = current && playback.mode === "watch" && playback.cursor < record.moves.length;
            reviewPanel.hidden = record.status === "in_progress" || Boolean(buffered);
            if (reviewPanel.hidden) return;
            A.renderReviewSummary(reviewPanel, record, review, Boolean(job), reviewFailure,
                Boolean(!A.canStartReview() || A.engineStatus !== "ready"));
        }
        const listedMoves = () => current && playback.mode === "watch" ? playback.cursor : record.moves.length;
        function updateStatus() {
            const phase = current?.phase || (record.status === "in_progress" ? "unfinished" : record.status);
            const buffered = current && playback.mode === "watch" && playback.cursor < record.moves.length;
            const outcome = record.status === "finished" ?
                A.t("battle.result." + ({ "1-0": "white", "0-1": "black" }[record.result] || "draw")) : A.t("phase." + phase);
            let phaseText = buffered && !current.live ? A.t("battle.enginesDone") : [
                outcome, record.result && record.result !== "*" ? record.result : "",
                record.termination ? A.t("end." + record.termination) : ""
            ].filter(Boolean).join(" · ");
            if (current?.live && playback.mode==="manual") phaseText+=" · "+A.t("watch.behind",{n:record.moves.length-playback.cursor});
            const phaseNode = el("[data-phase]");
            if (phaseNode.textContent !== phaseText) phaseNode.textContent = phaseText;
            const viewStatus = el("[data-view-status]");
            const viewText = [buffered ? A.t("battle.buffered", { shown: A.num(playback.cursor), total: A.num(record.moves.length) })
                : current && playback.mode === "watch" && current.live ? A.t("battle.watchNote") : "",
                record.control.whiteMs && !variant && (viewLive() ? A.t("battle.clockLive") : A.t("battle.clockSnapshot"))]
                .filter(Boolean).join(" · ");
            if (viewStatus.textContent !== viewText) viewStatus.textContent = viewText;
            const replayLink = el("[data-replay-link]");
            if (replayLink) replayLink.hidden = current.live || buffered || !A.store.data.matches.some(match => match.id === record.id);
            const rating = el("[data-rating-effect]");
            if (record.runtime) el("[data-thread-usage]").textContent = [
                A.t("battle.threadUsage", { count: A.num(record.runtime.threads) }),
                record.runtime.hashMB ? A.t("battle.sharedHash", { hash: A.num(record.runtime.hashMB) }) : ""
            ].filter(Boolean).join(" · ");
            const change = !buffered && A.store.ratings.changes.get(record.id);
            rating.hidden = !change;
            if (change) rating.innerHTML = `<a href="${A.route("leaderboard", record.arenaId)}">${A.txt("rating.arenaElo")} · ${A.escape(A.arenaName(record.arenaId))}</a>
                <span>${A.txt("common.white")} ${A.num(change.w.before)} → ${A.num(change.w.after)}</span>
                <span>${A.txt("common.black")} ${A.num(change.b.before)} → ${A.num(change.b.after)}</span>`;
            for (const view of ["watch", "live"]) {
                const button = el('[data-action="view-' + view + '"]');
                if (button) button.setAttribute("aria-pressed", String(playback.mode === view));
            }
            buttonLabel("view-live", current?.live ? "battle.live" : "battle.goEnd");
            buttonLabel("play", playback.mode !== "manual" ? "battle.pause" : "battle.play");
            const pausable = current?.canPause && ["playing", "loading"].includes(phase);
            setButton("pause", !pausable, A.isAutomated(record));
            setButton("resume", phase !== "paused", phase !== "paused");
            setButton("step", phase !== "paused", phase !== "paused");
            setButton("stop", !current?.live);
            setButton("save", !current || current.live || A.store.data.matches.some(match => match.id === record.id),
                !current || current.autosave);
            buttonLabel("pin",playback.mode==="manual" ? "battle.live" : "watch.pin");
            setButton("pin",false,!current?.live);

            setButton("back", playback.cursor <= 0);
            setButton("forward", playback.cursor >= record.moves.length);
            setButton("first", playback.cursor <= 0);
            setButton("latest", playback.cursor >= record.moves.length && (playback.mode === "live" || replay));
            setButton("play", !record.moves.length);
            setButton("rematch", historicalSelfPlay || !A.matchSlots());
            setButton("restart", A.isAutomated(record) || (!current?.live && !A.matchSlots()), A.isAutomated(record));
            const selfPlayNote = el("[data-self-play-note]");
            if (selfPlayNote) selfPlayNote.hidden = !historicalSelfPlay;
            el('[name="speed"]').disabled = Boolean(current && playback.mode === "live");
            if (current?.error && !buffered) A.formError(root, A.errorText({ message: current.error }));
        }

        const whyPanel=el("[data-why]");
        function rememberWhy() {
            for (const detail of whyPanel.querySelectorAll("details")) whyOpen.set(detail.className,detail.open);
        }
        function drawReason(move) {
            rememberWhy();
            const scroll=whyPanel.querySelector(".table-wrap")?.scrollLeft;
            const focus=whyPanel.contains(document.activeElement) && document.activeElement.closest("details")?.className;
            const fen=playback.cursor>1 ? record.moves[playback.cursor-2].fen : record.initialFen;
            whyPanel.innerHTML=variant ? A.note("watch.variant") : renderWhy(move,fen);
            const table=whyPanel.querySelector(".table-wrap");
            if (table && scroll) table.scrollLeft=scroll;
            for (const detail of whyPanel.querySelectorAll("details")) {
                detail.open=!!whyOpen.get(detail.className);
                if (detail.className===focus) detail.querySelector("summary").focus({preventScroll:true});
            }
        }
        function drawArrows(move) {
            board.grid.querySelector(".review-arrows")?.remove();
            const row=review?.rows[playback.cursor-1];
            if (!arrows || !row || !move || variant) return;
            function point(square) {
                const index=board.cells.get(square).index, i=flipped ? 63-index : index;
                return [(i%8)*100+50, Math.floor(i/8)*100+50];
            }
            function arrow(code,color) {
                const [x,y]=point(code.slice(0,2)),[u,v]=point(code.slice(2,4));
                const angle=Math.atan2(v-y,u-x)*180/Math.PI, len=Math.hypot(u-x,v-y);
                return `<g transform="translate(${x} ${y}) rotate(${angle})" fill="${color}"><path d="M0 -7 H${len-38} V-21 L${len-5} 0 L${len-38} 21 V7 H0Z"/></g>`;
            }
            board.grid.insertAdjacentHTML("beforeend",`<svg class="review-arrows" aria-hidden="true" viewBox="0 0 800 800">
                ${row.best!==move.uci ? arrow(move.uci,"#d97512") : ""}${arrow(row.best,"#156238")}</svg>`);
        }
        function drawPosition(scroll = false) {
            const move = selectedMove(), last = variant ? variant.line[variant.step - 1] : move;
            drawTextPosition();
            const visible = listedMoves(), currSettings = settings();
            el(".battle-grid").style.setProperty("--board-size", currSettings.boardSize + "px");
            board.draw(shownFen(), last, flipped, currSettings);
            drawClocks();
            drawMoves(visible, playback.cursor, review, scroll);
            const position = el("[data-position]");
            const played = move ? A.t("battle.lastMove", { side: A.t(sideKey(move.color)), move: move.san }) : A.t("battle.startPosition");
            position.innerHTML = `<strong>${A.escape(played)}</strong><span>${A.txt(replay ? "battle.moveProgress" : "battle.moveNumber", {
                ply: A.num(playback.cursor), total: A.num(record.moves.length)
            })}</span>`;
            const toolbar = el("[data-variant]");
            toolbar.hidden = !variant;
            if (variant) {
                el("[data-variant-status]").textContent = A.t("review.variant", {
                    step: A.num(variant.step), total: A.num(variant.line.length),
                    move: last?.san || A.t("battle.startPosition")
                });
                setButton("review-back", variant.step <= 0);
                setButton("review-next", variant.step >= variant.line.length);
            }
            position.hidden = Boolean(variant);
            const moveTime = el("[data-move-time]");
            moveTime.hidden = Boolean(variant || !record.control.whiteMs || !Number.isFinite(move?.analysisMs));
            if (!moveTime.hidden) moveTime.textContent = A.t(record.control.incrementMs ? "battle.moveTimeIncrement" : "battle.moveTime", {
                spent: A.num(move.analysisMs / 1000, 2), bonus: A.num(record.control.incrementMs / 1000, 3)
            });
            const captures = el("[data-captures]");
            captures.hidden = Boolean(variant || !record.moves.slice(0, playback.cursor).some(row => row.captured));
            captures.innerHTML = ["w", "b"].map(side => {
                const pieces = record.moves.slice(0, playback.cursor).filter(row => row.captured && row.color === side);
                return pieces.length ? `<span>${tr(sideKey(side))} · ${pieces.map(row =>
                    `<img src="${A.piecePath(A.store.data.settings.pieceStyle,A.opponent(side)+row.captured.toUpperCase())}" alt="${A.txt("piece." + row.captured)}">`).join("")}</span>` : "";
            }).join("");
            drawChart(visible);
            drawReason(move);
            drawArrows(move);
            drawAnalysis();
            refreshReviewSummary();
            A.renderReviewDetail(reviewDetail, record, review, playback.cursor, Boolean(variant));
            updateStatus();
            if (viewLive() && frame === null) frame = requestAnimationFrame(animateClocks);
        }

        function animateClocks(now) {
            if (!viewLive()) { frame = null; return; }
            if (now - lastFrame >= 95) { drawClocks(); lastFrame = now; }
            frame = requestAnimationFrame(animateClocks);
        }

        function playEndSound() {
            if (current && !endSound && viewedFinish() && settings().soundEnd) {
                endSound = true;
                A.liveAudio("end");
                return true;
            }
            return false;
        }

        function drawFrame(automatic) {
            if (replay && automatic && playback.mode === "watch" && playback.cursor === record.moves.length) {
                playback.show("manual", playback.cursor);
                return;
            }
            if (automatic && current && !playEndSound()) {
                const move = selectedMove(), audio = settings();
                if (audio.soundCheck && /[+#]$/.test(move?.san)) A.liveAudio("check");
                else if (audio.soundCapture && move?.captured) A.liveAudio("capture");
                else if (audio.soundMove) A.liveAudio("move");
            }
            drawPosition(automatic);
            if (automatic && viewedFinish()) scheduleNext();
        }

        function show(mode, cursor = playback.cursor, scroll = false) {
            cancelNext();
            variant = null;
            playback.show(mode, cursor, scroll);
        }

        let dirtyRows=0, replacing=false;
        function persistReview() {
            if (!dirtyRows || replacing || !review?.rows.length) return;
            if (current) current.record.review = review;
            dirtyRows=0;
            if (!current || current.autosave || A.store.data.matches.some(match => match.id === record.id)) {
                A.store.saveReview(record, review).catch(() => {
                    if (root.isConnected) A.notice("review.saveError", "warn");
                    dirtyRows++;
                });
            }
        }

        async function startReview(deepen=false) {
            if (job) return;
            if (!A.canStartReview()) A.fail("review.wait");
            const previous=review, depth=deepen ? review.depth : Number(depthPicker.value);
            const restart=!!previous && !deepen && (depth!==previous.depth || !A.reviewMatchesEngine(previous) ||
                previous.rows.length===record.moves.length && previous.rows.every(Boolean));
            const only=deepen ? playback.cursor-1 : null;
            job = new AbortController();
            replacing=restart;
            reviewFailure = null;
            show("manual");
            try {
                await A.runGameReview(record, previous, next => {
                    review = next;
                    if (current && !replacing) current.record.review=next;
                    if (++dirtyRows>=8) persistReview();
                    if (!root.isConnected) return;
                    refreshReviewSummary();
                    drawMoves(listedMoves(), playback.cursor, review, false);
                    drawChart(listedMoves());
                    drawAnalysis();
                    drawArrows(selectedMove());
                    A.renderReviewDetail(reviewDetail, record, review, playback.cursor, Boolean(variant));
                }, job, {depth, restart, only});
                if (job.signal.aborted && restart) review=previous;
            } catch (error) {
                if (restart) review=previous;
                reviewFailure = A.errorText(error);
            } finally {
                if (restart && review===previous) dirtyRows=0;
                replacing=false;
                job = null;
                persistReview();
                if (root.isConnected) drawPosition();
            }
        }

        function showVariant() {
            const row = review?.rows[playback.cursor - 1];
            if (!row) return;
            const fen = playback.cursor === 1 ? record.initialFen : record.moves[playback.cursor - 2].fen;
            const line = A.reviewLine(fen, row.line);
            if (!line?.length) return;
            if (playback.mode !== "manual") playback.show("manual");
            variant = { fen, line, step: 1 };
            drawPosition();
            el('[data-action="review-back"]').focus({ preventScroll: true });
        }
        function leaveVariant() {
            variant = null;
            drawPosition();
            el('[data-action="review-line"]')?.focus({ preventScroll: true });
        }
        const shortcuts = { first: "Home ArrowUp", back: "ArrowLeft", forward: "ArrowRight", latest: "End ArrowDown",
            "review-back": "ArrowLeft", "review-next": "ArrowRight", "review-return": "Escape" };
        for (const [action, keys] of Object.entries(shortcuts)) {
            el('[data-action="' + action + '"]')?.setAttribute("aria-keyshortcuts", keys);
        }
        function navigateByKey(event) {
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
                event.isComposing || event.target.isContentEditable ||
                event.target.closest?.("input, textarea, select, [role=slider], [role=combobox], [role=textbox]") ||
                document.querySelector("dialog[open]")) return;
            const outside = event.target !== document.body && event.target !== root.parentElement && !root.contains(event.target);
            if (outside) return;
            if (event.shiftKey) {
                if (picker && ["ArrowRight","ArrowLeft"].includes(event.key)) {
                    event.preventDefault(); stepTable(event.key==="ArrowRight"?1:-1);
                }
                return;
            }
            const space = event.key===" " && !event.target.closest?.("button,a,summary");
            if (space || event.key==="f" || (event.key==="l" && current)) {
                event.preventDefault();
                el('[data-action="'+(event.key==="f"?"flip":event.key==="l"?"view-live":"play")+'"]').click();
                return;
            }
            const motion = A.playbackKey(event.key);
            if (event.key === "Escape" && variant) {
                event.preventDefault();
                leaveVariant();
            } else if (motion !== null) {
                event.preventDefault();
                if (variant) {
                    variant.step = A.clamp(variant.step + motion, 0, variant.line.length);
                    drawPosition();
                } else show(current && motion===Infinity ? "live" : "manual", A.clamp(playback.cursor + motion, 0, record.moves.length), true);
            } else return;
            const ply = variant?.step ?? playback.cursor;
            const move = variant?.line[ply - 1] || (!variant && record.moves[ply - 1]);
            el("[data-key-position]").textContent = ply ? A.t("battle.keyPosition", { ply: A.num(ply), move: move?.san || "" }) : A.t("battle.first");
        }
        document.addEventListener("keydown", navigateByKey);

        A.onAction(root, async (action, node) => {
            try {
                switch (action) {
                    case "table-prev": stepTable(-1); break;
                    case "table-next": stepTable(1); break;
                    case "pin": show(playback.mode==="manual"?"live":"manual"); break;
                    case "focus-board":
                        el('[data-action="focus-board"]').setAttribute("aria-pressed",document.body.classList.toggle("focus-board"));
                        break;
                    case "flip": flipped = !flipped; drawPlayers(); drawPosition(); break;
                    case "view-live": show("live"); break;
                    case "view-watch": show("watch"); break;
                    case "first": show("manual", 0); break;
                    case "back": show("manual", playback.cursor - 1); break;
                    case "forward": show("manual", playback.cursor + 1); break;
                    case "latest": show(replay ? "manual" : "live", record.moves.length); break;
                    case "go-move":
                        show("manual",Number(node.dataset.ply),true);
                        if (!node.closest("[data-moves]")) board.grid.scrollIntoView({block:"nearest"});
                        break;
                    case "play": {
                        const playing = playback.mode !== "manual";
                        show(playing ? "manual" : "watch", !playing && playback.cursor >= record.moves.length && !current?.live ? 0 : playback.cursor);
                        break;
                    }
                    case "pause": current?.pause(); break;
                    case "resume": current?.resume(false); break;
                    case "step": {
                        show("live");
                        current?.resume(true);
                        break;
                    }
                    case "stop":
                        if (current?.live && await A.confirm("battle.stopConfirm")) current.interrupt("stopped");
                        break;
                    case "restart":
                        if (current?.live && !await A.confirm("battle.restartConfirm")) break;
                        const restarted = await A.restartMatch(current);
                        if (restarted && root.isConnected) location.hash = A.route("battle", restarted.record.id);
                        break;
                    case "save": await current?.save(); A.notice("notice.saved"); break;
                    case "fen": await A.copyText(shownFen(), "battle.fenCopy"); break;
                    case "pgn": A.download("szacharena-" + record.id + ".pgn", A.makePGN(record), "application/x-chess-pgn"); break;
                    case "json": A.exportJSON("match-" + record.id + ".json", A.exportableMatch({ ...record, review }, A.store.ratings)); break;
                    case "review-deep": await startReview(true); break;
                    case "review-start": await startReview(); break;
                    case "review-cancel": job?.abort(); break;
                    case "review-line": showVariant(); break;
                    case "review-return": leaveVariant(); break;
                    case "review-back":
                    case "review-next":
                        if (variant) { variant.step += action === "review-back" ? -1 : 1; drawPosition(); }
                        break;
                    case "rematch": {
                        await A.probeIfNeeded();
                        const plan = {
                            arenaId: record.arenaId, rated: A.ratedFinish(record), initialFen: record.initialFen, control: record.control,
                            white: { ...record.white, engine: A.effectiveEngine(record.white.engine) },
                            black: { ...record.black, engine: A.effectiveEngine(record.black.engine) },
                            speed: playback.speed, seed: record.seed
                        };
                        if (plan.rated && [plan.white, plan.black].some(side => {
                            const player = A.playerById(side.playerId);
                            return !player || player.archived || player.revision !== side.revision || !A.same(player.engine, side.engine);
                        })) {
                            plan.rated = false;
                            A.notice("notice.friendlyRematch");
                        }
                        const match = await A.startMatch(plan);
                        location.hash = A.route("battle", match.record.id);
                        break;
                    }
                }
            } catch (error) { A.formError(root, A.errorText(error)); }
        });

        el('[name="speed"]').addEventListener("change", event => {
            playback.setSpeed(Number(event.target.value));
        });

        const cleanup = A.gameChanged.on(({ kind, match }) => {
            if (current !== match) return;
            if (kind === "info") { if (viewLive()) drawAnalysis(); return; }
            if (kind === "move") {
                playback.sync();
                if (playback.mode !== "live") updateStatus();
                return;
            }
            if (kind === "finish") {
                playEndSound();
                drawPosition();
                scheduleNext();
            } else if (kind === "turn" && viewLive()) drawClocks();
            else updateStatus();
        });
        drawPlayers();
        playback.show(state.mode, state.cursor);
        updateTables();

        return {
            destroy() {
                document.body.classList.remove("focus-board");
                document.removeEventListener("keydown", navigateByKey);
                rememberWhy(); cancelNext(); job?.abort(); persistReview(); cleanup(); cancelAnimationFrame(frame); playback.clear();
            },
            language() {
                el('[name="speed"]').innerHTML = A.speedOptions(playback.speed);
                el("[data-match-control]").textContent = A.controlLabel(record.control);
                drawPlayers();
                drawPosition();
            },
            store(reason) {
                if (["history", "reset", "external", "tournament-delete"].includes(reason) &&
                    !A.matchById(record.id) && !A.store.data.matches.some(match => match.id === record.id)) {
                    A.refreshRoute();
                    return;
                }
                if (reason === "match" && !current?.live) drawPlayers();
                if (["review", "import", "external"].includes(reason) && !job) {
                    const storedReview = A.store.data.matches.find(item => item.id === record.id)?.review;
                    const better = A.preferredReview(review, storedReview);
                    if (better && better !== review) {
                        review = readReview(better) || review;
                        drawPosition();
                        return;
                    }
                }
                if (reason === "settings") drawPosition();
                else updateStatus();
            },
            active() {
                updateTables(); updateStatus(); refreshReviewSummary();
                if (waiting && tables(continuous).length && !document.hidden &&
                    !document.querySelector("dialog[open]")) {
                    cancelNext();
                    stepTable(1,continuous);
                }
            },
            engine: refreshReviewSummary
        };
    };
    A.pages.battle = (root, id) => {
        const match = id === "live" ? A.activeMatch : A.matchById(id);
        if (match) return A.matchView(root, match, false);
        const saved = A.store.data.matches.find(record => record.id === id);
        if (saved) return A.matchView(root, saved, true);
        const arenaId = A.own(A.arenas, id) ? id : A.store.data.settings.arena;
        const defaults = A.pendingSetup || { arenaId };
        A.pendingSetup = null;
        root.innerHTML = `<header class="page-title"><h1>${A.icon("play")}${tr("setup.title")}</h1>
            ${A.linkBtn("nav.arenas", A.route("arenas", arenaId), "", "folder")}</header>
            <p class="page-intro">${tr("setup.intro")}</p>
            ${A.panel("setup.choose", A.setupMarkup(defaults), { icon: "tools" })}
            ${A.panel("setup.rules", '<div class="stack">' + A.note("setup.rankedHint") + A.note("setup.customHint") + "</div>", { icon: "help" })}`;
        const setup = A.bindSetup(root);
        return {
            engine() { setup.update(); }, active() { setup.update(); }, language() { setup.language(); },
            store(reason) { if (reason !== "settings") setup.update(true); }
        };
    };
})(Arena);
