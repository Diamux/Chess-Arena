(function (A) {
    "use strict";
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    A.escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => entities[char]);
    A.clone = (value) => JSON.parse(JSON.stringify(value));
    A.id = () =>
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    A.validId = (value) => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
    A.clamp = (x, min, max) => Math.min(max, Math.max(min, x));
    A.isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
    A.integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
    A.fail = (code) => {
        throw new Error(code);
    };
    A.same = (a, b) => {
        if (a === b) return true;
        if (a == null || b == null || typeof a !== "object" || typeof b !== "object") return false;
        if (Array.isArray(a) || Array.isArray(b))
            return (
                Array.isArray(a) &&
                Array.isArray(b) &&
                a.length === b.length &&
                a.every((value, i) => A.same(value, b[i]))
            );
        const keys = Object.keys(a).filter((key) => a[key] !== undefined);
        return (
            keys.length === Object.keys(b).filter((key) => b[key] !== undefined).length &&
            keys.every((key) => A.own(b, key) && A.same(a[key], b[key]))
        );
    };
    A.own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
    A.route = (page, id) => "#" + page + (id ? "/" + encodeURIComponent(id) : "");
    A.query = (scope, selector) => scope.querySelector(selector);
    A.list = (scope, selector) => Array.from(scope.querySelectorAll(selector));
    A.download = (filename, content, mime) => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([content], { type: mime }));
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    };
    A.exportJSON = (filename, object, indent = 2) =>
        A.download(filename, JSON.stringify(object, null, indent) + "\n", "application/json");
    A.createSignal = () => {
        const callbacks = new Set();
        return {
            on(callback) {
                callbacks.add(callback);
                return () => callbacks.delete(callback);
            },
            emit(detail) {
                for (const callback of callbacks) callback(detail);
            },
        };
    };
    A.seeded = (seed, salt) => {
        let hash = 2166136261;
        for (const char of String(seed) + ":" + String(salt)) {
            hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
        }
        hash ^= hash >>> 13;
        hash = Math.imul(hash, 0x85ebca6b);
        hash ^= hash >>> 16;
        return (hash >>> 0) / 4294967296;
    };
})(Arena);
