(function (A) {
    "use strict";
    const tr = A.label;
    A.prizeSplitHint = (split, participants) =>
        "prize.split." + (split === "podium" && participants === 2 ? "two" : split);
    A.prizeBudgetMarkup = (budget) =>
        `<div class="metrics prize-budget">${A.prizeComponents
            .map((key) => A.metric("prize.part." + key, A.num(budget[key])))
            .join("")}</div>`;

    function legacyPrizeRows(rows, prize) {
        const byPlace = new Map();
        for (const row of rows) {
            if (!byPlace.has(row.place)) byPlace.set(row.place, []);
            byPlace.get(row.place).push(row);
        }
        return [...byPlace.values()].map((group) => {
            const first = group[0];
            const perPlayer = group.every((row) => row.earnings === first.earnings);
            const players = group
                .map((row) => {
                    const link = A.profileLink(row.side.name, row.side.playerId);
                    return prize && !perPlayer ? link + " (" + A.num(row.earnings) + ")" : link;
                })
                .join(", ");
            let credits = "";
            if (prize) {
                if (!perPlayer)
                    credits = A.txt("prize.groupTotal", {
                        amount: A.num(group.reduce((sum, row) => sum + row.earnings, 0)),
                    });
                else
                    credits =
                        group.length > 1
                            ? A.txt("prize.each", { amount: A.num(first.earnings) })
                            : A.num(first.earnings);
            }
            return [A.placementLabel(first.place, first.lastPlace), players, ...(prize ? [credits] : [])];
        });
    }
    A.prizeTable = function (event, progress, budget) {
        const rows = A.tournamentPlacements(event, progress);
        const headers = ["rating.place", "common.player", ...(event.prize ? ["prize.earnings"] : [])];
        if (!budget) return A.table(headers, legacyPrizeRows(rows, event.prize));
        const components = A.prizeComponents.filter((key) => budget[key]);
        const detailed = components.length > 1;
        const showRate = A.prizePresets[event.prize.split][2] > 0;
        const result = rows.map((row, index) => {
            const placement = A.placementLabel(row.place, row.lastPlace);
            const rate = row.score === null ? A.txt("common.na") : A.percent(row.score / 1000);
            const details = [
                ...(showRate ? [["prize.score", rate]] : []),
                ...(detailed ? components.map((key) => ["prize.part." + key, A.num(row.breakdown[key])]) : []),
            ];
            const mobile = details.length
                ? `<details class="prize-mobile-detail"><summary>${tr("prize.details")}</summary>
                <dl>${details.map(([key, value]) => `<dt>${tr(key)}</dt><dd>${value}</dd>`).join("")}</dl></details>`
                : "";
            return [
                rows[index - 1]?.place === row.place ? `<span class="sr-only">${placement}</span>` : placement,
                A.profileLink(row.side.name, row.side.playerId) + mobile,
                `<strong class="prize-total">${A.num(row.earnings)}</strong>`,
                ...details.map(([, value]) => value),
            ];
        });
        return A.table(
            [
                ...headers,
                ...(showRate ? ["prize.score"] : []),
                ...(detailed ? components.map((key) => "prize.part." + key) : []),
            ],
            result,
            "prize-table"
        );
    };
})(Arena);
