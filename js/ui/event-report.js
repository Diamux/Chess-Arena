(function (A) {
    "use strict";
    const text = (keys) => keys.split(" ").map((k) => A.t(k));
    const pct = (n, total) => A.ratio(n * 100, total);
    A.eventReport = (event, progress, changes) => {
        const games = [...progress.results.values()].sort(A.byFinish);
        const data = A.clubNumbers(games, changes),
            totals = data.totals,
            n = games.length;
        const awards = A.tournamentPlacements(event, progress);
        const places = new Map(awards.map((r) => [r.side.playerId, r]));
        const initial = new Map(event.roster.map((p, i) => [p.playerId, event.startRatings?.[i] ?? null]));
        const ratings = [...initial.values()].filter(Number.isFinite);
        const results = A.tournamentTable(event, progress.results);
        const final = progress.complete && A.hasBracket(event.format);
        const table = final
            ? results.slice().sort((a, b) => places.get(a.side.playerId).place - places.get(b.side.playerId).place)
            : progress.swiss?.standings || results;
        const wins = new Map(),
            rounds = new Map();
        for (const [index, m] of progress.results) {
            const color = m.result === "1-0" ? "w" : "b",
                c = changes.get(m.id);
            if (m.result !== "1/2-1/2" && c && c[color].before < c[A.opponent(color)].before) {
                const winner = color === "w" ? m.white : m.black;
                wins.set(winner.playerId, 1 + (wins.get(winner.playerId) || 0));
            }
            const stage = A.fixtureStage(progress.fixtures.get(index));
            const row = rounds.get(stage) || [stage, 0, 0, 0, 0];
            row[1]++;
            row[m.result === "1-0" ? 2 : m.result === "0-1" ? 4 : 3]++;
            rounds.set(stage, row);
        }
        const white = games.filter((m) => m.result === "1-0").length,
            black = games.filter((m) => m.result === "0-1").length;
        const top = A.orderedRows(data.styles)
            .filter((r) => r.games >= 3)
            .sort((a, b) => A.pointsPct(b) - A.pointsPct(a))[0];
        const summary = [
            ["tournament.name", event.name],
            ["common.arena", A.arenaName(event.arenaId)],
            ["tournament.roster", event.roster.length],
            ["stats.games", n],
            ["lab.left", Number.isFinite(progress.total) ? Math.max(0, progress.total - n) : null],
            [
                "lab.avgElo",
                A.ratio(
                    ratings.reduce((a, b) => a + b, 0),
                    ratings.length
                ),
            ],
            ["lab.low", ratings.length ? Math.min(...ratings) : null],
            ["lab.high", ratings.length ? Math.max(...ratings) : null],
            ["stats.avgMoves", A.ratio(totals.plies, n * 2)],
            ["lab.whitePct", pct(white, n)],
            ["lab.blackPct", pct(black, n)],
            ["stats.drawRate", pct(n - white - black, n)],
            ["lab.surprises", totals.upsets],
            ["stats.openings", A.orderedRows(data.openings)[0]?.key],
            ["lab.bestStyle", top ? A.styleName(top.key) + " · " + A.pointsPct(top) + "%" : null],
            ["prize.poolColumn", event.prize?.pool ?? 0],
            ["lab.paid", awards.reduce((a, r) => a + r.earnings, 0)],
        ];
        const honors = [];
        if (progress.complete) {
            for (const r of awards.filter((r) => r.place === 1)) honors.push(["lab.mvp", r.side, ""]);
            for (const r of results) if (r.games && !r.losses) honors.push(["lab.unbeaten", r.side, r.games]);
            const best = (key, measure) => {
                const scores = awards.map((r) => measure(r)),
                    max = Math.max(0, ...scores);
                if (max)
                    awards.forEach((r, i) => {
                        if (scores[i] === max) honors.push([key, r.side, max]);
                    });
            };
            best("lab.hunter", (r) => wins.get(r.side.playerId) || 0);
            if (event.seeding !== "random" && (A.hasBracket(event.format) || A.hasSwissRounds(event.format))) {
                const seeds = new Map(event.roster.map((s, i) => [s.playerId, i + 1]));
                best("lab.dark", (r) => seeds.get(r.side.playerId) - r.place);
            }
            const mate = data.records.short?.match;
            if (mate) honors.push(["lab.short", mate.result === "1-0" ? mate.white : mate.black, mate.moves.length]);
        }
        return { summary, honors, table, initial, awards, places, games, data, rounds, progress };
    };
    A.eventSheets = (event, r, changes) => {
        const sheet = (key, headers, rows) => [A.t(key), [text(headers), ...rows]];
        const gameRows = A.gameRows(r.games, changes);
        gameRows[0].push(A.t("tournament.round"));
        const progress = r.progress;
        r.games.forEach((m, i) => gameRows[i + 1].push(A.fixtureStage(progress.fixtures.get(m.event.fixture))));
        return [
            sheet(
                "lab.overview",
                "stats.scope history.result",
                r.summary.map(([k, v]) => [A.t(k), v])
            ),
            sheet(
                "tournament.table",
                "rating.place common.player report.id tournament.points stats.games stats.wins stats.draws stats.losses",
                r.table.map((row, i) => [
                    r.places.get(row.side.playerId)?.place ?? i + 1,
                    row.side.name,
                    row.side.playerId,
                    row.points,
                    row.games,
                    row.wins,
                    row.draws,
                    row.losses,
                ])
            ),
            sheet(
                "tournament.roster",
                "common.player report.id player.revision common.style lab.start",
                event.roster.map((s) => [
                    s.name,
                    s.playerId,
                    s.revision,
                    A.styleLabel(s.personality),
                    r.initial.get(s.playerId),
                ])
            ),
            [A.t("stats.games"), gameRows],
            sheet("lab.rounds", "tournament.round stats.games lab.white stats.draws lab.black", [...r.rounds.values()]),
            ...A.extraSheets(r.data),
            sheet(
                "lab.prizes",
                "rating.place common.player report.id prize.earnings",
                r.awards.map((row) => [row.place, row.side.name, row.side.playerId, row.earnings])
            ),
            sheet(
                "lab.honors",
                "stats.scope common.player report.id history.result",
                r.honors.map(([k, s, v]) => [A.t(k), s.name, s.playerId, v])
            ),
        ];
    };
    A.eventMarkup = (r) => {
        const tr = A.label,
            highlights = r.data.records;
        return `<div class="stack"><div class="actions">
            ${A.btn("report.xlsx", "event-xlsx", "primary", "download")}${A.btn("report.games", "event-csv")}
            ${A.btn("report.html", "event-html")}</div>
            ${A.detailList(r.summary.map(([k, v]) => [k, typeof v === "number" ? A.num(v, 2) : (v ?? "—")]))}
            ${highlights.upset ? `<p>${tr("lab.upset")} · ${A.matchLink(highlights.upset.match)} (+${A.num(highlights.upset.n)} Elo)</p>` : ""}
            ${highlights.short ? `<p>${tr("lab.short")} · ${A.matchLink(highlights.short.match)}</p>` : ""}
            <h3>${tr("lab.honors")}</h3>
            ${
                r.honors.length
                    ? A.table(
                          ["stats.scope", "common.player", "history.result"],
                          r.honors.map(([k, s, v]) => [tr(k), A.profileLink(s.name, s.playerId), A.escape(v)])
                      )
                    : A.note("lab.pending")
            }
            ${A.note("lab.eventNote")}</div>`;
    };
    A.exportEvent = (action, event, report) => {
        const sheets = A.eventSheets(event, report, A.store.ratings.changes);
        const base = "Chess-Arena-" + event.id;
        if (action === "event-xlsx") return A.downloadWorkbook(base + ".xlsx", sheets);
        if (action === "event-csv") A.download(base + ".csv", A.csv(sheets[3][1]), "text/csv;charset=utf-8");
        if (action === "event-html") {
            const html = sheets
                .filter((_, i) => i !== 3)
                .map(
                    ([title, rows]) =>
                        `<h2>${A.escape(title)}</h2><table>${rows
                            .map((row, i) => {
                                const cell = i ? "td" : "th";
                                return (
                                    "<tr>" +
                                    row.map((v) => "<" + cell + ">" + A.escape(v ?? "—") + "</" + cell + ">").join("") +
                                    "</tr>"
                                );
                            })
                            .join("")}</table>`
                )
                .join("");
            A.download(
                base + ".html",
                `<!doctype html><html lang="${A.i18n.language}"><meta charset="utf-8"><title>${A.escape(event.name)}</title>
                <style>body{color:#264326;font:14px Georgia;margin:3%}table{border-collapse:collapse;font:13px Arial}td,th{border:1px solid #adbca7;padding:5px}th{background:#edf4e6}tr{break-inside:avoid}@page{size:landscape}</style>
                <h1>${A.escape(event.name)}</h1>${html}</html>`,
                "text/html;charset=utf-8"
            );
        }
    };
})(Arena);
