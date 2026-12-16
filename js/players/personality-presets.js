(function (A) {
    "use strict";
    A.traits = [
        "aggression", "defense", "riskTolerance", "sacrificePreference", "tradePreference",
        "centerControl", "pieceActivity", "kingSafety", "randomness", "drawPreference"
    ];
    const rows = {
        perfect:          [50, 50, 50, 50, 50, 50, 50, 50,  0, 50,   0],
        balanced:         [56, 55, 45, 50, 50, 60, 65, 60,  0, 45,  35],
        aggressive:       [85, 25, 70, 65, 20, 60, 85, 40,  5, 10,  70],
        very_aggressive:  [98, 14, 86, 82, 12, 72, 92, 24,  7,  4, 115],
        gambit:           [88, 30, 84, 98, 19, 70, 92, 35,  8,  8, 130],
        defensive:        [22, 94, 14, 16, 68, 61, 43, 95,  0, 62,  30],
        passive:          [14, 77, 22, 21, 64, 45, 23, 86,  2, 72,  45],
        very_passive:     [ 5, 85, 10,  7, 78, 32, 10, 92,  0, 91,  65],
        positional:       [41, 66, 35, 27, 48, 96, 79, 74,  1, 55,  45],
        tactical:         [83, 49, 64, 69, 35, 64, 93, 52,  5, 20,  65],
        endgame:          [29, 68, 26, 19, 96, 60, 67, 75,  0, 59,  50],
        chaotic:          [74, 35, 87, 81, 33, 47, 74, 25, 95, 14, 150],
        anti_draw:        [74, 43, 70, 60, 15, 72, 82, 56,  6,  0,  85],
        king_hunter:      [97, 33, 74, 83, 45, 54, 91, 28,  3,  9,  92],
        initiative:       [72, 45, 66, 59,  8, 63,100, 54,  0, 18,  75],
        counterattack:    [76, 88, 47, 44, 58, 65, 81, 91,  2, 36,  54],
        center_strategist:[65, 68, 34, 30, 43,100, 83, 78,  0, 42,  50],
        materialist:      [58, 78,  7,  0, 75, 58, 49, 88,  0, 61,  22],
        simplifier:       [21, 71, 22, 10,100, 58, 58, 82,  0, 79,  55],
        custom:           [54, 53, 48, 49, 51, 59, 63, 56,  3, 43,  40]
    };
    A.presets = Object.fromEntries(Object.entries(rows).map(([id, values]) => [
        id, { preset: id, ...Object.fromEntries(A.traits.map((trait, i) => [trait, values[i]])), maxEvaluationLossCp: values[10] }
    ]));
    A.presetGroups = {
        basics: ["balanced", "perfect", "custom"],
        tactics: ["aggressive", "very_aggressive", "gambit", "tactical", "king_hunter", "initiative", "chaotic", "anti_draw"],
        strategy: ["positional", "center_strategist", "defensive", "counterattack", "materialist", "simplifier",
            "endgame", "passive", "very_passive"]
    };
    A.makePlayer = (name = "", preset = "balanced", engine = {}) => ({
        id: A.id(), revision: 1, schemaVersion: A.schemaVersion, name, description: "", avatar: "wN",
        category: "other", color: A.profileColors[0], archived: false,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        engine: { ...A.defaults.engine, version: A.engineInfo?.name || A.engineBuild, ...engine },
        personality: A.clone(A.presets[preset]), revisions: []
    });
    A.snapshot = (player, playerId = player.id) => ({
        playerId, revision: player.revision, name: player.name, avatar: player.avatar, color: player.color,
        engine: A.clone(player.engine), personality: A.clone(player.personality)
    });
})(Arena);
