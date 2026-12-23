(function () {
    "use strict";
    const time = (base, increment = 0, label = base + "+" + increment) => ({
        id: label,
        label,
        whiteMs: base * 60000,
        blackMs: base * 60000,
        incrementMs: increment * 1000,
    });
    const limit = (mode, value, id) => ({ id, search: { mode, value } });
    const arenas = {
        hyperbullet: { name: "HyperBullet", icon: "bolt", controls: [time(0.25, 0, "0:15"), time(0.5, 0, "0:30")] },
        bullet: { name: "Bullet", icon: "bullet", controls: [time(1), time(1, 1), time(2, 1)] },
        blitz: { name: "Blitz", icon: "timer", controls: [time(3), time(3, 2), time(5), time(5, 3)] },
        rapid: { name: "Rapid", icon: "clock", controls: [time(10), time(10, 5), time(15), time(15, 10)] },
        classical: { name: "Classical", icon: "cup", controls: [time(30), time(30, 20), time(60)] },
        unlimited: {
            name: "Unlimited",
            icon: "infinity",
            controls: [
                limit("depth", 8, "depth8"),
                limit("movetime", 180, "time180"),
                limit("nodes", 30000, "nodes30000"),
                limit("depth", 4, "depth4"),
                ...[3, 6, 9, 12, 80].map((n) => limit("depth", n, "depth" + n)),
            ],
        },
        custom: { name: "Custom", icon: "tools", controls: [] },
    };
    for (const [id, arena] of Object.entries(arenas)) {
        arena.id = id;
        arena.ranked = id !== "custom";
    }
    const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const defaults = {
        queue: {
            enabled: false,
            arenaId: "blitz",
            tempo: "3+2",
            rotation: [],
            rated: true,
            rest: 5,
            playerIds: null,
            pauseReason: null,
            parallel: 31,
        },
        series: { opening: 1, later: 3, final: 5 },
        engine: {
            type: "stockfish",
            version: null,
            strengthMode: "full",
            targetElo: 1800,
            skillLevel: 12,
            searchMode: "clock",
            depth: 9,
            moveTimeMs: 180,
            nodeLimit: 30000,
            threads: 1,
            hashMB: 16,
            multiPV: 4,
            ponder: false,
        },
        categories: ["aggressive", "defensive", "gambit", "other"].map((id) => ({ id, name: null })),
        settings: {
            freeze: false,
            bookMemory: true,
            errorMemory: true,
            adapt: true,
            autoStudy: false,
            memory: "standard",
            evolutionMode: "round",
            lang: null,
            arena: "blitz",
            tempo: "3+2",
            speed: 1,
            switchDelay: 5,
            fastMoves: false,
            autosave: true,
            detail: "standard",
            lightField: "#f3edc8",
            darkField: "#89a469",
            tint: false,
            scheme: "light",
            pieceSize: "standard",
            outside: false,
            outline: false,
            underline: false,
            strongFocus: false,
            symbols: true,
            season: "auto",
            ornaments: true,
            snowfall: true,
            boardTheme: "green",
            pieceStyle: "classic",
            boardSize: 440,
            animation: true,
            contrast: "system",
            textSize: "normal",
            motion: "system",
            tables: 0,
            searchThreads: 1,
            animationMs: 140,
            highlight: true,
            checkHighlight: true,
            coordinates: true,
            soundMove: true,
            soundCapture: true,
            soundCheck: true,
            soundEnd: true,
            volume: 35,
            engine: null,
            folders: { arenas: true, players: true, stars: true },
        },
    };
    function hardwareCapacity(cores, memory) {
        const cpu = Math.min(32, Math.max(2, Math.floor(cores) || 4));
        const memoryCap = !memory ? 12 : memory <= 2 ? 2 : memory <= 4 ? 8 : memory >= 8 ? 32 : 24;
        const tables = Math.min(cpu, memoryCap);
        const hashBudget = memory && memory <= 2 ? 32 : memory && memory <= 4 ? 64 : 128;
        return { cpu, tables, hashBudget, automatic: Math.min(tables, Math.max(2, Math.floor(cpu / 2)), 8) };
    }
    const tableLimit = (settings, hardware) => Math.min(hardware.tables, settings.tables || hardware.automatic);
    window.Arena = {
        looks: {
            scheme: ["light", "dark", "system"],
            contrast: ["system", "normal", "high"],
            textSize: ["normal", "medium", "large", "xl"],
            boardTheme: [
                "green",
                "wood",
                "gray",
                "club",
                "walnut",
                "tournament",
                "blue",
                "night",
                "contrast",
                "custom",
            ],
            pieceStyle: ["classic", "sepia", "staunton", "club", "diagram", "walnut", "bold"],
            pieceSize: ["small", "standard", "large"],
        },
        seasons: ["auto", "classic", "spring", "summer", "autumn", "winter", "christmas", "halloween", "easter"],
        simulation: new URLSearchParams(location.search).get("club") === "sim",
        version: "3.2.0",
        schemaVersion: 2,
        engineBuild: "Stockfish 17.1 Lite WASM",
        startFen,
        arenas,
        defaults,
        speeds: [0.25, 0.5, 1, 2, 5, 10, 100],
        avatars: ["wN", "bN", "wK", "bK", "wQ", "bQ", "wR", "bR", "wB", "bB", "wP", "bP"],
        profileColors: [
            "#597a32",
            "#436b8c",
            "#8d5433",
            "#793e56",
            "#635c92",
            "#505a5e",
            "#236b64",
            "#9b6b18",
            "#993d35",
            "#485577",
            "#695343",
            "#48683f",
        ],
        ratedArenas: Object.keys(arenas).filter((id) => arenas[id].ranked),
        maxPlies: 600,
        maxImportBytes: 256 * 1024 * 1024,
        hardwareCapacity,
        hardware: hardwareCapacity(navigator.hardwareConcurrency, navigator.deviceMemory),
        maxTables: 32,
        maxSearchThreads: 8,
        maxTournamentPlayers: 1024,
        maxBulkPlayers: 1024,
        maxQueues: 32,
        legacyQueueId: "default",
        seriesLengths: [1, 3, 5, 7],
        maxPrizePool: 1000000000,
        tournamentErrors: ["engineError", "clockDisturbed", "moveLimit", "illegal"],
        pauseReasons: ["interrupted", "config", "save", "emergency"],
        tournamentFormats: [
            "round-robin",
            "swiss",
            "single-elimination",
            "double-elimination",
            "swiss-playoff",
            "cycle",
        ],
        leagueArenas: ["bullet", "blitz", "rapid", "unlimited"],
        searchRanges: { depth: [1, 80], movetime: [10, 60000], nodes: [100, 10000000] },
    };
    const A = window.Arena;
    // Gregorian Easter, local calendar. Holidays override northern hemisphere seasons.
    A.seasonAt = (date, choice = "auto") => {
        if (choice !== "auto") return choice;
        const y = date.getFullYear(),
            m = date.getMonth() + 1,
            d = date.getDate();
        if ((m === 12 && d >= 15) || (m === 1 && d <= 6)) return "christmas";
        if (m === 10 && d >= 25) return "halloween";
        const a = y % 19,
            b = Math.floor(y / 100),
            c = y % 100;
        const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
        const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
        const v = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
        const delta = (Date.UTC(y, m - 1, d) - Date.UTC(y, Math.floor(v / 31) - 1, 1 + (v % 31))) / 86400000;
        if (delta >= -6 && delta <= 2) return "easter";
        return ["winter", "spring", "summer", "autumn"][Math.floor((m % 12) / 3)];
    };
    A.tableLimit = (settings = A.store?.data.settings || defaults.settings) => tableLimit(settings, A.hardware);
    A.autoTableLimit = (settings) => Math.max(1, A.tableLimit(settings) - 1);
    A.sharedHashLimit = (settings) => Math.max(4, Math.floor(A.hardware.hashBudget / A.tableLimit(settings)));
    A.rosterLimit = (format) => (["cycle", "round-robin"].includes(format) ? 128 : 1024);
    A.matchDefaults = {
        byElo: true,
        initial: 50,
        maximum: 250,
        expand: true,
        avoid: true,
        balance: true,
        newcomers: true,
        random: false,
        target50: false,
    };
    A.hasSwissRounds = (format) => format === "swiss" || format === "swiss-playoff";
    A.swissRoundLimit = (count) => Math.max(1, Math.min(15, count % 2 ? count : count - 1));
    A.hasBracket = (format) => ["single-elimination", "double-elimination", "swiss-playoff"].includes(format);
})();
