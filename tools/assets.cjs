// Run from the repository root before publishing. Refresh dependencies first.
const fs = require("node:fs");
const path = require("node:path");
const {createHash} = require("node:crypto");

function refresh(file, pattern) {
    const source = fs.readFileSync(file, "utf8");
    const updated = source.replace(pattern, (_, prefix, url) => {
        const bytes = fs.readFileSync(path.resolve(path.dirname(file), url));
        return prefix + url + "?" + createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    });
    if (source !== updated) fs.writeFileSync(file, updated);
}

refresh("js/storage/store.js", /(new URL\(")(\.\.\/game\/library\.js)(?:\?[^"]*)?/);
for (const file of ["index.html", "tests/index.html", "tests/archive.html", "tests/layout.html"]) {
    refresh(file, /((?:src|href)=")([\w./-]+\.(?:css|js))(?:\?[^"]*)?(?=")/g);
}
