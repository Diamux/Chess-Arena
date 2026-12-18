(function (A) {
    "use strict";
    const tr = A.label;
    const sections = {
        help: ["start", "autoplay", "time", "ranks", "styles","profiles","events","generator","metrics","draws", "data","restore", "offline"],
        about: ["project", "scope","localClub"],
        privacy: ["local","host","erase"],
        licenses: ["stockfish", "chess", "art"]
    };
    A.pages.help = (root, id) => {
        const tabs = ["help","about","licenses","privacy","changes"];
        const page = tabs.includes(id) ? id : "help";
        const title = tab => tab==="help" ? "nav.help" : tab==="changes" ? "changes.title" : "help."+tab;
        const key = title(page);
        const changes = () => '<div class="stack">'+["2.16.0","2.15.0","2.14.0","2.13.0","2.12.1","2.12.0","2.11.0","2.10.0"].map((version,i)=>{
            const suffix=i===0 ? "Lab" : i===1 ? "Sim" : i===2 ? "Archive" : i-3;
            return `<details class="info" ${i ? "" : "open"}><summary>v${version} · ${tr("changes.head"+suffix)}</summary>
                <ul class="release-notes">${i ? "<li>"+tr("changes.body"+suffix)+"</li>" :
                    ["add","change","improve","speed","fix"].map(k=>`<li><strong>${tr("changes."+k)}</strong> · ${tr("changes."+k+"Text")}</li>`).join("")}</ul></details>`;
        }).join("")+'</div>';
        const guide={start:"battle",autoplay:"queues/new",time:"arenas",ranks:"leaderboard",profiles:"creator",
            styles:"players",events:"tournaments/new",generator:"settings/tools",metrics:"statistics",data:"settings/data",restore:"settings/data"};
        const doc = (file,title) => `<a href="${file}.html" target="_blank" rel="noopener">${title} ↗</a> · <a href="${file}" download>${tr("doc.save")}</a>`;
        const readme = doc("README.md","README.md");
        const links = page === "licenses" ? `<ul>
            <li>${doc("LICENSE","SzachArena · GPL-3.0-only")}</li><li>${doc("licenses/Stockfish-GPL-3.0.txt","Stockfish GPL-3.0")}</li>
            <li><a href="vendor/stockfish/stockfish-17.1-lite-source.tar.gz" download>Stockfish 17.1 Lite (${tr("help.source")})</a></li>
            <li>${doc("licenses/chess.js.txt","chess.js BSD-2-Clause")}</li>
            <li>${doc("LICENSES.md","LICENSES.md")}</li></ul>` : page==="privacy" ? "" : "<p>" + readme + "</p>" +
            (page==="about" ? '<p><a href="https://github.com/Diamux/Chess-Arena" rel="noopener noreferrer" target="_blank">'+tr("help.repo")+' ↗</a></p>' : "");
        root.innerHTML = `<header class="page-title"><h1>${A.icon("book")}${tr(key)}</h1></header>
            <nav class="title-tabs" data-aria="nav.help">
                ${tabs.map(tab=>`<a href="#help${tab==="help"?"":"/"+tab}"${page===tab?' aria-current="page"':""}>${tr(title(tab))}</a>`).join("")}
            </nav>
            ${page==="changes" ? changes() : A.panel(key, `<div class="prose">${sections[page].map(section => `${tr("help." + section + ".title", "h3")}
                <p>${tr("help." + section + ".body")} ${guide[section]?'<a href="#'+guide[section]+'">'+tr("guide.open")+' ↗</a>':""}</p>`).join("")}${links}</div>`, { icon: "help", flush: true })}`;
    };
})(Arena);
