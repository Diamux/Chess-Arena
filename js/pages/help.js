(function (A) {
    "use strict";
    const tr = A.label;
    const sections = {
        help: ["start", "autoplay", "time", "ranks", "styles","profiles","events","generator","metrics","draws", "data","restore", "offline"],
        about: ["project","modes", "scope","localClub"],
        privacy: ["introPrivacy","local","memory","clubs","compute","host","tracking","exports","erase","policyDate"],
        licenses: ["stockfish", "chess", "art"]
    };
    A.pages.help = (root, id) => {
        const tabs = ["help","about","licenses","privacy","changes"];
        const page = tabs.includes(id) ? id : "help";
        const title = tab => tab==="help" ? "nav.help" : tab==="changes" ? "changes.title" : "help."+tab;
        const key = page==="changes"?"changes.journal":title(page);
        const releases=[
            ["3.0.0","Evolution","2026-12-20","",["add:evolution"]],
            ["2.20.0","Night","2026-12-20","94f71a851ad1f11d2bcd9f83ea48a9b439d8f985",["add:night","improve:access","fix:coords"]],
            ["2.19.1","Forms","2026-12-20","50850e4ebe32f3a55dfb134e93e542d56121deae",["improve:formsLayout","fix:formsCache"]],
            ["2.19.0","Auto","2026-12-20","e0e91b7c1f78d6d2682665d0525fdfbfddad24fa",["add:autoPlay","add:autoWatch","improve:autoStats","fix:autoLimits"]],
            ["2.18.0","Arena","2026-12-19","1928b9ca038b9fae9ad23056be8ea294620dd8bb",["add:arenaWatch","change:arenaClub","fix:arenaFix"]],
            ["2.17.0","Portal","2026-12-18","63bbc497480292a7f36e88cdac884d1ccd394990",["add:portalAdd","change:portalChange","improve:portalImprove","fix:portalFix"]],
            ["2.16.0","Lab","2026-12-18","257eef2b23448f80f0351dfc9bc66db99053659b",["add:addText","change:changeText","improve:improveText","speed:speedText","fix:fixText"]],
            ["2.15.0","Sim","2026-12-18","438a51e97e69a351c83be56232c6df8b35bc74e2",["add:bodySim","improve:extraSim","speed:speedSim"]],
            ["2.14.0","Archive","2026-12-18","b6eb27299cfc26931c1c6efb6bb4f73e5627c5e9",["add:bodyArchive","improve:extraArchive"]],
            ["2.13.0","0","2026-12-18","d25e1fb18ef06af85b42b1ec08244d02d8d41170",["add:body0","improve:extra0"]],
            ["2.12.1","1","2026-12-17","99d3befce73c26a2d11b90f7def07d8f0d7aecf1",["change:body1","add:extra1"]],
            ["2.12.0","2","2026-12-17","9875506d97701b5aa5ab69df3005bf6d0703ae6a",["add:body2","improve:extra2"]],
            ["2.11.0","3","2026-12-17","c8f7c1af61594fab8cec6ca9586afec1e62fe134",["add:body3","improve:extra3"]],
            ["2.10.0","4","2026-12-16","d3dce28c2ad9cd94ce6a87d71a41d323ea1278c2",["add:body4","improve:extra4"]]
        ];
        const changes = () => '<div class="stack"><div class="actions">'+A.btn("changes.expand","expand")+A.btn("changes.collapse","collapse")+'</div>'+
            releases.map(([version,suffix,date,sha,notes],i)=>{
                const url="https://github.com/Diamux/Chess-Arena/commit/"+sha;
                return `<details class="info release" ${i?"":"open"}><summary>v${version} · ${tr("changes.head"+suffix)}
                    <time datetime="${date}">${date.split("-").reverse().join(".")}</time></summary>
                    ${i===0?tr("changes.summary","p"):""}
                    <ul class="release-notes">${notes.map(note=>{
                        const [kind,body]=note.split(":");
                        return `<li><strong class="note-${kind}">${tr("changes."+kind)}</strong> · ${tr("changes."+body)}</li>`;
                    }).join("")}</ul>
                    ${sha?`<a href="${url}" target="_blank" rel="noopener noreferrer">${tr("changes.code")} · ${sha.slice(0,8)} ↗</a>`:""}</details>`;
            }).join("")+'</div>';
        const guide={start:"battle",autoplay:"queues/new",time:"arenas",ranks:"leaderboard",profiles:"creator",
            styles:"players",events:"tournaments/new",generator:"settings/tools",metrics:"statistics",data:"settings/data",restore:"settings/data",exports:"settings/data",erase:"settings/data",memory:"settings/data",policyDate:"help/changes"};
        const doc = (file,title) => `<a href="${file==="LICENSE"?"docs/gpl.html":file+".html"}" target="_blank" rel="noopener">${title} ↗</a> · <a href="${file}" download>${tr("doc.save")}</a>`;
        const readme = doc("README.md","README.md");
        const links = page === "licenses" ? `<ul>
            <li>${doc("LICENSE","SzachArena · GPL-3.0-only")}</li><li>${doc("licenses/Stockfish-GPL-3.0.txt","Stockfish GPL-3.0")}</li>
            <li><a href="vendor/stockfish/stockfish-17.1-lite-source.tar.gz" download>Stockfish 17.1 Lite (${tr("help.source")})</a></li>
            <li>${doc("licenses/chess.js.txt","chess.js BSD-2-Clause")}</li>
            <li>${tr("help.pieces")} · <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard">Cburnett</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></li>
            <li>SzachArena · GPL-3.0-only · ${A.looks.pieceStyle.slice(2).map(set=>`<a href="assets/pieces/${set}.svg" download>${tr("pieceStyle."+set)} SVG</a>`).join(" · ")}</li>
            <li>${doc("LICENSES.md","LICENSES.md")}</li></ul>` : page==="privacy" ? `<p><a href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection" rel="noopener noreferrer" target="_blank">${tr("help.hostLink")} ↗</a></p>` : "<p>" + readme + "</p>" +
            (page==="about" ? '<p><a href="https://github.com/Diamux/Chess-Arena" rel="noopener noreferrer" target="_blank">'+tr("help.repo")+' ↗</a></p>' : "");
        root.innerHTML = `<header class="page-title"><h1>${A.icon("book")}${tr(key)}</h1></header>
            <nav class="title-tabs" data-aria="nav.help">
                ${tabs.map(tab=>`<a href="#help${tab==="help"?"":"/"+tab}"${page===tab?' aria-current="page"':""}>${tr(title(tab))}</a>`).join("")}
            </nav>
            ${page==="changes" ? changes() : `<div class="prose help-copy">${sections[page].map(section => `${tr("help." + section + ".title", "h3")}
                <p>${tr("help." + section + ".body")} ${guide[section]?'<a href="#'+guide[section]+'">'+tr("guide.open")+' ↗</a>':""}</p>`).join("")}${links}</div>`}`;
        if (page==="changes") A.onAction(root,action=>{
            for (const item of root.querySelectorAll(".release")) item.open=action==="expand";
        });
    };
})(Arena);
