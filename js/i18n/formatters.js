(function (A) {
    "use strict";
    const numbers = new Map(),
        dates = new Map();
    A.num = (value, places = 0) => {
        if (!Number.isFinite(value)) return A.t("common.na");
        const key = A.i18n.locale + "/" + places;
        if (!numbers.has(key))
            numbers.set(key, new Intl.NumberFormat(A.i18n.locale, { maximumFractionDigits: places }));
        return numbers.get(key).format(value);
    };
    A.date = (value, time = false) => {
        if (!value) return A.t("common.na");
        const key = A.i18n.locale + "/" + time;
        if (!dates.has(key))
            dates.set(
                key,
                new Intl.DateTimeFormat(
                    A.i18n.locale,
                    time ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "medium" }
                )
            );
        return dates.get(key).format(new Date(value));
    };
    A.percent = (value) => (Number.isFinite(value) ? A.num(value * 100, 1) + "%" : A.t("common.na"));
    A.signed = (value, places = 0) => (value > 0 ? "+" + A.num(value, places) : A.num(value, places));
    A.controlLabel = (control) => {
        if (control.label) return control.label;
        const parts = [];
        if (control.whiteMs) {
            const clock = (ms) => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
            const white = clock(control.whiteMs),
                black = clock(control.blackMs);
            parts.push((white === black ? white : white + " / " + black) + " +" + A.num(control.incrementMs / 1000, 3));
        }
        if (control.search) parts.push(A.t("limit." + control.search.mode, { value: A.num(control.search.value) }));
        return parts.join(" · ") || A.t("arena.custom");
    };
    A.arenaName = (id) => (id === "custom" ? A.t("arena.custom") : A.arenas[id]?.name || A.t("common.na"));
    A.styleLabel = (p) => {
        const { base, focus } = A.identity(p);
        return [A.styleName(base), ...(base === "perfect" ? [] : focus.map((key) => A.t("focus." + key)))].join(" · ");
    };
    A.styleName = (id) => A.t("style." + id);
    A.scoreLabel = (score) =>
        !score
            ? A.t("common.na")
            : score.kind === "mate"
              ? (score.value < 0 ? "−" : "+") + "M" + Math.abs(score.value)
              : A.signed(score.value / 100, 2);
    A.clockLabel = (ms, live = false) => {
        if (ms === null || ms === undefined) return "∞";
        const detailed = live || ms < 10000;
        const ticksPerSecond = detailed ? 10 : 1;
        const ticks = Math.max(0, Math.ceil(ms / (1000 / ticksPerSecond)));
        const seconds = Math.floor(ticks / ticksPerSecond);
        const label = String(Math.floor(seconds / 60)) + ":" + String(seconds % 60).padStart(2, "0");
        return detailed ? label + (A.i18n.language === "pl" ? "," : ".") + (ticks % ticksPerSecond) : label;
    };
})(Arena);
