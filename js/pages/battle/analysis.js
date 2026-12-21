(function (A) {
    "use strict";
    const tr = A.label;
    const order = ["depth", "seldepth", "nodes", "nps", "time", "hashfull", "multipv", "wdl"];
    function renderWhy(move, fen) {
        const why = move?.why;
        if (!why) return A.empty("empty.why");
        const line = (key, value) => `<div><dt>${A.txt(key)}</dt><dd>${A.escape(value)}</dd></div>`;
        const names = new Map(new Chess(fen).moves({ verbose: true }).map((m) => [A.uciMove(m), m.san]));
        const traits = Object.entries(why.traits)
            .filter(([, value]) => value)
            .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        const candidates = why.candidates.length
            ? `<details class="info reason-details"><summary>${tr("battle.candidates")}</summary>
            ${A.table(
                ["battle.move", "battle.eval", "battle.loss", "battle.why"],
                why.candidates.map((row) => [
                    A.escape(names.get(row.uci) || row.uci),
                    A.escape(A.scoreLabel(row.score)),
                    A.num(row.loss),
                    A.txt("why." + row.reason),
                ])
            )}
            </details>`
            : A.note("watch.noCandidates");
        return `<p class="subtle">${tr("why." + why.reason)} · ${tr("review.perspective")}</p><dl class="detail-list reason-row">
            ${line("battle.engineBest", (names.get(why.best) || why.best) + " · " + A.scoreLabel(why.bestScore))}
            ${line("battle.chosen", move.san + " · " + A.scoreLabel(why.selectedScore))}
            ${line("battle.loss", A.num(why.loss))}
            </dl>
            ${
                traits.length
                    ? "<p>" +
                      traits
                          .slice(0, 2)
                          .map(([k, v]) => A.txt("trait." + k) + " " + A.signed(v))
                          .join(" · ") +
                      "</p>"
                    : ""
            }
            <details class="info"><summary>${tr("ui.advanced")}</summary><dl class="detail-list reason-row">
            ${line("battle.bonus", A.signed(why.bonus))}
            ${line("battle.risk", A.num(why.risk))}
            ${line("battle.noise", A.signed(why.noise))}
            ${
                why.decision
                    ? line("evo.plan", A.t("plan." + why.decision.plan)) +
                      line("evo.choices", [why.decision.choices, why.decision.rows, why.decision.legal].join(" / ")) +
                      ["philosophy", "specialty", "strategy", "learned"]
                          .map((k) => line("evo." + k, A.signed(why.decision[k])))
                          .join("")
                    : ""
            }
            </dl>
            ${traits.length ? '<dl class="detail-list">' + traits.map(([trait, value]) => line("trait." + trait, A.signed(value))).join("") + "</dl>" : ""}
            ${candidates}</details>`;
    }
    function renderInfo(info, color, best, record, variations) {
        if (!info) return A.empty("empty.analysis");
        const side = color === "w" ? record.white : record.black,
            sideKey = color === "w" ? "common.white" : "common.black";
        const line = (key, value) => `<div><dt>${tr(key)}</dt><dd>${A.escape(value)}</dd></div>`;
        return `<strong>${A.escape(side.name)} · ${A.txt(sideKey)}</strong>
            <dl class="analysis-metrics">
                ${line("battle.eval", A.scoreLabel(A.whiteScore(info.score, color)))}
                ${line("battle.engineBest", best || A.t("common.na"))}
                ${order
                    .map((key) =>
                        line(
                            "uci." + key,
                            key === "wdl"
                                ? info.wdl?.map((x) => A.num(x / 10, 1) + "%").join(" / ") || A.t("common.na")
                                : key === "multipv"
                                  ? A.num(variations?.length || info.multipv)
                                  : A.num(info[key])
                        )
                    )
                    .join("")}
            </dl>
            ${
                variations?.length
                    ? variations
                          .slice(0, 12)
                          .map(
                              (row) =>
                                  `<div class="variation">${A.num(row.multipv || 1)}. ${A.escape(A.scoreLabel(A.whiteScore(row.score, color)))} · ${A.escape(row.pv?.slice(0, 8).join(" ") || "")}</div>`
                          )
                          .join("")
                    : info.pv?.length
                      ? '<div class="variation">' + A.escape(info.pv.slice(0, 8).join(" ")) + "</div>"
                      : ""
            }
            <div class="subtle">${tr("battle.evalHint")}</div>`;
    }
    A.battleAnalysis = { renderWhy, renderInfo };
})(Arena);
