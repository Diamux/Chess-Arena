(function (A) {
    "use strict";
    const tr = A.label;
    const sections = {
        help: ["start", "autoplay", "time", "ranks", "styles", "draws", "data", "offline"],
        about: ["project", "scope"],
        licenses: ["stockfish", "chess", "art"]
    };
    A.pages.help = (root, id) => {
        if (id === "changes") {
            root.innerHTML = `<header class="page-title"><h1>${A.icon("book")}${tr("changes.title")}</h1>${A.linkBtn("nav.help","#help")}</header>
                <div class="stack">${["2.13.0","2.12.1","2.12.0","2.11.0","2.10.0"].map((version,i)=>
                `<details class="info" ${i ? "" : "open"}><summary>v${version} · ${tr("changes.head"+i)}</summary>
                <div class="details-body">${tr("changes.body"+i)}</div></details>`).join("")}</div>`;
            return;
        }
        const page = ["licenses", "about"].includes(id) ? id : "help";
        const key = page === "help" ? "nav.help" : "help." + page;
        const doc = (file,title) => `<a href="${file}.html" target="_blank" rel="noopener">${title} ↗</a> · <a href="${file}" download>${tr("doc.save")}</a>`;
        const readme = doc("README.md","README.md");
        const links = page === "licenses" ? `<ul>
            <li>${doc("LICENSE","SzachArena · GPL-3.0-only")}</li><li>${doc("licenses/Stockfish-GPL-3.0.txt","Stockfish GPL-3.0")}</li>
            <li><a href="vendor/stockfish/stockfish-17.1-lite-source.tar.gz" download>Stockfish 17.1 Lite (${tr("help.source")})</a></li>
            <li>${doc("licenses/chess.js.txt","chess.js BSD-2-Clause")}</li>
            <li>${doc("LICENSES.md","LICENSES.md")}</li></ul>` : "<p>" + readme + "</p>";
        root.innerHTML = `<header class="page-title"><h1>${A.icon("book")}${tr(key)}</h1></header>
            <nav class="title-tabs" data-aria="nav.help">
                <a href="#help"${page === "help" ? ' aria-current="page"' : ""}>${tr("nav.help")}</a>
                <a href="#help/about"${page === "about" ? ' aria-current="page"' : ""}>${tr("help.about")}</a>
                <a href="#help/licenses"${page === "licenses" ? ' aria-current="page"' : ""}>${tr("help.licenses")}</a>
                <a href="#help/changes">${tr("changes.title")}</a>
            </nav>
            ${A.panel(key, `<div class="prose">${sections[page].map(section => `${tr("help." + section + ".title", "h3")}
                <p>${tr("help." + section + ".body")}</p>`).join("")}${links}</div>`, { icon: "help", flush: true })}`;
    };
})(Arena);
