(function (A) {
    "use strict";
    const tr = A.label;
    const symbols = { brilliant: "!!", best: "✓", good: "+", inaccuracy: "?!", mistake: "?", blunder: "??", unrated: "·" };
    A.reviewGrades = Object.keys(symbols);
    const gradeText = grade => "review.grade." + grade;
    A.reviewMark = (row, short = false) => {
        const grade = row?.grade || "unrated";
        const label = A.txt(gradeText(grade));
        return `<span class="review-mark grade-${grade}" title="${label}">${short ? A.escape(symbols[grade]) : label}</span>`;
    };
    A.reviewMarkup = () => A.panel("review.title", `<div class="stack">
        <div class="review-status"><p data-review-status role="status"></p><progress data-review-progress hidden value="0" max="1" data-aria="review.progress"></progress></div>
        <div class="actions">
            ${A.btn("review.start", "review-start", "primary", "chart")}${A.btn("common.cancel", "review-cancel")}
        </div>
        <div data-review-counts hidden></div>
        <div data-review-detail hidden></div>
        <details class="info"><summary>${tr("review.method")}</summary><div class="details-body">
            <p class="subtle">${A.txt("review.methodText", { depth: A.reviewMethod.depth, deeper: A.reviewMethod.confirmationDepth })}</p>
        </div></details>
    </div>`, { id: "postgame-review", icon: "chart" });

    A.renderReviewSummary = (root, record, review, running, failure, blocked) => {
        const total = record.moves.length;
        const done = review?.rows.length || 0;
        const completed = total > 0 && done === total;
        const start = A.query(root, '[data-action="review-start"]');
        const cancel = A.query(root, '[data-action="review-cancel"]');
        const status = A.query(root, "[data-review-status]");
        const progress = A.query(root, "[data-review-progress]");
        const counts = A.query(root, "[data-review-counts]");
        const label = A.query(start, "[data-t]");
        label.dataset.t = done && A.reviewMatchesEngine(review) ? "review.resume" : "review.start";
        label.textContent = A.t(label.dataset.t);
        start.hidden = running || completed || total === 0;
        start.disabled = blocked;
        cancel.hidden = !running;
        const values = { done, total, engine: review?.engineVersion || A.engineBuild };
        status.textContent = A.t(failure || (running ? "review.running" : completed ? "review.complete"
            : blocked ? "review.wait" : done ? "review.partial" : total ? "review.intro" : "review.unavailable"), values);
        progress.hidden = !running && !done;
        progress.max = Math.max(total, 1);
        progress.value = done;
        progress.setAttribute("aria-valuetext", A.t("review.running", values));
        const totals = new Map();
        for (const row of review?.rows || []) {
            const grade = row?.grade || "unrated";
            totals.set(grade, (totals.get(grade) || 0) + 1);
        }
        counts.hidden = !done;
        counts.innerHTML = done ? `<ul class="review-counts">${A.reviewGrades.filter(grade => totals.has(grade)).map(grade =>
            `<li>${A.reviewMark({ grade })} <strong>${A.num(totals.get(grade))}</strong></li>`).join("")}</ul>` : "";
    };

    A.renderReviewDetail = (node, record, review, cursor, previewing) => {
        node.hidden = !review?.rows.length;
        if (node.hidden) { node.replaceChildren(); return; }
        if (cursor === 0) {
            node.innerHTML = A.empty("review.pickMove");
            return;
        }
        if (cursor > review.rows.length) {
            node.innerHTML = A.empty("review.movePending");
            return;
        }
        const row = review.rows[cursor - 1];
        const move = record.moves[cursor - 1];
        const fen = cursor === 1 ? record.initialFen : record.moves[cursor - 2].fen;
        const line = row && A.reviewLine(fen, row.line);
        const color = A.txt(move.color === "w" ? "common.white" : "common.black");
        const title = `<div class="review-move-title"><strong>${color} · ${A.escape(move.san)}</strong>${A.reviewMark(row)}</div>`;
        if (!line?.length) {
            node.innerHTML = title + `<p class="subtle">${tr("review.reason.unrated")}</p>`;
            return;
        }
        node.innerHTML = `${title}
            <dl class="review-values">
                <div><dt>${tr("review.played")}</dt><dd>${A.escape(move.san)} · ${A.escape(A.scoreLabel(row.playedScore))}</dd></div>
                <div><dt>${tr("review.bestLine")}</dt><dd>${A.escape(line[0].san)} · ${A.escape(A.scoreLabel(row.bestScore))}</dd></div>
            </dl>
            <p>${A.txt("review.reason." + row.reason, { loss: A.num(row.lossCp), material: A.num(row.sacrificeCp / 100, 1) })}</p>
            <p class="subtle">${A.txt("review.depth", { depth: row.depth })} · ${tr("review.perspective")}</p>
            <div class="actions">${previewing ? A.btn("review.return", "review-return", "small") :
                A.btn("review.showLine", "review-line", "small", "play")}</div>`;
    };
})(Arena);
