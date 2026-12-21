(function (A) {
    "use strict";
    const portableScript = new URL("../../vendor/stockfish/stockfish-offline.js", document.currentScript.src);
    let portablePromise;
    function loadPortable() {
        if (portablePromise) return portablePromise;
        const download = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = portableScript.href;
            script.onload = () => {
                script.remove();
                resolve();
            };
            script.onerror = () => {
                script.remove();
                reject(new Error("error.engineUnavailable"));
            };
            document.head.append(script);
        });
        portablePromise = download
            .then(async () => {
                const encoded = A.stockfishBase64,
                    source = A.stockfishSource;
                delete A.stockfishBase64;
                delete A.stockfishSource;
                if (!encoded || !source) A.fail("error.engineUnavailable");
                const bytes =
                    typeof Uint8Array.fromBase64 === "function"
                        ? Uint8Array.fromBase64(encoded)
                        : decodeBase64(encoded);
                const module = await WebAssembly.compile(bytes);
                const start = `self.onmessage = ({ data }) => {
                self.onmessage = null;
                let code = data;
                function instantiateOfflineStockfish(imports, receive) {
                    const module = code instanceof WebAssembly.Module ? code : new WebAssembly.Module(code);
                    code = null;
                    const instance = new WebAssembly.Instance(module, imports);
                    receive(instance, module);
                    return instance.exports;
                }
`;
                const url = URL.createObjectURL(new Blob([start, source, "\n};"], { type: "application/javascript" }));
                return { url, module, bytes };
            })
            .catch((error) => {
                portablePromise = null;
                throw error;
            });
        return portablePromise;
    }
    function decodeBase64(encoded) {
        const binary = atob(encoded),
            bytes = new Uint8Array(binary.length);
        for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
        return bytes;
    }
    function engineOptions(config, available, threads) {
        const bounded = (key, value) => A.clamp(value, available[key].min, available[key].max);
        const entries = [
            ["Threads", threads],
            ["Hash", config.hashMB],
            ["MultiPV", config.multiPV],
            ["UCI_ShowWDL", true],
            ["UCI_LimitStrength", config.strengthMode === "elo"],
        ];
        if (config.strengthMode === "elo") entries.push(["UCI_Elo", config.targetElo]);
        entries.push([
            "Skill Level",
            config.strengthMode === "rookie"
                ? 0
                : config.strengthMode === "skill"
                  ? config.skillLevel
                  : available["Skill Level"]?.max,
        ]);
        if (available.Ponder) entries.push(["Ponder", false]);
        return entries
            .filter(([key, value]) => A.own(available, key) && value !== undefined)
            .map(([key, value]) => [key, available[key].type === "spin" ? bounded(key, value) : value]);
    }
    A.Stockfish = class Stockfish {
        constructor(threaded = Boolean(A.engineInfo?.threaded)) {
            this.options = Object.create(null);
            this.name = null;
            this.pending = null;
            this.threaded = false;
            this.worker = null;
            this.applied = new Map();
            this.closed = false;
        }
        async open() {
            if (!window.Worker || !window.WebAssembly) A.fail("error.engineUnavailable");
            const portable = await loadPortable();
            if (this.closed) A.fail("error.engineCancelled");
            this.worker = new Worker(portable.url);
            this.worker.onmessage = (event) => {
                if (typeof event.data !== "string") return;
                for (const line of event.data.split(/\r?\n/)) this.receive(line);
            };
            this.worker.onerror = (event) => {
                event.preventDefault();
                this.close("error.engineUnavailable");
            };
            this.worker.onmessageerror = () => this.close("error.engineResponse");
            if (portable) {
                if (portable.module) {
                    try {
                        this.worker.postMessage(portable.module);
                        portable.bytes = null;
                        return;
                    } catch (error) {
                        if (error.name !== "DataCloneError" || !portable.bytes) throw error;
                        portable.module = null;
                    }
                }
                const bytes = portable.bytes.slice();
                this.worker.postMessage(bytes.buffer, [bytes.buffer]);
            }
        }
        send(command) {
            this.worker?.postMessage(command);
        }
        receive(line) {
            if (line.startsWith("id name ")) this.name = line.slice(8).trim();
            const option = A.parseOption(line);
            if (option) this.options[option.name] = option;
            const pending = this.pending;
            if (!pending) return;
            if (pending.until === line.trim()) this.settle();
            if (pending.until !== "bestmove") return;
            const info = A.parseInfo(line);
            if (info) {
                if (info.depth != null && info.pv && info.score) {
                    const depth = info.depth;
                    if (!pending.iterations.has(depth)) pending.iterations.set(depth, new Map());
                    pending.iterations.get(depth).set(info.multipv || 1, info);
                }
                if ((info.multipv || 1) === 1 && info.score && info.pv) pending.latest = info;
                pending.onInfo?.(info);
            }
            if (line.startsWith("bestmove ")) {
                const bestmove = line.split(/\s+/)[1];
                const exact = [...pending.iterations]
                    .sort(([a], [b]) => b - a)
                    .map(([, candidates]) => {
                        const rows = [];
                        for (let i = 1; i <= pending.expected; i++) {
                            const candidate = candidates.get(i);
                            if (!candidate || candidate.score.bound !== null) break;
                            rows.push(candidate);
                        }
                        return rows;
                    });
                const rows =
                    exact.find((rows) => rows.length === pending.expected) ||
                    exact.find((rows) => rows.length > 1) ||
                    exact.find((rows) => rows.length) ||
                    [];
                this.settle({ bestmove, rows, info: pending.latest, generation: pending.generation });
            }
        }
        expect(until, timeout, extras = {}) {
            if (!this.worker || this.pending) return Promise.reject(new Error("error.engineBusy"));
            return new Promise((resolve, reject) => {
                const timer = setTimeout(() => this.close("error.engineTimeout"), timeout);
                this.pending = { until, resolve, reject, timer, ...extras };
            });
        }
        settle(value, error) {
            const pending = this.pending;
            this.pending = null;
            if (!pending) return;
            clearTimeout(pending.timer);
            clearTimeout(pending.stopTimer);
            if (error) pending.reject(new Error(error));
            else pending.resolve(value);
        }
        async init(config, threads = 1) {
            await this.open();
            const hello = this.expect("uciok", 20000);
            this.send("uci");
            await hello;
            if (!/Stockfish/i.test(this.name || "")) A.fail("error.engineResponse");
            if (config) await this.configure(config, threads, true);
            else await this.ready();
            return {
                name: this.name.replace(/ Multithreaded$/, ""),
                binaryName: this.name,
                options: this.options,
                threaded: this.threaded,
            };
        }
        ready() {
            const ready = this.expect("readyok", 15000);
            this.send("isready");
            return ready;
        }
        configure(config, threads, reset = false) {
            const changes = engineOptions(config, this.options, threads).filter(
                ([key, value]) => this.applied.get(key) !== value
            );
            if (!reset && !changes.length) return;
            for (const [key, value] of changes) {
                this.send("setoption name " + key + " value " + value);
                this.applied.set(key, value);
            }
            if (reset) this.send("ucinewgame");
            return this.ready();
        }
        analyze({ position, go, expected, generation, onInfo, timeout, softStop }) {
            const result = this.expect("bestmove", timeout, {
                expected,
                generation,
                onInfo,
                iterations: new Map(),
                latest: null,
                stopTimer: null,
            });
            if (softStop && this.pending) this.pending.stopTimer = setTimeout(() => this.stop(), softStop);
            this.send(position);
            this.send(go);
            return result;
        }
        stop() {
            if (this.pending?.until === "bestmove") this.send("stop");
        }
        close(error = "error.engineCancelled") {
            this.closed = true;
            if (this.worker) {
                if (!this.pending) this.send("quit");
                else this.stop();
                this.worker.terminate();
                this.worker = null;
            }
            this.settle(null, error);
        }
    };
    A.engineChanged = A.createSignal();
    A.engineStatus = "loading";
    A.engineInfo = null;
    let probePromise = null;
    async function probe(threaded) {
        const engine = new A.Stockfish(threaded);
        try {
            return await engine.init();
        } finally {
            engine.close();
        }
    }
    A.probeEngine = () => {
        if (probePromise) return probePromise;
        A.engineStatus = "loading";
        A.engineChanged.emit();
        probePromise = (async () => {
            try {
                A.engineInfo = await probe(false);
                A.engineInfo.fallback = false;
                A.engineInfo.cores = navigator.hardwareConcurrency || null;
                A.engineInfo.hashCap = navigator.deviceMemory && navigator.deviceMemory <= 2 ? 32 : 128;
                A.engineStatus = "ready";
            } catch (error) {
                A.engineInfo = null;
                A.engineStatus = "error";
                A.engineError = error.message;
            } finally {
                A.engineChanged.emit();
            }
            return A.engineInfo;
        })().finally(() => {
            probePromise = null;
        });
        return probePromise;
    };
    A.engineRange = (name, fallback = [0, 0]) => {
        const option = A.engineInfo?.options[name];
        if (!option || option.type !== "spin") return fallback;
        const appCaps = {
            Hash: A.engineInfo.hashCap,
            MultiPV: 12,
            Threads: Math.min(A.maxSearchThreads, A.hardware.cpu),
        };
        return [option.min, Math.min(option.max, appCaps[name] ?? option.max)];
    };
    A.searchThreadLimit = () => A.engineRange("Threads", [1, 1])[1];
    A.preferredThreads = (settings) => A.clamp(Number(settings.searchThreads) || 1, 1, A.searchThreadLimit());
})(Arena);
