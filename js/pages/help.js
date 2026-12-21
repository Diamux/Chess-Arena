(function (A) {
    "use strict";
    const tr = A.label;
    const sections = {
        help: [
            "start",
            "autoplay",
            "time",
            "ranks",
            "styles",
            "profiles",
            "events",
            "generator",
            "metrics",
            "draws",
            "data",
            "restore",
            "offline",
        ],
        about: ["project", "modes", "scope", "localClub"],
        privacy: [
            "introPrivacy",
            "local",
            "memory",
            "clubs",
            "compute",
            "host",
            "tracking",
            "exports",
            "erase",
            "policyDate",
        ],
        licenses: ["stockfish", "chess", "art"],
    };
    A.pages.help = (root, id) => {
        const tabs = ["help", "about", "licenses", "privacy", "changes"];
        const page = tabs.includes(id) ? id : "help";
        const title = (tab) => (tab === "help" ? "nav.help" : tab === "changes" ? "changes.title" : "help." + tab);
        const key = page === "changes" ? "changes.journal" : title(page);
        const changes = () =>
            '<div class="stack"><div class="actions">' +
            A.btn("changes.expand", "expand") +
            A.btn("changes.collapse", "collapse") +
            "</div>" +
            A.releases
                .map(([version, suffix, date, sha, notes], i) => {
                    const [, minor, patch] = version.split(".");
                    const type = patch !== "0" ? "patch" : minor !== "0" ? "minor" : "major";
                    const url = "https://github.com/Diamux/Chess-Arena/commit/" + sha;
                    return `<details class="info release" ${i ? "" : "open"}><summary>v${version} · ${tr("changes.head" + suffix)}
                    <span class="release-type">${tr("changes." + type)}</span> <time datetime="${date}">${date.split("-").reverse().join(".")}</time></summary>
                    ${tr("changes.summary" + suffix, "p")}
                    <ul class="release-notes">${notes
                        .map((note) => {
                            const [kind, body] = note.split(":");
                            return `<li><strong class="note-${kind}">${tr("changes." + kind)}</strong> · ${tr("changes." + body)}</li>`;
                        })
                        .join("")}</ul>
                    <a href="${url}" target="_blank" rel="noopener noreferrer">${tr("changes.code")} · ${sha.slice(0, 8)} ↗</a></details>`;
                })
                .join("") +
            "</div>";
        const guide = {
            start: "battle",
            autoplay: "queues/new",
            time: "arenas",
            ranks: "leaderboard",
            profiles: "creator",
            styles: "players",
            events: "tournaments/new",
            generator: "settings/tools",
            metrics: "statistics",
            data: "settings/data",
            restore: "settings/data",
            exports: "settings/data",
            erase: "settings/data",
            memory: "settings/data",
            policyDate: "help/changes",
        };
        const doc = (file, title) =>
            `<a href="${file === "LICENSE" ? "docs/gpl.html" : file.endsWith(".md") ? "docs/" + file.replace(".md", ".html") : file + ".html"}" target="_blank" rel="noopener">${title} ↗</a> · <a href="${file}" download>${tr("doc.save")}</a>`;
        const readme = doc("README.md", "README.md");
        const links =
            page === "licenses"
                ? `<ul>
            <li>${doc("LICENSE", "SzachArena · GPL-3.0-only")}</li><li>${doc("licenses/Stockfish-GPL-3.0.txt", "Stockfish GPL-3.0")}</li>
            <li><a href="vendor/stockfish/stockfish-17.1-lite-source.tar.gz" download>Stockfish 17.1 Lite (${tr("help.source")})</a></li>
            <li>${doc("licenses/chess.js.txt", "chess.js BSD-2-Clause")}</li>
            <li>${tr("help.pieces")} · <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard">Cburnett</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></li>
            <li>SzachArena · GPL-3.0-only · ${A.looks.pieceStyle
                .slice(2)
                .map((set) => `<a href="assets/pieces/${set}.svg" download>${tr("pieceStyle." + set)} SVG</a>`)
                .join(" · ")}</li>
            <li>${doc("LICENSES.md", "LICENSES.md")}</li></ul>`
                : page === "privacy"
                  ? `<p><a href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection" rel="noopener noreferrer" target="_blank">${tr("help.hostLink")} ↗</a></p>`
                  : "<p>" +
                    readme +
                    "</p>" +
                    (page === "about"
                        ? '<p><a href="https://github.com/Diamux/Chess-Arena" rel="noopener noreferrer" target="_blank">' +
                          tr("help.repo") +
                          " ↗</a></p>"
                        : "");
        root.innerHTML = `<header class="page-title"><h1>${A.icon("book")}${tr(key)}</h1></header>
            <nav class="title-tabs" data-aria="nav.help">
                ${tabs.map((tab) => `<a href="#help${tab === "help" ? "" : "/" + tab}"${page === tab ? ' aria-current="page"' : ""}>${tr(title(tab))}</a>`).join("")}
            </nav>
            ${
                page === "changes"
                    ? changes()
                    : `<div class="prose help-copy">${sections[page]
                          .map(
                              (section) => `${tr("help." + section + ".title", "h3")}
                <p>${tr("help." + section + ".body")} ${guide[section] ? '<a href="#' + guide[section] + '">' + tr("guide.open") + " ↗</a>" : ""}</p>`
                          )
                          .join("")}${links}</div>`
            }`;
        if (page === "changes")
            A.onAction(root, (action) => {
                for (const item of root.querySelectorAll(".release")) item.open = action === "expand";
            });
    };
})(Arena);
