(function (A) {
    "use strict";
    const round = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
    const score = (row) => (row.wins + row.draws / 2) / row.games;
    const headings = (keys) => keys.split(" ").map((key) => A.t(key));
    const stateName = (state) => A.t("target." + state);
    const gap = (change) => (change ? Math.abs(change.w.before - change.b.before) : null);

    // Group by rating pool and revision. Pooling both sides first would always give 50%.
    A.reportGroups = (matches, sides, changes) => {
        const players = new Map(),
            modes = new Map();
        for (const match of matches) {
            const state = A.targetState(match),
                change = changes.get(match.id);
            if (!modes.has(state)) modes.set(state, { state, games: 0, draws: 0, rated: 0, gap: 0, deviations: [] });
            const mode = modes.get(state);
            mode.games++;
            if (match.result === "1/2-1/2") mode.draws++;
            if (change) {
                mode.gap += gap(change);
                mode.rated++;
            }
            for (const [color, side] of sides.get(match.id)) {
                const key = JSON.stringify([state, match.arenaId, side.playerId || side.name, side.revision]);
                if (!players.has(key))
                    players.set(key, {
                        state,
                        arena: match.arenaId,
                        side,
                        games: 0,
                        wins: 0,
                        draws: 0,
                        losses: 0,
                        white: 0,
                        rated: 0,
                        opponent: 0,
                        delta: 0,
                        plies: 0,
                    });
                const row = players.get(key);
                row.games++;
                row[A.outcomeFor(match, color)]++;
                row.plies += match.moves.length;
                if (color === "w") row.white++;
                if (change) {
                    row.rated++;
                    row.opponent += change[color === "w" ? "b" : "w"].before;
                    row.delta += change[color].delta;
                }
            }
        }
        for (const row of players.values()) {
            if (row.games >= 5) modes.get(row.state).deviations.push(Math.abs(score(row) - 0.5));
        }
        const comparison = [...modes.values()].map((m) => [
            stateName(m.state),
            m.games,
            round((100 * m.draws) / m.games),
            round(m.gap / m.rated),
            m.deviations.length,
            round((100 * m.deviations.reduce((a, b) => a + b, 0)) / m.deviations.length),
        ]);
        return { players: [...players.values()], comparison };
    };
    A.comparisonKeys = [
        "club.target50",
        "stats.games",
        "stats.drawRate",
        "report.gap",
        "report.samples",
        "report.distance",
    ];
    A.playerRows = (players) => [
        headings(
            "common.player report.id player.revision common.style common.arena club.target50 stats.games stats.wins stats.draws stats.losses stats.winRate report.score common.white common.black stats.avgMoves report.rated report.opponent report.delta"
        ),
        ...players.map((r) => [
            r.side.name,
            r.side.playerId,
            r.side.revision,
            A.styleLabel(r.side.personality),
            A.arenaName(r.arena),
            stateName(r.state),
            r.games,
            r.wins,
            r.draws,
            r.losses,
            round((100 * r.wins) / r.games),
            round(100 * score(r)),
            r.white,
            r.games - r.white,
            round(r.plies / (2 * r.games)),
            r.rated,
            round(r.opponent / r.rated),
            r.rated ? round(r.delta) : null,
        ]),
    ];
    A.gameRows = (matches, changes) => {
        const sideKeys = headings(
            "common.player report.id player.revision common.style report.before report.after report.delta"
        );
        const sideCells = (side, change) => [
            side.name,
            side.playerId,
            side.revision,
            A.styleLabel(side.personality),
            round(change?.before),
            round(change?.after),
            round(change?.delta),
        ];
        return [
            [
                ...headings(
                    "report.match report.start report.end common.arena common.tempo common.mode live.source report.queue report.event club.target50 history.result stats.termination report.plies report.seconds report.gap"
                ),
                ...["common.white", "common.black"].flatMap((color) => sideKeys.map((k) => A.t(color) + " / " + k)),
                ...headings("lab.waitSeconds lab.range stats.openings"),
                A.t("sim.origin"),
                A.t("sim.pattern"),
            ],
            ...matches.map((m) => {
                const change = changes.get(m.id);
                return [
                    m.id,
                    m.startedAt,
                    m.endedAt,
                    A.arenaName(m.arenaId),
                    A.controlLabel(m.control),
                    A.t(m.rated ? "mode.rated" : "mode.friendly"),
                    A.t("live." + A.gameSource(m)),
                    A.queueIdFor(m),
                    m.event?.tournamentId,
                    stateName(A.targetState(m)),
                    m.result,
                    A.t("end." + m.termination),
                    m.moves.length,
                    m.sample != null || m.batch
                        ? null
                        : round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 1000),
                    round(gap(change)),
                    ...sideCells(m.white, change?.w),
                    ...sideCells(m.black, change?.b),
                    round(m.pairing?.waitMs / 1000),
                    m.pairing?.range,
                    A.opening(m),
                    A.t(A.originLabel(m)),
                    m.sample ?? null,
                ];
            }),
        ];
    };
    A.csv = (rows) => {
        const pl = A.i18n.language === "pl";
        function cell(value) {
            if (typeof value === "number") return pl ? String(value).replace(".", ",") : String(value);
            let text = String(value ?? "").replace(/[\r\n\t]/g, " ");
            // Quoting alone does not stop spreadsheet formulas in imported names.
            if (/^[\s\u200B-\u200F]*[=+@\-＝＋＠－]/u.test(text)) text = "'" + text;
            return '"' + text.replace(/"/g, '""') + '"';
        }
        return "\uFEFF" + rows.map((row) => row.map(cell).join(pl ? ";" : ",")).join("\r\n") + "\r\n";
    };
    A.reportSections = [
        "outcomes",
        "arenas",
        "activity",
        "openings",
        "styles",
        "endings",
        "ratings",
        "duels",
        "records",
        "players",
        "pairing",
    ];
    A.reportHTML = (groups, filters, selection, sections = A.reportSections) => {
        const esc = A.escape,
            t = A.t,
            num = A.num,
            has = (k) => sections.includes(k);
        const title = "SzachArena · " + t("nav.statistics");
        const table = ([header, ...rows]) => {
            const cells = (row, tag) =>
                row
                    .map(
                        (v) => "<" + tag + ">" + esc(typeof v === "number" ? num(v, 2) : (v ?? "—")) + "</" + tag + ">"
                    )
                    .join("");
            return (
                "<div class=scroll><table><thead><tr>" +
                cells(header, "th") +
                "</tr></thead><tbody>" +
                rows.map((row) => "<tr>" + cells(row, "td") + "</tr>").join("") +
                "</tbody></table></div>"
            );
        };
        const merged = new Map();
        for (const row of groups.players) {
            const key = JSON.stringify([row.arena, row.side.playerId || row.side.name, row.side.revision]);
            if (!merged.has(key)) merged.set(key, { ...row });
            else
                for (const col of ["games", "wins", "draws", "losses", "plies", "white", "rated", "delta", "opponent"])
                    merged.get(key)[col] += row[col];
        }
        const players = [...merged.values()].sort((a, b) => b.games - a.games);
        const blocks = [];
        const add = (key, html) => {
            if (html) blocks.push("<section><h2>" + esc(t("chart." + key)) + "</h2>" + html + "</section>");
        };
        const bars = (rows, max = Math.max(1, ...rows.map((row) => row[1])), unit = "") =>
            rows
                .map(
                    ([name, value]) =>
                        `<div class="bar"><span>${esc(name)}</span><meter min="0" max="${max}" value="${value}" aria-label="${esc(name)}"></meter><b>${num(value, 1)}${unit}</b></div>`
                )
                .join("");
        let summary = "";
        if (selection) {
            const { matches, data, selectedSides } = selection,
                { records, totals } = data;
            const count = matches.length;
            summary = [
                ["stats.games", count],
                ["nav.players", data.players.size],
                ["stats.avgMoves", totals.plies / (2 * count)],
                ["common.tempo", A.orderedRows(data.tempos)[0]?.key],
            ]
                .map(([key, v]) => esc(t(key)) + " <b>" + esc(typeof v === "number" ? num(v, 1) : v) + "</b>")
                .join(" · ");
            const leaders = (map, label = (x) => x) =>
                bars(
                    A.orderedRows(map)
                        .slice(0, 10)
                        .map((r) => [label(r.key), r.games])
                );
            if (has("arenas")) add("arenas", leaders(data.arenas, A.arenaName) + leaders(data.tempos));
            if (has("activity")) {
                const days = [...data.days].slice(-30),
                    peak = Math.max(...days.map((r) => r[1]));
                add(
                    "activity",
                    '<div class="days">' +
                        days
                            .map(([day, n]) => {
                                const label = A.date(new Date(day)) + " · " + num(n);
                                return `<span title="${esc(label)}" aria-label="${esc(label)}" style="height:${(100 * n) / peak}%"></span>`;
                            })
                            .join("") +
                        "</div>" +
                        A.date(new Date(days[0][0])) +
                        " – " +
                        A.date(new Date(days.at(-1)[0])) +
                        " · max " +
                        num(peak)
                );
            }
            if (has("openings")) add("openings", leaders(data.openings));
            if (has("styles"))
                add(
                    "styles",
                    bars(
                        A.orderedRows(data.styles).map((r) => [A.styleName(r.key), A.pointsPct(r)]),
                        100,
                        "%"
                    )
                );
            const ends = new Map(),
                sources = new Map(),
                ratings = new Map(),
                paths = new Map(),
                pairs = new Map();
            const top = new Map();
            for (const r of players) if (r.side.playerId && top.size < 10) top.set(r.side.playerId, r.side.name);
            const results = [0, 0, 0];
            for (const m of matches) {
                const result = m.result === "1-0" ? 0 : m.result === "0-1" ? 2 : 1;
                results[result]++;
                const source = A.gameSource(m);
                if (!sources.has(source)) sources.set(source, [0, 0, 0]);
                sources.get(source)[result]++;
                ends.set(m.termination, (ends.get(m.termination) || 0) + 1);
                const change = A.store.ratings.changes.get(m.id);
                for (const [color, side] of selectedSides.get(m.id)) {
                    const id = side.playerId,
                        other = (color === "w" ? m.black : m.white).playerId;
                    if (has("duels") && top.has(id) && top.has(other)) {
                        const key = JSON.stringify([id, other]);
                        const row = pairs.get(key) || { games: 0, points: 0 };
                        row.games++;
                        row.points += result === 1 ? 0.5 : Number(m.result === A.win(color));
                        pairs.set(key, row);
                    }
                    if (!has("ratings") || !change) continue;
                    const key = m.arenaId + "/" + A.ratingKey(side);
                    ratings.set(key, change[color].after);
                    if (!paths.has(key)) paths.set(key, { side, arena: m.arenaId, values: [change[color].before] });
                    paths.get(key).values.push(change[color].after);
                }
            }
            if (has("outcomes")) {
                const labels = headings("lab.white stats.draws lab.black");
                const a = (results[0] * 100) / count,
                    b = a + (results[1] * 100) / count;
                add(
                    "outcomes",
                    `<div class="ring" aria-hidden="true" style="background:conic-gradient(#91af67 ${a}%,#e0c58c ${a}% ${b}%,#234934 ${b}%)"></div>` +
                        table([
                            [t("live.source"), ...labels],
                            [t("common.all"), ...results],
                            ...[...sources].map(([k, row]) => [t("live." + k), ...row]),
                        ])
                );
            }
            if (has("endings"))
                add("endings", bars([...ends].sort((a, b) => b[1] - a[1]).map(([k, n]) => [t("end." + k), n])));
            if (ratings.size) {
                const bins = new Map();
                for (const value of ratings.values()) {
                    const bin = Math.floor(value / 100) * 100;
                    bins.set(bin, 1 + (bins.get(bin) || 0));
                }
                const pathsHTML = [...paths.values()]
                    .sort((a, b) => b.values.length - a.values.length)
                    .slice(0, 3)
                    .map(({ side, arena, values }) => {
                        const min = Math.min(...values),
                            span = Math.max(1, Math.max(...values) - min);
                        const points = values
                            .map((v, i) =>
                                i % Math.ceil(values.length / 400) && i !== values.length - 1
                                    ? ""
                                    : Math.round((600 * i) / (values.length - 1)) +
                                      "," +
                                      Math.round(77 - (74 * (v - min)) / span)
                            )
                            .join(" ");
                        return `<p>${esc(side.name)} · ${esc(A.arenaName(arena))} · ${num(values[0])} → ${num(values.at(-1))}</p><svg viewBox="0 0 600 80" aria-hidden="true"><polyline fill="none" stroke="#246743" stroke-width="2" points="${points}"/></svg>`;
                    })
                    .join("");
                add(
                    "ratings",
                    pathsHTML + bars([...bins].sort((a, b) => a[0] - b[0]).map(([k, n]) => [k + "–" + (k + 99), n]))
                );
            }
            if (pairs.size)
                add(
                    "duels",
                    "<div class=scroll><table><tr><th>%</th>" +
                        [...top.values()].map((n) => "<th>" + esc(n) + "</th>").join("") +
                        "</tr>" +
                        [...top]
                            .map(
                                ([id, name]) =>
                                    "<tr><th>" +
                                    esc(name) +
                                    "</th>" +
                                    [...top.keys()]
                                        .map((other) => {
                                            const r = pairs.get(JSON.stringify([id, other]));
                                            if (!r) return "<td>—</td>";
                                            const pct = r.points / r.games;
                                            return `<td style="background:rgba(85,145,73,${pct * 0.5})">${num(100 * pct)}% (${r.games})</td>`;
                                        })
                                        .join("") +
                                    "</tr>"
                            )
                            .join("") +
                        "</table></div>"
                );
            if (has("records"))
                add(
                    "records",
                    table([
                        headings("lab.records common.player stats.scope"),
                        ...["played", "streak", "lossStreak", "short", "upset", "gain"]
                            .filter((k) => records[k])
                            .map((k) => {
                                const { match, side, n } = records[k];
                                return [t("lab." + k), side?.name || match.white.name + " – " + match.black.name, n];
                            }),
                    ])
                );
        }
        if (has("players"))
            add(
                "players",
                table(A.playerRows(players).map((row) => [0, 2, 4, 6, 7, 8, 9, 10, 11, 14, 17].map((i) => row[i])))
            );
        if (
            has("pairing") &&
            groups.players.some((r) => r.state === "on") &&
            groups.players.some((r) => r.state === "off")
        )
            add(
                "pairing",
                table([A.comparisonKeys.map((k) => t(k)), ...groups.comparison]) +
                    "<p>" +
                    esc(t("report.note")) +
                    "</p>"
            );
        return `<!doctype html><html lang="${A.i18n.language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title>
            <style>body{font:15px Georgia,serif;color:#203d30;max-width:1080px;margin:3% auto;padding:0 16px}
            h2{border-bottom:1px solid #abb8ac;font-size:19px;padding-bottom:6px;break-after:avoid}
            .scroll{overflow:auto}table{border-collapse:collapse;font:13px Arial;width:100%}th,td{border:1px solid #abb8ac;padding:6px;text-align:right}th{background:#e8eee6}td:first-child{text-align:left}
            tr,svg,.bar{break-inside:avoid}.bar{display:grid;grid-template-columns:35% 1fr 15%;gap:8px;align-items:center;margin:5px 0;overflow-wrap:anywhere}meter{width:100%}
            .days{display:flex;height:110px;gap:3px;align-items:end}.days span{background:#517d49;flex:1;max-width:40px}
            .ring{width:90px;height:90px;border-radius:50%;margin:12px auto;display:grid;place-items:center}.ring:after{content:"";background:white;width:60px;height:60px;border-radius:50%}
            svg{display:block;max-width:600px;width:100%}@page{size:landscape}@media print{body{print-color-adjust:exact}.scroll{overflow:visible}table{font-size:10px;overflow-wrap:anywhere}}</style>
            <h1>${esc(title)}</h1><p>${esc(filters.join(" · ") || t("common.all"))}</p><p>${summary}</p>${blocks.join("")}</html>`;
    };
})(Arena);
