// Run from the repository root before deploying the Pages archive.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const dictionaries = {};
global.Arena = {
    i18n: {
        register(id, locale, entries) {
            dictionaries[id] = entries;
        },
    },
};
require("../js/i18n/locales/en.js");
require("../js/i18n/locales/pl.js");
require("../js/data/releases.js");
const version = fs.readFileSync("VERSION", "utf8").trim();
assert.equal(Arena.releases[0][0], version);
assert(fs.readFileSync("js/config.js", "utf8").includes('version: "' + version + '"'));
const versions = new Set();
for (const [number, suffix, date, sha, notes] of Arena.releases) {
    assert.match(number, /^\d+\.\d+\.\d+$/);
    assert(!versions.has(number), number);
    versions.add(number);
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
    const current = number === version && sha === "main";
    if (current) {
        const attr = execFileSync("git", ["check-attr", "export-subst", "js/data/releases.js"], { encoding: "utf8" });
        assert.match(attr, /export-subst: set/);
    } else assert.match(sha, /^[a-f0-9]{40}$/);
    execFileSync("git", ["cat-file", "-e", (current ? "HEAD" : sha) + "^{commit}"]);
    assert(notes.length > 0, number);
    const keys = ["head" + suffix, "summary" + suffix];
    for (const note of notes) {
        assert.match(note, /^(add|improve|fix|remove|change|speed):\w+$/);
        keys.push(...note.split(":"));
    }
    for (const lang of ["en", "pl"])
        for (const key of keys) assert(dictionaries[lang]["changes." + key]?.trim(), number + " " + lang + " " + key);
}
console.log("Verified " + versions.size + " releases, including " + version);
