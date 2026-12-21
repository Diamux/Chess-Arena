(function (A) {
    "use strict";
    const tr = A.label;
    function tileMarkup(match) {
        const { record } = match,
            event = record.event && A.tournamentById(record.event.tournamentId);
        const queue = A.queueById(A.queueIdFor(record));
        const source = event
            ? `<a href="${A.route("tournaments", event.id)}">${A.escape(event.name)}</a>`
            : queue
              ? `<a href="${A.route("queues", queue.id)}">${A.escape(A.queueName(queue))}</a>`
              : tr("live." + A.gameSource(record));
        const player = (snapshot, color) => {
            const light = color === "w";
            return `<div class="tile-player ${light ? "white" : "black"}" data-tile-color="${color}">
                <span class="tile-color">${tr(light ? "common.white" : "common.black")}</span>
                <strong>${A.dot(snapshot)}${A.escape(snapshot.name)} <span class="turn-badge" data-tile-turn hidden>${tr("battle.onTurn")}</span></strong>
                <span class="tile-clock">∞</span>
            </div>`;
        };
        return `<article class="live-tile" data-table-id="${record.id}">
            <div class="tile-meta">
                <strong>${A.escape(A.arenaName(record.arenaId))} · ${A.escape(A.controlLabel(record.control))}</strong>
                <span class="badge${record.rated ? " gold" : ""}">${tr(record.rated ? "mode.rated" : "mode.friendly")}</span>
            </div>
            ${player(record.black, "b")}
            <div class="lobby-board-frame"><div data-mini-board></div></div>
            ${player(record.white, "w")}
            <div class="tile-footer">
                <div><strong data-tile-status></strong><div class="subtle">${source}${A.targetNote(record)}</div></div>
                <a class="btn primary small" href="${A.route("battle", record.id)}" aria-label="${A.txt(
                    "live.watchGame",
                    {
                        white: record.white.name,
                        black: record.black.name,
                    }
                )}">${A.icon("play")}${tr("live.watch")}</a>
            </div>
        </article>`;
    }

    A.mountLiveTables = (grid) => {
        const tiles = new Map();
        let timer = null;
        const viewport =
            typeof IntersectionObserver === "function"
                ? new IntersectionObserver(
                      (entries) => {
                          for (const entry of entries) {
                              const tile = tiles.get(entry.target.dataset.tableId);
                              if (!tile) continue;
                              tile.visible = entry.isIntersecting;
                              if (!tile.visible) releaseBoard(tile);
                          }
                          update();
                      },
                      { rootMargin: "120px" }
                  )
                : null;
        function releaseBoard(tile) {
            if (!tile.board) return;
            tile.holder.replaceChildren();
            tile.holder.removeAttribute("style");
            tile.board = null;
            tile.fen = null;
        }
        function add(match) {
            const template = document.createElement("template");
            template.innerHTML = tileMarkup(match);
            const shell = template.content.firstElementChild;
            const players = ["w", "b"].map((color) => {
                const row = A.query(shell, '[data-tile-color="' + color + '"]');
                return { color, row, clock: A.query(row, ".tile-clock"), turn: A.query(row, "[data-tile-turn]") };
            });
            const tile = {
                match,
                shell,
                players,
                holder: A.query(shell, "[data-mini-board]"),
                board: null,
                fen: null,
                visible: !viewport,
                status: A.query(shell, "[data-tile-status]"),
            };
            A.query(shell, ".tile-footer .btn").addEventListener("click", () => {
                match.viewer.mode = "live";
                match.viewer.filters = { ...A.liveView };
            });
            grid.append(shell);
            tiles.set(match.record.id, tile);
            viewport?.observe(shell);
        }
        function assign(node, text) {
            if (node.textContent !== text) node.textContent = text;
        }
        function update() {
            if (!tiles.size || document.hidden) return;
            const settings = { ...A.store.data.settings, coordinates: false, animation: false };
            const compact = grid.classList.contains("compact");
            for (const tile of tiles.values()) {
                if (!tile.visible) continue;
                const { match } = tile;
                const last = match.record.moves.at(-1),
                    fen = last?.fen || match.record.initialFen;
                if (compact) releaseBoard(tile);
                else if (fen !== tile.fen) {
                    tile.board ??= new A.Board(tile.holder);
                    tile.fen = fen;
                    tile.board.draw(fen, last, false, settings);
                }
                const phase = A.t("phase." + match.phase);
                const progress = last
                    ? " · " + A.t("battle.moveNumber", { ply: A.num(match.record.moves.length) })
                    : "";
                assign(tile.status, phase + progress);
                const clocks = match.clock.snapshot(),
                    playing = match.phase === "playing" && match.game.turn();
                for (const { color, row, clock, turn } of tile.players) {
                    assign(clock, A.clockLabel(clocks[color], match.clock.timed));
                    row.classList.toggle("on-turn", color === playing);
                    turn.hidden = color !== playing;
                }
            }
        }
        function stopTimer() {
            clearInterval(timer);
            timer = null;
        }
        const clear = () => {
            viewport?.disconnect();
            grid.replaceChildren();
            tiles.clear();
            stopTimer();
        };
        return {
            show(games) {
                const visible = new Set(games.map((match) => match.record.id));
                for (const [id, tile] of tiles) {
                    if (visible.has(id)) continue;
                    viewport?.unobserve(tile.shell);
                    tile.shell.remove();
                    tiles.delete(id);
                }
                for (const match of games) if (!tiles.has(match.record.id)) add(match);
                if (tiles.size && timer === null) timer = setInterval(update, 100);
                else if (!tiles.size) stopTimer();
                update();
            },
            language: clear,
            redraw() {
                for (const tile of tiles.values()) tile.fen = null;
                update();
            },
            destroy: clear,
        };
    };

    A.pages.live = (root) => {
        root.innerHTML = `<header class="page-title"><h1>${A.icon("play")}${tr("nav.live")}</h1>
            <div class="actions">${A.linkBtn("tournament.new", "#tournaments/new", "", "cup")}
                ${A.linkBtn("setup.newMatch", "#battle", "primary", "add")}</div></header>
            <section class="autoplay-bar" data-autoplay-bar>
                <div><strong>${tr("autoplay.title")}</strong><p data-autoplay-state role="status"></p></div>
                <div class="actions">${A.linkBtn("queue.manage", "#queues", "small", "cog")}</div>
            </section>
            <div class="live-filters">
                <strong data-live-count></strong>
                ${A.field("common.arena", `<select name="arena">${A.keyOption("", "common.all", "")}${A.arenaOptions("")}</select>`)}
                ${A.sourceFilter()}
                ${A.field("queue.filter", '<select name="queue"></select>')}
                ${A.toggle("compact", "live.compact", Boolean(A.liveView?.compact))}
            </div>
            <div class="live-grid" data-live-grid></div>
            <div data-live-empty></div>
            ${A.panel("live.recent", "<div data-live-recent></div>", {
                icon: "archive",
                flush: true,
                extra: '<a href="#history">' + tr("nav.history") + "</a>",
            })}`;
        const el = (selector) => A.query(root, selector);
        const grid = el("[data-live-grid]"),
            tables = A.mountLiveTables(grid);
        const filters = el(".live-filters");
        const queueFilter = el('[name="queue"]'),
            originFilter = el('[name="source"]');
        function queueOptions(selected = queueFilter.value) {
            queueFilter.innerHTML =
                A.keyOption("", "common.all", selected) +
                A.store.data.queues.map((queue) => A.option(queue.id, A.queueName(queue), selected)).join("");
            queueFilter.closest("label").hidden = !A.store.data.queues.length;
        }
        const setStatus = () => {
            const status = el("[data-autoplay-state]"),
                message = A.queueSummary();
            if (status.textContent !== message) status.textContent = message;
        };
        el('[name="arena"]').value = A.liveView?.arena || "";
        originFilter.value = A.liveView?.source || "";
        queueOptions(A.liveView?.queue || "");
        function changeTiles() {
            const arena = el('[name="arena"]').value,
                source = originFilter.value,
                queue = queueFilter.value;
            const compact = el('[name="compact"]').checked;
            A.liveView = { arena, source, queue, compact };
            grid.classList.toggle("compact", compact);
            const live = A.liveMatches();
            const sorted = live.filter(
                (match) =>
                    (!arena || match.record.arenaId === arena) &&
                    (!source || A.gameSource(match.record) === source) &&
                    (!queue || A.queueIdFor(match.record) === queue)
            );
            tables.show(sorted);
            el("[data-live-count]").textContent = A.t("live.counter", {
                count: A.num(live.length),
                max: A.num(A.tableLimit()),
            });
            el("[data-live-empty]").innerHTML = sorted.length
                ? ""
                : A.empty(live.length ? "live.noFilter" : "live.empty");
            setStatus();
        }
        const recently = () => {
            const games = A.completed(A.store.data.matches).sort(A.byFinish).reverse();
            el("[data-live-recent]").innerHTML = A.matchRows(games, "empty.matches", 12);
        };
        const statusTimer = setInterval(setStatus, 1500);
        filters.addEventListener("change", (event) => {
            if (event.target === queueFilter && queueFilter.value) originFilter.value = "autoplay";
            if (event.target === originFilter && originFilter.value !== "autoplay") queueFilter.value = "";
            changeTiles();
        });
        changeTiles();
        recently();
        return {
            destroy() {
                tables.destroy();
                clearInterval(statusTimer);
            },
            active: changeTiles,
            engine: setStatus,
            language() {
                tables.language();
                queueOptions();
                changeTiles();
                recently();
            },
            store(reason) {
                if (reason === "settings") {
                    tables.redraw();
                    changeTiles();
                }
                if (["queues", "import", "external", "reset"].includes(reason)) {
                    tables.language();
                    queueOptions();
                    changeTiles();
                }
                if (["match", "import", "external", "history", "reset"].includes(reason)) recently();
                setStatus();
            },
        };
    };
})(Arena);
