(function (A) {
    "use strict";
    A.styleOptions = (selected, all = false, includeSaved = false) => {
        const builtIn = A.playingStyles.map((id) => A.keyOption(id, "style." + id, selected)).join("");
        const saved =
            includeSaved && A.store.data.presets.length
                ? `<optgroup label="${A.txt("preset.group.saved")}" data-group-label="preset.group.saved">${A.store.data.presets.map((row) => A.option("user:" + row.id, row.name, selected)).join("")}</optgroup>`
                : "";
        return (all ? A.keyOption("", "common.all", selected) : "") + builtIn + saved;
    };
    A.temperament = ["intensity", "riskTolerance", "complexity", "randomness", "fight"];
    A.focusFields = (prefix, personality) =>
        [0, 1]
            .map((i) => {
                const selected = A.identity(personality).focus[i] || "";
                const options = A.specialties.map((key) => A.keyOption(key, "focus." + key, selected)).join("");
                return A.field(
                    "evo.focus" + i,
                    `<select name="${prefix}focus${i}">${A.keyOption("", "evo.none", selected)}${options}</select>`
                );
            })
            .join("");
    A.focusValues = (fields, prefix = "") =>
        [fields[prefix + "focus0"].value, fields[prefix + "focus1"].value].filter(Boolean);
    A.syncFocus = (fields, prefix, personality, reset = false) => {
        const { base, focus } = A.identity(personality);
        const inputs = [fields[prefix + "focus0"], fields[prefix + "focus1"]];
        if (reset) inputs.forEach((input, i) => (input.value = focus[i] || ""));
        for (const [i, input] of inputs.entries()) {
            input.disabled = base === "perfect";
            for (const option of input.options)
                option.disabled = !!option.value && option.value === inputs[1 - i].value;
        }
    };
    A.selectedStyle = (value, presets = A.store.data.presets) =>
        A.presets[value] || presets.find((row) => "user:" + row.id === value)?.personality;
    A.withFocus = (personality, focus) => {
        const identity = A.identity(personality);
        if (identity.base === "perfect" || A.same(identity.focus, focus)) return A.clone(personality);
        return { ...personality, ...identity, focus };
    };
})(Arena);
