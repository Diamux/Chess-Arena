(function (A) {
    "use strict";
    const files = "abcdefgh";
    const colors = ["#4c7b34", "#99602e", "#557994", "#8d5179", "#536480", "#8a953f"];
    const pieceLabel = (piece) =>
        A.t("piece." + piece.type) + " (" + A.t(piece.color === "w" ? "common.white" : "common.black") + ")";
    A.piecePath = (style, id) =>
        style === "classic" || style === "sepia"
            ? "assets/pieces/" + id + ".png"
            : "assets/pieces/" + style + ".svg#" + id;
    A.Board = class Board {
        constructor(root) {
            this.root = root;
            root.innerHTML =
                '<div class="evaluation" role="img"><div class="white-part"></div></div>' +
                '<div class="chessboard" role="img"><div class="squares"></div></div>';
            this.grid = A.query(root, ".chessboard");
            this.grid.firstElementChild.remove();
            this.bar = A.query(root, ".evaluation");
            this.cells = new Map();
            for (let rank = 8; rank >= 1; rank--) {
                for (let file = 0; file < 8; file++) {
                    const square = files[file] + rank,
                        cell = document.createElement("div");
                    cell.className = "square" + ((rank + file) % 2 ? " dark-square" : "");
                    cell.dataset.square = square;
                    cell.insertAdjacentHTML(
                        "beforeend",
                        '<img alt="" hidden><span aria-hidden="true" class="coordinate rank"></span><span aria-hidden="true" class="coordinate file"></span>'
                    );
                    this.grid.append(cell);
                    this.cells.set(square, {
                        cell,
                        img: cell.firstElementChild,
                        rank: cell.children[1],
                        file: cell.children[2],
                        index: (8 - rank) * 8 + file,
                    });
                }
            }
        }
        draw(fen, last, flipped, settings) {
            const game = new Chess(fen);
            const pieces = new Map(
                game
                    .board()
                    .flat()
                    .filter(Boolean)
                    .map((piece) => [piece.square, piece])
            );
            const king =
                settings.checkHighlight && game.isCheck()
                    ? [...pieces.values()].find((piece) => piece.type === "k" && piece.color === game.turn()).square
                    : null;
            this.root.className = "board-layout " + settings.boardTheme;
            this.root.classList.toggle("sepia", settings.pieceStyle === "sepia" || settings.tint);
            if (settings.boardTheme === "custom") {
                this.root.style.setProperty("--custom-light", settings.lightField);
                this.root.style.setProperty("--custom-dark", settings.darkField);
            }
            this.root.dataset.size = settings.pieceSize;
            this.root.classList.toggle("outside", settings.coordinates && settings.outside);
            this.root.classList.toggle("outlined", settings.outline);
            this.bar.classList.toggle("flipped", flipped);
            this.root.style.setProperty("--board-size", settings.boardSize + "px");
            const description = [A.t(game.turn() === "w" ? "board.white" : "board.black")];
            if (last) description.push(A.t("board.last") + " " + last.from + "–" + last.to);
            if (game.isCheck()) description.push(A.t("board.check"));
            if (this.grid.getAttribute("role") === "img") {
                for (const [square, piece] of pieces) description.push(pieceLabel(piece) + " " + square);
            }
            this.grid.setAttribute("aria-label", description.join(", "));
            for (const [square, view] of this.cells) {
                const { cell, img, rank, file, index } = view;
                const order = flipped ? 63 - index : index;
                cell.style.order = order;
                cell.classList.toggle(
                    "last",
                    Boolean(settings.highlight && last && (last.from === square || last.to === square))
                );
                cell.classList.toggle("check", square === king);
                const piece = pieces.get(square);
                const path = piece ? A.piecePath(settings.pieceStyle, piece.color + piece.type.toUpperCase()) : null;
                if (piece) cell.title = square + " · " + pieceLabel(piece);
                else cell.title = square;
                if (path && img.getAttribute("src") !== path) {
                    const animate =
                        settings.animation &&
                        settings.motion !== "reduce" &&
                        last?.to === square &&
                        this.previousFen &&
                        fen !== this.previousFen &&
                        document.documentElement.dataset.motion !== "reduce" &&
                        !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                    img.src = path;
                    if (animate)
                        img.animate(
                            [
                                { opacity: 0.4, transform: "scale(.91)" },
                                { opacity: 1, transform: "scale(1)" },
                            ],
                            { duration: settings.animationMs }
                        );
                }
                img.hidden = !path;
                rank.dataset.label = settings.coordinates && order % 8 === 0 ? square[1] : "";
                file.dataset.label = settings.coordinates && order >= 56 ? square[0] : "";
            }
            this.previousFen = fen;
        }
        setScore(score) {
            const value = score?.kind === "mate" ? Math.sign(score.value) * 1600 : (score?.value ?? 0);
            const fraction = 50 + 50 * Math.tanh(value / 380);
            this.bar.firstElementChild.style.height = fraction + "%";
            this.bar.setAttribute("aria-label", A.t("battle.whiteEval") + " " + A.scoreLabel(score));
            this.bar.title = this.bar.getAttribute("aria-label");
        }
    };
    A.whiteScore = (score, color) => (score ? { ...score, value: color === "w" ? score.value : -score.value } : null);
    A.evaluationPoint = (score, color) => {
        const white = A.whiteScore(score, color);
        if (!white) return null;
        return white.kind === "mate" ? Math.sign(white.value) * 11 : A.clamp(white.value / 100, -10, 10);
    };
    A.drawChart = (canvas, series, options = {}) => {
        const context = canvas.getContext("2d");
        if (!context) return;
        const w = canvas.width,
            h = canvas.height;
        context.clearRect(0, 0, w, h);
        const points = series.flatMap((row) => row.points).filter((point) => Number.isFinite(point?.y));
        const values = points.map((point) => point.y);
        const low = options.low ?? (values.length ? Math.min(...values) - 5 : 0);
        const high = options.high ?? (values.length ? Math.max(...values) + 5 : 1);
        const end = options.end ?? Math.max(1, ...points.map((point) => point.x));
        const gx = (x) => 45 + (x / Math.max(1, end)) * (w - 58);
        const gy = (y) => 11 + ((high - y) / (high - low || 1)) * (h - 35);
        context.font = "13px Arial";
        context.fillStyle = "#526448";
        context.lineWidth = 1;
        for (const y of [high, (low + high) / 2, low]) {
            const py = gy(y);
            context.strokeStyle = Math.abs(y) < 0.01 ? "#a4b498" : "#e0e8d9";
            context.beginPath();
            context.moveTo(gx(0), py);
            context.lineTo(gx(end), py);
            context.stroke();
            context.fillText(A.num(y, 1), 5, py + 4);
        }
        context.fillText("0", gx(0), h - 5);
        context.textAlign = "right";
        context.fillText(A.num(end), gx(end), h - 5);
        context.textAlign = "left";
        if (!points.length) {
            context.font = "16px Arial";
            context.textAlign = "center";
            context.fillText(A.t("empty.chart"), w / 2, h / 2 - 7);
            context.textAlign = "left";
        }
        if (Number.isFinite(options.cursor) && options.cursor > 0) {
            context.strokeStyle = "#b98c3f";
            context.beginPath();
            context.moveTo(gx(options.cursor), gy(high));
            context.lineTo(gx(options.cursor), gy(low));
            context.stroke();
        }
        for (const [i, line] of series.entries()) {
            context.strokeStyle = line.color || colors[i % colors.length];
            context.fillStyle = context.strokeStyle;
            context.setLineDash(line.dashed ? [5, 4] : []);
            context.lineWidth = 2;
            context.beginPath();
            let first = true;
            for (const point of line.points) {
                if (!point || !Number.isFinite(point.y)) {
                    first = true;
                    continue;
                }
                if (first) context.moveTo(gx(point.x), gy(point.y));
                else context.lineTo(gx(point.x), gy(point.y));
                first = false;
            }
            context.stroke();
            context.setLineDash([]);
            for (const [j, point] of line.points.entries()) {
                if (!Number.isFinite(point?.y)) continue;
                if (!point.alert && (Number.isFinite(line.points[j - 1]?.y) || Number.isFinite(line.points[j + 1]?.y)))
                    continue;
                context.fillStyle = point.alert ? "#aa3528" : context.strokeStyle;
                context.beginPath();
                context.arc(gx(point.x), gy(point.y), point.alert ? 5 : 3, 0, Math.PI * 2);
                context.fill();
            }
        }
    };
    A.chartLegend = (series) =>
        `<div class="chart-legend">${series
            .map(
                (row, i) =>
                    `<span class="plot-label" style="--plot-color:${row.color || colors[i % colors.length]}">${A.escape(row.name)}</span>`
            )
            .join("")}</div>`;
})(Arena);
