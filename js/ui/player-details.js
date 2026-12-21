(function (A) {
    "use strict";
    const describe = (row) => `<div><dt>${A.label(row[0])}</dt><dd>${A.escape(row[1])}</dd></div>`;
    A.configurationList = (engine) => [
        ["engine.version", engine.version || A.engineBuild],
        ["engine.strength", A.strength(engine)],
        ["engine.elo", engine.strengthMode === "elo" ? A.num(engine.targetElo) : A.t("common.na")],
        ["engine.search", A.t("search." + engine.searchMode)],
        ["engine.depth", A.num(engine.depth)],
        ["engine.moveTime", A.num(engine.moveTimeMs)],
        ["engine.nodes", A.num(engine.nodeLimit)],
        ["engine.hash", A.num(engine.hashMB)],
        ["engine.multiPV", A.num(engine.multiPV)],
    ];
    A.detailList = (rows) => '<dl class="detail-list">' + rows.map(describe).join("") + "</dl>";
})(Arena);
