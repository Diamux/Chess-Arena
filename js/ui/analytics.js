(function (A) {
    "use strict";
    const tr = A.label,
        ratio = A.ratio,
        esc = A.escape,
        num = A.num;
    const label = (keys) => keys.map((k) => A.t(k));
    const format = (v) => (typeof v === "number" ? num(v, 2) : esc(v ?? "—"));
    const table = (keys, rows) =>
        A.table(
            keys,
            rows.map((row) => row.map(format))
        );
    const columns = ["stats.games", "lab.white", "stats.draws", "lab.black", "stats.avgMoves"];
    const list = (map, name = (x) => x) =>
        A.orderedRows(map).map((r) => [name(r.key), r.games, r.wins, r.draws, r.losses, ratio(r.plies, r.games * 2)]);
    const styleKeys = [
        "common.style",
        "stats.games",
        "stats.wins",
        "stats.draws",
        "stats.losses",
        "report.score",
        "lab.checks",
        "lab.takes",
        "lab.castle",
        "lab.promotions",
        "club.samples",
        "lab.changes",
        "lab.loss",
        "lab.check100",
        "lab.trade100",
        "lab.offer100",
        "lab.only",
    ];
    const styles = (data) =>
        A.orderedRows(data.styles).map((r) => [
            A.styleName(r.key),
            r.games,
            r.wins,
            r.draws,
            r.losses,
            A.pointsPct(r),
            ratio(r.checks, r.games),
            ratio(r.takes, r.games),
            ratio(100 * r.castle, r.games),
            r.promotions,
            r.samples,
            ratio(100 * r.changes, r.samples),
            ratio(r.loss, r.lossesCp),
            ratio(100 * r.checks, r.turns),
            ratio(100 * r.recaptures, r.tracked),
            ratio(100 * r.offers, r.tracked),
            ratio(100 * r.single, r.choices),
        ]);
    const metric = (key, n) => A.metric(key, num(n, 1));
    A.formPanel = (games, id) => {
        if (!games.length) return "";
        const { ratings, upset, qualified, form } = A.playerForm(games, id, A.store.ratings.changes);
        const rival = (r) => A.profileLink(r.name, r.key) + " · " + A.pointsPct(r) + "% (" + r.games + ")";
        return `<div class="stack"><h3>${tr("lab.form")}</h3>
            <div class="actions">${[10, 20, 50]
                .map((n) => {
                    const last = form.slice(-n);
                    return `<span class="badge">${n} · ${A.percent(last.reduce((a, b) => a + b, 0) / last.length)} (${last.length})</span>`;
                })
                .join("")}</div>
            ${
                ratings.size
                    ? table(
                          ["common.arena", "lab.low", "rating.peak", "report.delta", "report.opponent"],
                          [...ratings].map(([key, r]) => [
                              A.arenaName(key),
                              Math.round(r.min),
                              Math.round(r.max),
                              Math.round(r.last - r.first),
                              Math.round(r.sum / r.count),
                          ])
                      )
                    : ""
            }
            ${upset ? `<p>${tr("lab.upset")} · ${A.matchLink(upset.m)} (+${num(upset.gap)} Elo)</p>` : ""}
            ${qualified.length ? `<p>${tr("lab.hard")} · ${rival(qualified[0])}<br>${tr("lab.easy")} · ${rival(qualified.at(-1))}</p>` : ""}</div>`;
    };
    A.activity = (data, period) => {
        const points = [];
        for (let i = period - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            points.push([A.date(d.toISOString()), data.days.get(d.toDateString()) || 0]);
        }
        const max = Math.max(1, ...points.map((p) => p[1]));
        return `<div class="actions"><strong>${tr("lab.activity")}</strong>${[7, 30, 90]
            .map(
                (n) =>
                    `<button type="button" class="btn small ${n === period ? "primary" : ""}" data-action="period" data-days="${n}">${n}</button>`
            )
            .join("")}</div>
            <div class="day-bars">${points.map(([date, count]) => `<span title="${esc(date)} · ${count}" style="height:${(count * 100) / max}%"></span>`).join("")}</div>
            <div class="day-labels"><span>${points[0][0]}</span><b>${tr("stats.games")} · ${num(points.reduce((sum, p) => sum + p[1], 0))}</b><span>${points.at(-1)[0]}</span></div>`;
    };
    A.recordTable = (data, events, scope) => {
        const records = Object.entries(data.records).map(([key, { n, match, side }]) => [
            tr("lab." + key),
            num(n, 1),
            side ? A.profileLink(side.name, side.playerId) : "",
            A.matchLink(match),
        ]);
        if (!scope) {
            const players = new Map();
            for (const event of events)
                for (const r of A.tournamentPlacements(event)) {
                    const row = players.get(r.side.playerId) || { side: r.side, titles: 0, cash: 0 };
                    row.titles += Number(r.place === 1);
                    row.cash += r.earnings;
                    players.set(r.side.playerId, row);
                }
            for (const key of ["titles", "cash"]) {
                const top = [...players.values()].sort((a, b) => b[key] - a[key])[0];
                if (top?.[key])
                    records.push([
                        tr("lab." + key),
                        num(top[key]),
                        A.profileLink(top.side.name, top.side.playerId),
                        "",
                    ]);
            }
        }
        return A.table(["lab.records", "history.result", "common.player", "history.match"], records);
    };
    A.statViews = [
        "lab.overview",
        "nav.players",
        "nav.arenas",
        "stats.openings",
        "arena.styles",
        "club.pairs",
        "nav.tournaments",
        "lab.records",
    ];
    A.explore = (tab, selection, period, page) => {
        const { data: d, matches, groups, filters, group } = selection;
        if (!matches.length) return A.empty("empty.filter");
        const t = d.totals,
            n = matches.length;
        if (tab === 0) {
            const rows = list(d.tempos),
                sum = (i) => rows.reduce((v, r) => v + r[i], 0);
            return `<div class="metrics">${metric("stats.games", n)}${metric("nav.players", d.players.size)}${metric("report.plies", t.plies)}${metric("lab.hours", t.seconds / 3600)}</div>
                ${A.detailList([
                    ["lab.white", num(sum(2)) + " · " + A.percent(sum(2) / n)],
                    ["stats.draws", num(sum(3)) + " · " + A.percent(sum(3) / n)],
                    ["lab.black", num(sum(4)) + " · " + A.percent(sum(4) / n)],
                    ["stats.avgMoves", num(t.plies / n / 2, 1)],
                    ["stats.avgAnalysis", num(t.ms / t.timed, 1)],
                    ["end.checkmate", num(t.mates)],
                    ["lab.flags", num(t.flags)],
                    ["lab.tempo", rows[0][0]],
                ])}
                ${A.activity(d, period)}`;
        }
        if (tab === 1) {
            const rows = groups.players;
            const pager = A.paginate(rows, page, 32);
            return (
                A.table(
                    [
                        "common.player",
                        "player.revision",
                        "common.arena",
                        "club.target50",
                        "stats.games",
                        "stats.winRate",
                        "report.score",
                        "report.delta",
                    ],
                    pager.rows.map((r) => [
                        A.profileLink(r.side.name, r.side.playerId),
                        num(r.side.revision),
                        esc(A.arenaName(r.arena)),
                        tr("target." + r.state),
                        num(r.games),
                        A.percent(r.wins / r.games),
                        A.percent((r.wins + r.draws / 2) / r.games),
                        r.rated ? A.signed(r.delta, 1) : "—",
                    ])
                ) + pager.html
            );
        }
        if (tab === 2)
            return (
                table(["common.arena", ...columns], list(d.arenas, A.arenaName)) +
                table(["common.tempo", ...columns], list(d.tempos))
            );
        if (tab === 3) {
            const pager = A.paginate(list(d.openings), page, 32);
            return A.note("lab.book") + table(["stats.openings", ...columns], pager.rows) + pager.html;
        }
        if (tab === 4) {
            const keys = [...new Set([...d.matrix.keys(), ...[...d.matrix.values()].flatMap((r) => [...r.keys()])])];
            return (
                table(styleKeys, styles(d)) +
                A.note("lab.proxy") +
                A.note("lab.matrix") +
                A.table(
                    ["common.style", ...keys.map((k) => "style." + k)],
                    [...d.matrix].map(([k, row]) => [
                        esc(A.styleName(k)),
                        ...keys.map((key) => {
                            const r = row.get(key);
                            return r
                                ? `<span class="matrix-cell" title="${r.games}">${num(A.pointsPct(r), 1)}% <small>(${r.games})</small></span>`
                                : "—";
                        }),
                    ])
                )
            );
        }
        if (tab === 5)
            return (
                table(A.comparisonKeys, groups.comparison) +
                A.note("report.note") +
                A.detailList([
                    ["lab.median", num(t.median, 1)],
                    ["lab.max", num(t.maxGap, 1)],
                    ["lab.rematch", A.percent(t.repeats / n)],
                    ["lab.opponents", num(t.opponents, 1)],
                    ["lab.favorite", A.percent(t.favorites / t.decisive)],
                    ["lab.surprise", A.percent(t.upsets / t.decisive)],
                    ["lab.wait", num(t.waits / t.waitSamples / 1000, 2)],
                    ["lab.range", num(t.ranges / t.rangeSamples, 1)],
                ]) +
                A.note("lab.queueNote")
            );
        if (tab === 6) {
            const pager = A.paginate(A.orderedRows(d.events), page, 32);
            return pager.rows.length
                ? A.table(
                      ["tournament.name", ...columns.slice(0, 4)],
                      pager.rows.map((r) => [
                          `<a href="${A.route("tournaments", r.key)}">${esc(A.tournamentById(r.key)?.name || r.key)}</a>`,
                          r.games,
                          r.wins,
                          r.draws,
                          r.losses,
                      ])
                  ) + pager.html
                : A.empty("empty.filter");
        }
        return A.recordTable(d, A.store.data.tournaments, group || Object.values(filters).some(Boolean));
    };
    A.extraSheets = (data) => [
        [A.t("stats.openings"), [label(["stats.openings", ...columns]), ...list(data.openings)]],
        [A.t("arena.styles"), [label(styleKeys), ...styles(data)]],
    ];
})(Arena);
