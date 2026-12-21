(function (A) {
    "use strict";
    const dictionaries = Object.create(null);
    const changed = A.createSignal();
    const browserLanguage = () => {
        const language = (navigator.languages?.[0] || navigator.language || "").toLowerCase();
        const exact = Object.keys(dictionaries).find((id) => dictionaries[id].locale.toLowerCase() === language);
        const base = language.split("-")[0];
        return exact || (A.own(dictionaries, base) ? base : "pl");
    };
    let current = "pl";
    A.i18n = {
        changed,
        browserLanguage,
        register(id, locale, dictionary) {
            dictionaries[id] = { locale, dictionary: Object.freeze(dictionary) };
        },
        languages() {
            return Object.keys(dictionaries);
        },
        languageName(id) {
            const entry = dictionaries[current]?.dictionary["language." + id];
            return entry || new Intl.DisplayNames([this.locale], { type: "language" }).of(id);
        },
        get language() {
            return current;
        },
        get locale() {
            return dictionaries[current]?.locale || "pl-PL";
        },
        setLanguage(id) {
            if (!A.own(dictionaries, id)) id = browserLanguage();
            const was = current;
            current = id;
            document.documentElement.lang = current;
            if (was !== id) changed.emit(id);
        },
        keys(id) {
            return Object.keys(dictionaries[id]?.dictionary || {});
        },
        has(key) {
            return A.own(dictionaries[current].dictionary, key);
        },
    };
    A.t = (key, vars = {}) => {
        const entry = dictionaries[current]?.dictionary[key] ?? dictionaries.pl?.dictionary[key] ?? key;
        const template =
            typeof entry === "object"
                ? (entry[new Intl.PluralRules(A.i18n.locale).select(vars.count)] ?? entry.other)
                : entry;
        return template.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
    };
    A.localize = (root) => {
        for (const node of A.list(root, "[data-t]")) node.textContent = A.t(node.dataset.t);
        for (const node of A.list(root, "[data-placeholder]")) node.placeholder = A.t(node.dataset.placeholder);
        for (const node of A.list(root, "[data-title]")) node.title = A.t(node.dataset.title);
        for (const node of A.list(root, "[data-aria]")) node.setAttribute("aria-label", A.t(node.dataset.aria));
        for (const node of A.list(root, "[data-group-label]")) node.label = A.t(node.dataset.groupLabel);
    };
})(Arena);
