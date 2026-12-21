(function (A) {
    "use strict";
    const magic = "SZA15\n";
    // Independently compressed frames keep the JSON parser away from multi-million-move strings.
    const maxFrame = 32 * 1024 * 1024;
    const maxExpanded = 256 * 1024 * 1024;
    A.compressBackup = async (backup, progress = () => {}) => {
        const { matches, ...header } = backup;
        if (matches.length > 50000) A.fail("error.fileLarge");
        const parts = [magic];
        let total = 0,
            plies = 0;
        async function append(data) {
            const blob = new Blob([JSON.stringify(data)]);
            if (blob.size > maxFrame || (total += blob.size) > maxExpanded) A.fail("error.fileLarge");
            const bytes = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
            const length = new DataView(new ArrayBuffer(4));
            length.setUint32(0, bytes.size);
            parts.push(length.buffer, bytes);
        }
        await append({ ...header, count: matches.length });
        for (let i = 0; i < matches.length; i += 256) {
            const rows = matches.slice(i, i + 256).map((m) => {
                plies += m.moves.length;
                if (plies > 8000000) A.fail("error.fileLarge");
                if (!m.compact || m.sample != null) return m;
                const { moves, ...head } = m;
                return { ...head, binary: A.moveBlock(m), length: moves.length };
            });
            await append(A.shareProfiles(rows));
            progress(Math.min(i + 256, matches.length), matches.length);
        }
        const file = new Blob(parts, { type: "application/octet-stream" });
        if (file.size > A.maxImportBytes) A.fail("error.fileLarge");
        return file;
    };
    A.readCompressed = async (file, progress = () => {}) => {
        let cursor = magic.length,
            total = 0;
        if ((await file.slice(0, cursor).text()) !== magic) A.fail("error.json");
        async function frame() {
            if (cursor + 4 > file.size) A.fail("error.data");
            const size = new DataView(await file.slice(cursor, cursor + 4).arrayBuffer()).getUint32(0);
            cursor += 4;
            if (!size || cursor + size > file.size) A.fail("error.data");
            const reader = file
                .slice(cursor, cursor + size)
                .stream()
                .pipeThrough(new DecompressionStream("gzip"))
                .getReader();
            cursor += size;
            const chunks = [];
            let length = 0;
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                length += value.byteLength;
                total += value.byteLength;
                if (length > maxFrame || total > maxExpanded) {
                    await reader.cancel();
                    A.fail("error.fileLarge");
                }
                chunks.push(value);
            }
            return JSON.parse(await new Blob(chunks).text());
        }
        const data = await frame();
        if (data.kind !== "szacharena-backup" || !A.integer(data.count, 0, 50000)) A.fail("error.data");
        data.matches = [];
        let plies = 0;
        const pool = new Map();
        while (cursor < file.size) {
            const group = await frame();
            if (!Array.isArray(group?.rows) || !A.integer(group.rows.length, 1, 256) || group.profiles?.length > 512)
                A.fail("error.data");
            for (let m of A.expandProfiles(group, pool)) {
                if (m.binary) {
                    const { binary, length, ...head } = m;
                    if (!A.integer(length, 0, A.maxPlies) || binary.white || typeof binary.line !== "string")
                        A.fail("error.data");
                    m = A.unpackBlock({ ...head, moves: { length } }, binary);
                }
                if (!Array.isArray(m.moves) || (plies += m.moves.length) > 8000000 || data.matches.length >= data.count)
                    A.fail("error.fileLarge");
                data.matches.push(m);
            }
            progress(data.matches.length, data.count);
        }
        if (data.matches.length !== data.count) A.fail("error.data");
        return data;
    };
})(Arena);
