// Optional maintainer step. Pre-render these trusted project files for file: and GitHub Pages.
const fs = require("node:fs");
const { join, dirname } = require("node:path").posix;
const docs = [
    "README.md",
    "docs/ARCHITECTURE.md",
    "tests/EVOLUTION.md",
    "LICENSES.md",
    "LICENSE",
    "licenses/Stockfish-GPL-3.0.txt",
    "licenses/chess.js.txt",
    "tests/matchmaking/README.md",
];
const escape = (s) =>
    s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const preview = (path) =>
    path === "LICENSE"
        ? "docs/gpl.html"
        : path.endsWith(".md")
          ? "docs/" +
            path
                .replace(/^docs\//, "")
                .replaceAll("/", "-")
                .replace(/\.md$/, ".html")
          : path + ".html";
fs.mkdirSync("docs", { recursive: true });
for (const path of docs) {
    const prefix = "../".repeat(preview(path).split("/").length - 1);
    const raw = escape(fs.readFileSync(path, "utf8").replace(/\r/g, ""));
    let body;
    if (path.endsWith(".md")) {
        const inline = (line) =>
            line
                .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
                .replace(/`([^`]+)`/g, "<code>$1</code>")
                .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, name, url) => {
                    const target = join(dirname(path), url);
                    const href = url.startsWith("https://")
                        ? url
                        : prefix + (docs.includes(target) ? preview(target) : target);
                    return `<a href="${href}">${name}</a>`;
                });
        body = raw
            .split(/\n\n+/)
            .map((block) => {
                if (block.startsWith("|"))
                    return (
                        "<div class='table-wrap'><table class='data-table'>" +
                        block
                            .trim()
                            .split("\n")
                            .filter((_, i) => i !== 1)
                            .map(
                                (row) =>
                                    "<tr><td>" +
                                    row.slice(1, -1).split("|").map(inline).join("</td><td>") +
                                    "</td></tr>"
                            )
                            .join("") +
                        "</table></div>"
                    );
                return block
                    .split("\n")
                    .filter(Boolean)
                    .map((line) => {
                        const tag = line.startsWith("## ") ? "h2" : line.startsWith("# ") ? "h1" : "p";
                        return `<${tag}>${inline(line.replace(/^#+ /, ""))}</${tag}>`;
                    })
                    .join("\n");
            })
            .join("\n");
    } else body = "<pre>" + raw + "</pre>";
    const file = path.split("/").at(-1);
    fs.writeFileSync(
        preview(path),
        `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${file} · SzachArena</title><link rel="stylesheet" href="${prefix}css/layout.css">
<link rel="stylesheet" href="${prefix}css/components.css">
<style>main{width:min(840px,96%);margin:18px auto;background:#fffef9;padding:clamp(12px,4vw,36px);border:1px solid #93a981;line-height:1.55;overflow-wrap:anywhere}pre{white-space:pre-wrap}h2{border-bottom:1px solid #cad6bc;color:#36532c;margin-top:1.5em}nav{margin-bottom:20px;border-bottom:1px solid #cad6bc;padding-bottom:10px}</style>
</head><body><main><nav><a href="${prefix}index.html#help/licenses">SzachArena</a> · <a href="${prefix}${path}" download>Download ${file}</a></nav>
${body.trim()}</main></body></html>\n`
    );
}
