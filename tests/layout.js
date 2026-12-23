"use strict";
const frame = document.querySelector("iframe"),
    start = document.querySelector("#start");
const width = document.querySelector("#width"),
    results = document.querySelector("#results");
width.onchange = () => (frame.width = width.value);
const paint = () => new Promise((resolve) => setTimeout(resolve, 60));
async function openPage(path) {
    await new Promise((resolve) => {
        frame.onload = resolve;
        frame.src = "../index.html" + path;
    });
    const w = frame.contentWindow;
    for (let i = 0; i < 180 && !w.Arena?.currentRoute?.(); i++) await paint();
    if (!w.Arena?.currentRoute?.()) throw Error("Page did not initialize: " + path);
    return w;
}
start.onclick = async () => {
    start.disabled = true;
    let passed = 0,
        failed = 0;
    results.textContent = "";
    function check(ok, label) {
        if (ok) passed++;
        else {
            failed++;
            results.textContent += "\nFAIL " + label;
        }
    }
    try {
        for (const simulation of [false, true]) {
            const w = await openPage(simulation ? "?club=sim#settings/tools" : "#home");
            const d = w.document,
                A = w.Arena;
            if (simulation) A.mainClubPlayers = async () => [A.makePlayer("Example A"), A.makePlayer("Example B")];
            check(A.version === "3.2.0", "asset version");
            if (!simulation) {
                await checkTournamentRetries(A, check);
                await checkViewer(w, check);
                w.location.hash = "practice";
                await paint();
                const board = d.querySelector(".practice .chessboard");
                check(board.querySelectorAll('[tabindex="0"]').length === 1, "one board tab stop");
                board.querySelector('[data-square="e2"]').focus();
                for (const key of ["Enter", "ArrowUp", "ArrowUp", "Escape"]) {
                    d.activeElement.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true }));
                }
                check(
                    d.activeElement.dataset.square === "e4" && !board.querySelector(".selected"),
                    "keyboard selection and cancellation"
                );
            }
            for (const lang of ["en", "pl"]) {
                A.i18n.setLanguage(lang);
                for (const path of simulation
                    ? ["settings/tools"]
                    : [
                          "home",
                          "battle",
                          "creator",
                          "creator/bulk",
                          "settings/general",
                          "settings/appearance",
                          "settings/engine",
                          "settings/data",
                          "help/privacy",
                          "help/changes",
                      ]) {
                    w.location.hash = path;
                    await paint();
                    const find = (selector) => d.querySelector(selector);
                    check(A.currentRoute().page === path.split("/")[0] && find("main h1"), path);
                    const changeValue = (input, value) => {
                        input.value = value;
                        input.dispatchEvent(new w.Event("change", { bubbles: true }));
                    };
                    if (path === "home" || path === "battle") {
                        const form = find("form.setup"),
                            fields = form.elements;
                        if (fields.source.value !== "quick") changeValue(fields.source, "quick");
                        check(!fields.whitefocus0.value && !fields.whitefocus1.value, "empty balanced specialities");
                        changeValue(fields.whitefocus0, "open");
                        check(fields.whitefocus1.querySelector('[value="open"]').disabled, "duplicate blocked");
                        changeValue(fields.whitefocus1, "activity");
                        fields.whitefight.value = "12";
                        form.querySelector('[data-action="swap"]').click();
                        check(
                            fields.blackfocus0.value === "open" &&
                                fields.blackfocus1.value === "activity" &&
                                fields.blackfight.value === "12",
                            "swap profile"
                        );
                        changeValue(fields.blackStyle, "perfect");
                        check(fields.blackfocus0.disabled && fields.blackfight.disabled, "Perfect ignores traits");
                        changeValue(fields.blackStyle, "balanced");
                        check(
                            !fields.blackfocus0.disabled && !fields.blackfocus0.value && !fields.blackfocus1.value,
                            "reset style"
                        );
                    }
                    if (path === "creator") {
                        const fields = find("#creator-form").elements;
                        check(!fields.focus0.value && !fields.focus1.value, "empty creator specialities");
                        check(
                            !fields.preset.querySelector('[value="king_hunter"]'),
                            "specialities separated from styles"
                        );
                        changeValue(fields.preset, "aggressive");
                        check(fields.focus0.value === "initiative" && !fields.focus1.value, "aggressive default");
                        changeValue(fields.preset, "perfect");
                        check(
                            fields.focus0.disabled && fields.focus1.disabled && fields.intensity.disabled,
                            "Perfect creator"
                        );
                    }
                    if (path === "creator/bulk") {
                        const f = find("#bulk-players").elements;
                        changeValue(f.style, "positional");
                        check(f.focus0.value === "activity" && !f.focus1.value, "bulk default speciality");
                        changeValue(f.style, "mixed");
                        f.source.value = "prefix";
                        f.source.dispatchEvent(new w.Event("input", { bubbles: true }));
                        check(!f.prefix.disabled && !f.count.disabled, "prefix and quantity");
                    }
                    if (path.startsWith("settings"))
                        check(d.querySelectorAll(".settings-tabs a").length === 4, "settings tabs");
                    if (path === "settings/data")
                        check(
                            find("[data-management]").firstElementChild.contains(find("#community")),
                            "generator first"
                        );
                    if (path === "settings/appearance") {
                        const form = find("#settings-form").elements;
                        const sample = find("[data-sample]");
                        const change = (name, value) => {
                            form[name].value = value;
                            form[name].dispatchEvent(new w.Event("input", { bubbles: true }));
                        };
                        change("contrast", "normal");
                        for (const theme of A.looks.boardTheme) {
                            change("boardTheme", theme);
                            const square = sample.querySelector(".dark-square");
                            const colour = w.getComputedStyle(square).backgroundColor;
                            for (const option of form.pieceStyle.options) {
                                change("pieceStyle", option.value);
                                check(
                                    w.getComputedStyle(square).backgroundColor === colour,
                                    theme + " independent of " + option.value
                                );
                            }
                        }
                        const html = d.documentElement;
                        const { scheme, contrast } = html.dataset;
                        html.dataset.scheme = "dark";
                        html.dataset.contrast = "high";
                        const button = w.getComputedStyle(find('[data-action="sample-move"]'));
                        check(
                            button.color === "rgb(255, 255, 255)" && button.backgroundColor === "rgb(8, 13, 20)",
                            "dark high contrast buttons"
                        );
                        Object.assign(html.dataset, { scheme, contrast });
                        change("contrast", "high");
                        check(
                            w.getComputedStyle(sample.querySelector(".dark-square")).backgroundColor ===
                                "rgb(81, 103, 127)",
                            "contrast preview"
                        );
                        check(
                            sample.querySelectorAll(".square").length === 64 && sample.querySelector(".check"),
                            "sample check"
                        );
                        find('[data-action="sample-move"]').click();
                        check(!sample.querySelector(".check"), "undo sample");
                        find('[data-action="restore-look"]').click();
                        check(
                            form.pieceStyle.value === "classic" && form.boardTheme.value === "green",
                            "appearance reset"
                        );
                        const season = find('[name="season"]');
                        for (const name of ["halloween", "easter", "autumn"]) {
                            season.value = name;
                            season.dispatchEvent(new w.Event("input", { bubbles: true }));
                            check(find(".theme-preview").dataset.season === name, name + " preview");
                        }
                        season.value = "winter";
                        season.dispatchEvent(new w.Event("input", { bubbles: true }));
                        check(find(".theme-preview").dataset.season === "winter", "winter preview");
                        check(!find("[data-unsaved]").hidden, "dirty settings");
                        find('[data-action="undo-settings"]').click();
                        await paint();
                        check(find("[data-unsaved]").hidden, "revert settings");
                    }
                    if (path === "help/changes") {
                        find('[data-action="expand"]').click();
                        check(
                            d.querySelectorAll(".release[open]").length === w.Arena.releases.length,
                            "expand releases"
                        );
                        const links = [...d.querySelectorAll(".release a")];
                        check(
                            links.length === w.Arena.releases.length &&
                                links.every(
                                    (a, i) =>
                                        (i === 0 && a.href === "https://github.com/Diamux/Chess-Arena/commit/main") ||
                                        /^https:\/\/github\.com\/Diamux\/Chess-Arena\/commit\/[0-9a-f]{40}$/.test(
                                            a.href
                                        ) && a.textContent.includes(a.href.split("/").pop().slice(0, 8))
                                ),
                            "commit links"
                        );
                    }
                    if (simulation) {
                        const f = find("#community").elements;
                        const set = (field, value) => {
                            field.value = value;
                            field.dispatchEvent(new w.Event("input", { bubbles: true }));
                        };
                        set(f.games, 50001);
                        check(
                            !find("[data-warning]").hidden && find('#community [type="submit"]').disabled,
                            "history limit"
                        );
                        find('[data-action="sim-fit"]').click();
                        check(+f.games.value === 50000, "fit history");
                        set(f.games, 32);
                        set(f.source, "copy");
                        await paint();
                        check(d.querySelectorAll("[data-list] input:checked").length === 2, "copy selection");
                        f.allCopies.click();
                        check(find('#community [type="submit"]').disabled, "reject empty selection");
                        f.allCopies.click();
                        if (!f.source.querySelector('[value="mix"]').disabled) {
                            set(f.source, "mix");
                            set(f.players, 1024);
                            check(find('#community [type="submit"]').disabled, "reject oversized roster");
                        }
                        set(f.source, "new");
                        set(f.players, 32);
                        set(f.method, "library");
                        check(find("[data-personal]").disabled, "library disables custom profiles");
                        set(f.method, "fresh");
                        set(f.strengthType, "weighted");
                        check(
                            !find("[data-distribution] [data-weights]").hidden && find("[data-weights]").hidden,
                            "independent weights"
                        );
                        set(f.strengthType, "skill");
                        check(
                            !find("[data-range]").hidden &&
                                f.lowestSkill.value === "1" &&
                                f.highestSkill.value === "20",
                            "skill range"
                        );
                        check(find("[data-estimate]").textContent.includes("1–20"), "summary");
                    }
                    for (const px of [1366, 768, 390, 320]) {
                        frame.width = px;
                        await paint();
                        const rect = (name) => find('main [name="' + name + '"]').getBoundingClientRect();
                        if (path === "creator/bulk") {
                            check(rect("count").width < rect("style").width, "compact quantity " + px);
                            check(
                                Math.abs(rect("style").width - rect("group").width) < 1,
                                "equal style and category " + px
                            );
                        }
                        if (path === "settings/general" && px > 510) {
                            const [move, capture, checkSound, end] = [
                                "soundMove",
                                "soundCapture",
                                "soundCheck",
                                "soundEnd",
                            ].map(rect);
                            check(
                                move.top === capture.top &&
                                    checkSound.top === end.top &&
                                    end.top > move.top &&
                                    move.left === checkSound.left &&
                                    capture.left === end.left,
                                "paired sound controls " + px
                            );
                        }
                        if (path === "settings/general") {
                            const learning = find(".learning-settings");
                            const panel = find('[name="autosave"]').closest(".panel");
                            check(learning.getBoundingClientRect().top - panel.getBoundingClientRect().bottom === 12,
                                "learning panel spacing " + px);
                            learning.open = true;
                            check(rect("freeze").width === 16 && rect("freeze").left === rect("autosave").left,
                                "learning checkboxes " + px);
                            learning.open = false;
                            const save = find('[name="autosave"]').closest("label");
                            const help = save.nextElementSibling.getBoundingClientRect();
                            check(help.left - save.getBoundingClientRect().right <= 5, "inline save help " + px);
                            check(
                                rect("fastMoves").left === rect("autosave").left &&
                                    rect("fastMoves").bottom < rect("autosave").top,
                                "stacked play options " + px
                            );
                        }
                        const overflow = d.documentElement.scrollWidth - d.documentElement.clientWidth;
                        const clipped = [
                            ...d.querySelectorAll("main .panel, main input, main select, main button, .mast-tools"),
                        ].filter((el) => el.getBoundingClientRect().right > w.innerWidth + 1);
                        check(
                            overflow <= 1 && !clipped.length,
                            [lang, path, px, overflow, ...clipped.map((el) => el.name || el.className)].join(" ")
                        );
                    }
                }
            }
        }
    } catch (e) {
        check(false, e.stack || e.message);
    } finally {
        results.textContent += "\n" + passed + " passed, " + failed + " failed";
        width.onchange();
        start.disabled = false;
    }
};

async function checkTournamentRetries(A, check) {
    const byId = A.tournamentById, phase = A.store.tournamentPhase;
    const pauses = [];
    const emit = (id, termination, kind = "finish") => {
        const record = { event: { tournamentId: id, fixture: 0 }, status: "interrupted", termination };
        A.gameChanged.emit({ kind, match: { record } });
    };
    try {
        A.tournamentById = () => ({ phase: "running" });
        A.store.tournamentPhase = async (id, state, reason) => pauses.push([id, state, reason].join("/"));
        for (const [index, cause] of ["clockDisturbed", "engineError"].entries()) {
            const start = Date.now();
            emit("cup", cause);
            const retry = A.tournamentRetry("cup");
            check(retry?.due >= start + 5000 * (index + 1) && retry.attempt === index + 1 && !pauses.length,
                "retry tournament fixture " + cause);
        }
        emit("cup", "engineError");
        emit("other", "clockDisturbed", "save-failed");
        check(pauses.join() === "cup/paused/engineError,other/paused/save", "retry limit and save protection");
        await paint();
    } finally {
        A.tournamentById = byId;
        A.store.tournamentPhase = phase;
        A.store.changed.emit("tournament");
    }
}

async function checkViewer(w, check) {
    const A = w.Arena,
        d = w.document,
        container = d.createElement("div");
    d.body.append(container);
    const game = new w.Chess(),
        moves = [],
        clock = { w: null, b: null };
    const record = {
        id: "test-viewer",
        runtime: { threads: 1, hashMB: 16 },
        arenaId: "unlimited",
        control: A.communityControl(),
        status: "in_progress",
        white: A.snapshot(A.makePlayer("White")),
        black: A.snapshot(A.makePlayer("Black")),
        initialFen: A.startFen,
        moves,
        finalClocks: clock,
    };
    const current = {
        game,
        viewer: { mode: "live", cursor: 0, speed: 1 },
        record,
        live: true,
        phase: "playing",
        clock: { snapshot: () => clock },
        liveInfo: null,
    };
    const score = { kind: "cp", value: 42, bound: null };
    const push = (uci) => {
        const m = A.playUci(game, uci);
        moves.push({
            uci,
            san: m.san,
            from: m.from,
            to: m.to,
            color: m.color,
            fen: game.fen(),
            clocks: clock,
            why: {
                uci,
                best: uci,
                selectedScore: score,
                bestScore: score,
                traits: {},
                reason: "perfect",
                candidates: [{ uci, score, reason: "chosen", loss: 0 }],
                loss: 0,
                bonus: 0,
                noise: 0,
                risk: 0,
            },
        });
        A.gameChanged.emit({ kind: "move", match: current });
    };
    let view;
    const original = A.liveMatches,
        audio = A.liveAudio,
        sw = A.switchTable;
    try {
        const second = { ...current, viewer: { ...current.viewer }, record: { ...record, id: "second" } };
        A.liveMatches = () => [current, second];
        A.liveAudio = () => {};
        push("e2e4");
        view = A.matchView(container, current, false);
        const click = (key) => container.querySelector('[data-action="' + key + '"]').click();
        for (const detail of container.querySelectorAll("[data-why] details")) detail.open = true;
        push("e7e5");
        click("focus-board");
        check(d.body.classList.contains("focus-board"), "focus mode");
        click("focus-board");
        click("flip");
        check(container.querySelectorAll("[data-why] details[open]").length === 2, "nested move details");
        click("pin");
        push("g1f3");
        check(current.viewer.cursor === 2, "pinned move");
        d.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: "End", bubbles: true }));
        push("b8c6");
        check(current.viewer.mode === "live" && current.viewer.cursor === 4, "End follows new moves");
        let target;
        A.switchTable = (m) => (target = m);
        click("table-next");
        check(target === second, "next table");
        current.live = false;
        Object.assign(record, { status: "finished", result: "0-1", termination: "checkmate" });
        A.gameChanged.emit({ kind: "finish", match: current });
        check(
            !container.querySelector('[data-side="b"] [data-winner]').hidden &&
                container.querySelector('[data-side="w"] [data-winner]').hidden,
            "winner follows color after flip"
        );
        record.result = "1/2-1/2";
        A.gameChanged.emit({ kind: "finish", match: current });
        check(!container.querySelector("[data-winner]:not([hidden])"), "no winner on draw");
        view.destroy();
        view = null;
        const byId = A.tournamentById,
            progress = A.tournamentProgress,
            delay = A.store.data.settings.switchDelay;
        try {
            const next = {
                ...second,
                record: {
                    ...second.record,
                    id: "next",
                    event: { tournamentId: "cup", fixture: 1 },
                    white: record.black,
                    black: record.white,
                },
            };
            second.record.event = { tournamentId: "cup", fixture: 8 };
            record.event = { tournamentId: "cup", fixture: 0 };
            A.tournamentById = () => ({ id: "cup", name: "Final", series: { final: 3 } });
            A.tournamentProgress = () => ({ bracket: { nodes: [{ fixtures: [{ index: 0 }, { index: 1 }] }] } });
            A.store.data.settings.switchDelay = 0;
            A.liveMatches = () => [second];
            view = A.matchView(container, current, false);
            const auto = container.querySelector("[data-continuous]");
            target = null;
            auto.value = "series";
            auto.dispatchEvent(new w.Event("change"));
            check(!target, "wait for same series");
            A.liveMatches = () => [second, next];
            view.active();
            check(target === next, "instant switch to game 2 after color swap");
            target = null;
            A.follow("cup", record.white.playerId);
            A.tournamentProgress = () => ({
                waiting: [],
                bracket: { nodes: [{ slots: [{ side: record.white }], fixtures: [{ index: 0 }] }] },
            });
            A.liveMatches = () => [];
            view.active();
            auto.value = "player";
            auto.dispatchEvent(new w.Event("change"));
            A.liveMatches = () => [{ ...next, record: { ...next.record, event: { tournamentId: "other", fixture: 1 } } }];
            view.active();
            check(!target, "do not follow a player into another event");
            A.liveMatches = () => [next];
            view.active();
            check(target === next, "follow the player outside the completed series");
            A.follow("cup", "");
            auto.value = "off";
            auto.dispatchEvent(new w.Event("change"));
            view.destroy();
            view = null;
        } finally {
            A.tournamentById = byId;
            A.tournamentProgress = progress;
            A.store.data.settings.switchDelay = delay;
        }
        const roster = Array.from({ length: 8 }, (_, i) => A.snapshot(A.makePlayer("Player " + i)));
        const event = {
            id: "cup",
            format: "single-elimination",
            legs: 1,
            roster,
            arenaId: "rapid",
            control: A.arenas.rapid.controls[0],
        };
        container.innerHTML = A.tournamentBracketControls();
        view = A.mountTournamentBracket(container);
        view.show(A.tournamentProgress(event, []).bracket, new Map());
        check(container.querySelectorAll("[data-bracket-node]").length === 7, "complete single elimination bracket");
        check(!!container.querySelector(".bracket-lines path"), "bracket connectors");
        const select = container.querySelector("[data-bracket-round]");
        select.value = "2";
        select.dispatchEvent(new w.Event("change"));
        check(
            container.querySelectorAll("[data-bracket-stage]:not([hidden])").length === 2 &&
                container.querySelector(".bracket-lines path")?.getAttribute("d"),
            "round 2 through final with connectors"
        );
        select.value = "";
        select.dispatchEvent(new w.Event("change"));
        const event3 = { ...event, series: { opening: 3, later: 3, final: 3 } };
        const start = A.tournamentProgress(event3, []);
        view.show(start.bracket, new Map());
        const first = start.waiting[0];
        const saved = {
            ...first,
            id: "one",
            status: "finished",
            result: "0-1",
            initialFen: A.startFen,
            arenaId: event3.arenaId,
            control: event3.control,
            event: { tournamentId: event3.id, fixture: first.index },
        };
        const after = A.tournamentProgress(event3, [saved]);
        const other = container.querySelector('[data-bracket-node="1"]');
        view.show(after.bracket, new Map());
        check(other === container.querySelector('[data-bracket-node="1"]'), "unrelated series retains its DOM");
        const detail = container.querySelector("details");
        detail.open = true;
        await paint();
        check(
            detail.querySelector("a").textContent.includes(first.black.name) &&
                detail.querySelector("strong").textContent === "0–1",
            "named game winner and running score"
        );
        const priorEvent = A.tournamentById,
            priorProgress = A.tournamentProgress;
        try {
            A.tournamentById = () => event3;
            A.tournamentProgress = () => after;
            const next = after.waiting.find((f) => f.nodeIndex === 0);
            const liveRecord = {
                ...saved,
                ...next,
                id: "two",
                status: "in_progress",
                event: { tournamentId: event3.id, fixture: next.index },
            };
            const panel = d.createElement("div");
            panel.innerHTML = A.seriesPanel(liveRecord);
            check(
                panel.querySelector(".series-line strong").textContent === first.white.name &&
                    panel.querySelector(".series-games a").textContent.includes(first.black.name),
                "spectator keeps seat order"
            );
            A.follow(event3.id, first.black.playerId);
            check(
                A.matchesLiveFilters(liveRecord, { following: true, round: "1" }) &&
                    !A.matchesLiveFilters(liveRecord, { following: true, round: "2" }),
                "live filters"
            );
            view.destroy();
            container.innerHTML = A.tournamentBracketControls();
            view = A.mountTournamentBracket(container, event3);
            view.show(after.bracket, new Map());
            check(container.querySelectorAll(".tracked").length === 1, "player path in bracket");
        } finally {
            A.follow(event3.id, "");
            A.tournamentById = priorEvent;
            A.tournamentProgress = priorProgress;
        }
    } finally {
        view?.destroy();
        A.liveMatches = original;
        A.liveAudio = audio;
        A.switchTable = sw;
        container.remove();
    }
}
