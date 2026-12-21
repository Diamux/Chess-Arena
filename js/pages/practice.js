(function (A) {
    "use strict";
    A.pages.practice = (root) => {
        root.innerHTML = A.panel(
            "nav.practice",
            `<div class="practice stack">
            <p>${A.label("practice.hint")}</p>
            <strong role="status"></strong><div data-board></div>
            <div class="actions">${A.field(
                "practice.promote",
                "<select>" +
                    ["q", "r", "b", "n"].map((piece) => A.keyOption(piece, "piece." + piece, "q")).join("") +
                    "</select>"
            )}
                ${A.btn("practice.new", "restart", "primary")}${A.linkBtn("nav.settings", "#settings")}</div>
            <p data-history></p></div>`,
            { icon: "play" }
        );
        const board = new A.Board(root.querySelector("[data-board]"));
        board.grid.setAttribute("role", "group");
        let game, from, last, engine, error;
        function draw() {
            const settings = A.store.data.settings;
            board.draw(game.fen(), last, false, settings);
            const targets = new Set(from ? game.moves({ square: from, verbose: true }).map((m) => m.to) : []);
            for (const [square, { cell }] of board.cells) {
                cell.classList.toggle("selected", square === from);
                cell.classList.toggle("target", targets.has(square));
                cell.setAttribute("aria-pressed", String(square === from));
                cell.setAttribute("aria-label", cell.title + (targets.has(square) ? " · " + A.t("board.legal") : ""));
            }
            const result = game.isCheckmate() ? A.win(A.opponent(game.turn())) : "½–½";
            root.querySelector("strong[role=status]").textContent = error
                ? A.t("error.engineUnavailable")
                : game.isGameOver()
                  ? A.t("practice.result") + " · " + result
                  : game.turn() === "b"
                    ? A.t("practice.thinking")
                    : (settings.profileName || A.t("practice.guest")) + " · " + A.t("practice.turn");
            root.querySelector("[data-history]").textContent = game.history().join(" ");
        }
        async function respond() {
            const current = game;
            try {
                if (!engine) {
                    engine = new A.Stockfish(false);
                    await engine.init({
                        ...A.defaults.engine,
                        strengthMode: "skill",
                        skillLevel: 6,
                        multiPV: 1,
                        hashMB: 8,
                    });
                }
                if (game !== current) return;
                const moves = game.history({ verbose: true }).map(A.uciMove);
                const reply = await engine.analyze({
                    position: "position startpos moves " + moves.join(" "),
                    go: "go movetime 500",
                    expected: 1,
                    generation: moves.length,
                    timeout: 5000,
                });
                if (game !== current) return;
                last = A.playUci(game, reply.bestmove);
                error = !last;
            } catch {
                if (game !== current) return;
                error = true;
            }
            draw();
        }
        function select(square) {
            if (error || game.turn() !== "w" || game.isGameOver()) return;
            const move =
                from &&
                game
                    .moves({ square: from, verbose: true })
                    .find(
                        (m) => m.to === square && (!m.promotion || m.promotion === root.querySelector("select").value)
                    );
            if (move) {
                last = game.move(move);
                from = null;
                draw();
                if (!game.isGameOver()) void respond();
            } else {
                from = game.get(square)?.color === "w" && from !== square ? square : null;
                draw();
            }
        }
        for (const [square, { cell }] of board.cells) {
            cell.tabIndex = square === "e2" ? 0 : -1;
            cell.onfocus = () => {
                board.grid.querySelector('[tabindex="0"]').tabIndex = -1;
                cell.tabIndex = 0;
            };
            cell.setAttribute("role", "button");
            cell.onclick = () => {
                cell.focus();
                select(square);
            };
            cell.onkeydown = (e) => {
                const x = square.charCodeAt(0),
                    y = Number(square[1]);
                const next = {
                    ArrowLeft: [x - 1, y],
                    ArrowRight: [x + 1, y],
                    ArrowDown: [x, y - 1],
                    ArrowUp: [x, y + 1],
                    Home: [97, y],
                    End: [104, y],
                }[e.key];
                if (next) {
                    e.preventDefault();
                    board.cells.get(String.fromCharCode(next[0]) + next[1])?.cell.focus();
                }
                if (e.key === "Escape") {
                    from = null;
                    draw();
                }
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    select(square);
                }
            };
        }
        function close() {
            game = null;
            engine?.close();
            engine = null;
        }
        function restart() {
            close();
            game = new Chess();
            last = from = error = null;
            draw();
        }
        root.querySelector('[data-action="restart"]').onclick = restart;
        restart();
        return { language: draw, destroy: close };
    };
})(Arena);
