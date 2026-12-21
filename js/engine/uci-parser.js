(function (A) {
    "use strict";
    const metrics = ["depth", "seldepth", "nodes", "nps", "time", "hashfull", "multipv"];
    A.parseInfo = (line) => {
        if (!line.startsWith("info ") || line.startsWith("info string ")) return null;
        const tokens = line.trim().split(/\s+/);
        const info = {};
        for (const key of metrics) {
            const index = tokens.indexOf(key);
            if (index >= 0 && /^\d+$/.test(tokens[index + 1])) info[key] = Number(tokens[index + 1]);
        }
        const score = /\bscore (cp|mate) (-?\d+)(?: (lowerbound|upperbound))?/.exec(line);
        const wdl = /\bwdl (\d+) (\d+) (\d+)/.exec(line);
        const pv = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?(?: [a-h][1-8][a-h][1-8][qrbn]?)*)/.exec(line);
        if (score) info.score = { kind: score[1], value: Number(score[2]), bound: score[3] || null };
        if (wdl) info.wdl = wdl.slice(1).map(Number);
        if (pv) info.pv = pv[1].split(" ");
        return Object.keys(info).length ? info : null;
    };
    A.parseOption = (line) => {
        const match = /^option name (.+?) type (\S+)(.*)$/.exec(line);
        if (!match) return null;
        const [, name, type, rest] = match;
        const number = (key) => {
            const value = new RegExp(" " + key + " (-?\\d+)").exec(rest);
            return value ? Number(value[1]) : null;
        };
        return {
            name,
            type,
            min: number("min"),
            max: number("max"),
            default: / default (.*?)(?: min | max | var |$)/.exec(rest)?.[1] ?? "",
        };
    };
})(Arena);
