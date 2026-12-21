(function (A) {
    "use strict";
    const { tests } = A.tests;
    async function run() {
        const list = document.getElementById("results"),
            summary = document.getElementById("summary");
        let passed = 0;
        for (const entry of tests) {
            const result = document.createElement("li");
            try {
                await entry.run();
                passed++;
                result.textContent = "PASS " + entry.name;
            } catch (error) {
                result.textContent = "FAIL " + entry.name + " (" + error.message + ")";
            }
            list.append(result);
        }
        summary.textContent = passed + " / " + tests.length + " passed";
        summary.dataset.passed = String(passed);
        summary.dataset.total = String(tests.length);
        document.getElementById("run-lab").disabled = false;
    }
    void run();
})(Arena);
