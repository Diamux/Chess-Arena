(function (A) {
    "use strict";
    const tr = A.label;
    const sections = {
        help: ["start", "autoplay", "time", "ranks", "styles", "draws", "data", "offline"],
        about: ["project", "scope"],
        licenses: ["stockfish", "chess", "art"]
    };
    A.pages.help = (root, id) => {
        const page = ["licenses", "about"].includes(id) ? id : "help";
        const key = page === "help" ? "nav.help" : "help." + page;
        const readme = '<a href="README.md" download>README.md</a>';
        const links = page === "licenses" ? `<ul>
            <li><a href="licenses/Stockfish-GPL-3.0.txt" download>Stockfish GPL-3.0</a></li>
            <li><a href="vendor/stockfish/stockfish-17.1-lite-source.tar.gz" download>Stockfish 17.1 Lite (${tr("help.source")})</a></li>
            <li><a href="licenses/chess.js.txt" download>chess.js BSD-2-Clause</a></li>
            <li><a href="LICENSES.md" download>LICENSES.md</a></li></ul>` : "<p>" + readme + "</p>";
        root.innerHTML = `<header class="page-title"><h1>${A.icon("book")}${tr(key)}</h1></header>
            <nav class="title-tabs" data-aria="nav.help">
                <a href="#help"${page === "help" ? ' aria-current="page"' : ""}>${tr("nav.help")}</a>
                <a href="#help/about"${page === "about" ? ' aria-current="page"' : ""}>${tr("help.about")}</a>
                <a href="#help/licenses"${page === "licenses" ? ' aria-current="page"' : ""}>${tr("help.licenses")}</a>
            </nav>
            ${A.panel(key, `<div class="prose">${sections[page].map(section => `${tr("help." + section + ".title", "h3")}
                <p>${tr("help." + section + ".body")}</p>`).join("")}${links}</div>`, { icon: "help", flush: true })}`;
    };
})(Arena);
