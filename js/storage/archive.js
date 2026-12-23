(function (A) {
    "use strict";
    const blockSize = 64;
    const bytes = (value) => new Blob([JSON.stringify(value)]).size;
    const encode = async (text) => {
        const blob = new Blob([text]);
        if (blob.size < 4096 || !window.CompressionStream || !window.DecompressionStream) return blob;
        return new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
    };
    async function read(dir, name) {
        const file = await (await dir.getFileHandle(name)).getFile();
        const gzip = new Uint8Array(await file.slice(0, 1).arrayBuffer())[0] === 31;
        return gzip ? new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text() : file.text();
    }
    async function write(dir, name, text, verify) {
        const blob = await encode(text);
        const handle = await dir.getFileHandle(name, { create: true });
        const stream = await handle.createWritable();
        await stream.write(blob);
        await stream.close();
        if (verify && (await read(dir, name)) !== text) throw Error("archive verification");
        return blob.size;
    }
    A.packGame = ({ pgn, ratingChanges, moves, ...match }) => ({
        ...match,
        moves:
            match.sample != null
                ? []
                : moves.map(({ uci, san, analysisMs, clocks, info, why, variations }) => ({
                      uci,
                      san,
                      analysisMs,
                      clocks,
                      ...(info && { info }),
                      ...(why && { why }),
                      ...(variations?.length && { variations }),
                  })),
    });
    function summary(match, block, offset) {
        const { moves, review, pgn, ratingChanges, ...head } = match;
        const grades = { w: [], b: [] };
        review?.rows.forEach((row, i) => {
            if (row?.grade) grades[moves[i].color].push(row.grade);
        });
        return {
            ...head,
            archive: {
                block,
                offset,
                grades,
                totals: match.sample == null ? A.moveTotals(match) : undefined,
                reviewBytes: review ? bytes(review) : 0,
            },
            opening: head.sample != null ? A.lines[head.sample].opening : moves.slice(0, 5).map((m) => m.san),
            moves: { length: moves.length },
        };
    }
    // A single atomic localStorage pointer publishes immutable files only after all writes succeed.
    A.Archive = class {
        constructor(key) {
            this.key = key;
            this.blocks = [];
        }
        async open(pointer) {
            const root = await navigator.storage.getDirectory();
            this.dir = await root.getDirectoryHandle(this.key, { create: !pointer });
            if (!pointer) {
                const probe = A.id();
                await write(this.dir, probe, "ok", true);
                await this.dir.removeEntry(probe);
            }
        }
        async readManifest(pointer) {
            return JSON.parse(await read(this.dir, pointer.slice(5)));
        }
        async load(pointer) {
            this.manifestSize = (await (await this.dir.getFileHandle(pointer.slice(5))).getFile()).size;
            const { blocks, ...state } = await this.readManifest(pointer);
            const matches = [],
                profiles = new Map();
            for (const { id, count } of blocks) {
                const rows = A.expandProfiles(JSON.parse(await read(this.dir, id + ".idx")), profiles);
                if (rows.length !== count || rows.some((r, i) => r.archive.block !== id || r.archive.offset !== i))
                    throw Error("archive index");
                matches.push(...rows);
            }
            this.blocks = blocks;
            return { ...state, matches };
        }
        async packed(match) {
            if (!match.archive) return A.packGame(match);
            const { block, offset } = match.archive;
            if (this.cache?.id !== block) this.cache = { id: block, rows: JSON.parse(await read(this.dir, block)) };
            return A.unpackBlock(match, this.cache.rows[offset]);
        }
        async commit(data, previous, unchanged, append = false) {
            const { matches, ...state } = data;
            const prefix = append && previous?.startsWith("opfs:") ? Math.floor((matches.length - 1) / blockSize) : 0;
            const old = new Map(unchanged ? [] : this.blocks.slice(prefix).map((b) => [b.id, b]));
            const verify = !previous?.startsWith("opfs:");
            const blocks = unchanged ? this.blocks : this.blocks.slice(0, prefix),
                rows = unchanged ? matches : matches.slice(0, prefix * blockSize),
                created = [];
            const put = (name, text) => {
                created.push(name);
                return write(this.dir, name, text, verify);
            };
            try {
                for (let i = prefix * blockSize; !unchanged && i < matches.length; i += blockSize) {
                    const group = matches.slice(i, i + blockSize);
                    const prior = old.get(group[0].archive?.block);
                    if (
                        prior &&
                        prior.count === group.length &&
                        group.every((m, j) => m.archive?.block === prior.id && m.archive.offset === j)
                    ) {
                        blocks.push(prior);
                        rows.push(...group);
                        old.delete(prior.id);
                        continue;
                    }
                    const id = A.id(),
                        games = [],
                        index = [];
                    for (const [j, m] of group.entries()) {
                        games.push(A.moveBlock(await this.packed(m)));
                        index.push(
                            m.archive ? { ...m, archive: { ...m.archive, block: id, offset: j } } : summary(m, id, j)
                        );
                    }
                    const text = JSON.stringify(games);
                    const size =
                        (await put(id, text)) + (await put(id + ".idx", JSON.stringify(A.shareProfiles(index))));
                    blocks.push({ id, count: group.length, size, raw: new Blob([text, JSON.stringify(index)]).size });
                    rows.push(...index);
                }
                const name = A.id() + ".json";
                const manifestSize = await put(name, JSON.stringify({ ...state, blocks }));
                if (localStorage.getItem(this.key) !== previous) A.fail("error.conflict");
                localStorage.setItem(this.key, "opfs:" + name);
                data.matches = rows;
                this.blocks = blocks;
                this.manifestSize = manifestSize;
                this.cache = null;
                const obsolete = [...old.keys()].flatMap((id) => [id, id + ".idx"]);
                if (!verify) obsolete.push(previous.slice(5));
                await Promise.allSettled(obsolete.map((file) => this.dir.removeEntry(file)));
                return "opfs:" + name;
            } catch (error) {
                await Promise.allSettled(created.map((file) => this.dir.removeEntry(file)));
                throw error;
            }
        }
    };
})(Arena);
