(function (A) {
    "use strict";
    const round = n => Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
    const score = row => (row.wins + row.draws / 2) / row.games;
    const headings = keys => keys.split(" ").map(key => A.t(key));
    const stateName = state => A.t("target." + state);
    const gap = change => change ? Math.abs(change.w.before - change.b.before) : null;

    // Group by rating pool and revision. Pooling both sides first would always give 50%.
    A.reportGroups = (matches, sides, changes) => {
        const players = new Map(), modes = new Map();
        for (const match of matches) {
            const state = A.targetState(match), change = changes.get(match.id);
            if (!modes.has(state)) modes.set(state, { state, games: 0, draws: 0, rated: 0, gap: 0, deviations: [] });
            const mode = modes.get(state);
            mode.games++;
            if (match.result === "1/2-1/2") mode.draws++;
            if (change) { mode.gap += gap(change); mode.rated++; }
            for (const [color, side] of sides.get(match.id)) {
                const key = JSON.stringify([state, match.arenaId, side.playerId || side.name, side.revision]);
                if (!players.has(key)) players.set(key, { state, arena: match.arenaId, side, games: 0, wins: 0,
                    draws: 0, losses: 0, white: 0, rated: 0, opponent: 0, delta: 0, plies: 0 });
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
        const comparison = [...modes.values()].map(m => [stateName(m.state), m.games, round(100*m.draws/m.games),
            round(m.gap/m.rated), m.deviations.length, round(100*m.deviations.reduce((a,b) => a+b, 0)/m.deviations.length)]);
        return { players: [...players.values()], comparison };
    };
    A.comparisonKeys = ["club.target50","stats.games","stats.drawRate","report.gap","report.samples","report.distance"];
    A.playerRows = players => [
        headings("common.player report.id player.revision common.style common.arena club.target50 stats.games stats.wins stats.draws stats.losses stats.winRate report.score common.white common.black stats.avgMoves report.rated report.opponent report.delta"),
        ...players.map(r => [r.side.name, r.side.playerId, r.side.revision, A.styleName(r.side.personality.preset),
            A.arenaName(r.arena), stateName(r.state), r.games, r.wins, r.draws, r.losses, round(100*r.wins/r.games),
            round(100*score(r)), r.white, r.games-r.white, round(r.plies/(2*r.games)), r.rated,
            round(r.opponent/r.rated), r.rated ? round(r.delta) : null])
    ];
    A.gameRows = (matches, changes) => {
        const sideKeys = headings("common.player report.id player.revision common.style report.before report.after report.delta");
        const sideCells = (side, change) => [side.name, side.playerId, side.revision, A.styleName(side.personality.preset),
            round(change?.before), round(change?.after), round(change?.delta)];
        return [[...headings("report.match report.start report.end common.arena common.tempo common.mode live.source report.queue report.event club.target50 history.result stats.termination report.plies report.seconds report.gap"),
            ...["common.white","common.black"].flatMap(color => sideKeys.map(k => A.t(color) + " / " + k)), ...headings("lab.waitSeconds lab.range stats.openings"), ...A.simulation ? [A.t("sim.origin"),A.t("sim.pattern")] : []],
            ...matches.map(m => {
                const change = changes.get(m.id);
                return [m.id, m.startedAt, m.endedAt, A.arenaName(m.arenaId), A.controlLabel(m.control),
                    A.t(m.rated ? "mode.rated" : "mode.friendly"), A.t("live." + A.gameSource(m)), A.queueIdFor(m),
                    m.event?.tournamentId, stateName(A.targetState(m)), m.result, A.t("end." + m.termination), m.moves.length,
                    m.sample!=null || m.batch ? null : round((Date.parse(m.endedAt)-Date.parse(m.startedAt))/1000), round(gap(change)),
                    ...sideCells(m.white, change?.w), ...sideCells(m.black, change?.b), round(m.pairing?.waitMs/1000), m.pairing?.range, A.opening(m), ...A.simulation ? [A.t(A.originLabel(m)),m.sample??null] : []];
            })];
    };
    A.csv = rows => {
        const pl = A.i18n.language === "pl";
        function cell(value) {
            if (typeof value === "number") return pl ? String(value).replace(".", ",") : String(value);
            let text = String(value ?? "").replace(/[\r\n\t]/g, " ");
            // Quoting alone does not stop spreadsheet formulas in imported names.
            if (/^[\s\u200B-\u200F]*[=+@\-＝＋＠－]/u.test(text)) text = "'" + text;
            return '"' + text.replace(/"/g, '""') + '"';
        }
        return "\uFEFF" + rows.map(row => row.map(cell).join(pl ? ";" : ",")).join("\r\n") + "\r\n";
    };
    A.reportHTML = (groups, filters) => {
        const table = ([header, ...rows]) => {
            const cells = (row, tag) => row.map(v => "<"+tag+">" +
                A.escape(typeof v === "number" ? A.num(v, 2) : v ?? "—") + "</"+tag+">").join("");
            return "<table><thead><tr>"+cells(header,"th")+"</tr></thead><tbody>" +
                rows.map(row => "<tr>"+cells(row,"td")+"</tr>").join("") + "</tbody></table>";
        };
        const title = "SzachArena · " + A.escape(A.t("nav.statistics"));
        const players = A.playerRows(groups.players).map(row => [0,2,4,5,6,7,8,9,10,11,17].map(i => row[i]));
        return '<!doctype html><html lang="'+A.i18n.language+'"><meta charset="utf-8"><title>'+title+'</title>' +
            '<style>body{font:15px Georgia,serif;color:#203d30;margin:3%}table{border-collapse:collapse;font:13px Arial}th,td{border:1px solid #abb8ac;padding:6px;text-align:right}th{background:#e8eee6}td:first-child{text-align:left}tr{break-inside:avoid}@page{size:landscape}</style>' +
            '<h1>'+title+'</h1><p>'+new Date().toISOString()+' · '+A.escape(filters.join(" · ") || A.t("common.all"))+'</p>' +
            table([A.comparisonKeys.map(k=>A.t(k)), ...groups.comparison]) +
            '<p>'+A.escape(A.t("report.note"))+'</p>'+table(players)+'</html>';
    };
})(Arena);
