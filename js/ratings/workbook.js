(function installWorkbook(A) {
    "use strict";
    // A small, uncompressed ZIP for the fixed set of workbook parts.
    const encoder = new TextEncoder();
    const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
        for (let bit = 0; bit < 8; bit++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
        return n;
    });
    function zip(files) {
        const parts = [],
            directory = [];
        let offset = 0,
            size = 0;
        function header(...fields) {
            const bytes = new Uint8Array(fields.length * 2);
            const view = new DataView(bytes.buffer);
            fields.forEach((v, i) => view.setUint16(2 * i, v, true));
            return bytes;
        }
        for (const [path, chunks] of files) {
            const name = encoder.encode(path);
            let crc = -1,
                length = 0;
            for (const bytes of chunks) {
                length += bytes.length;
                for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
            }
            crc = ~crc;
            const common = [
                20,
                0,
                0,
                0,
                33,
                crc,
                crc >>> 16,
                length,
                length >>> 16,
                length,
                length >>> 16,
                name.length,
                0,
            ];
            const local = header(0x4b50, 0x0403, ...common);
            const central = header(0x4b50, 0x0201, 20, ...common, 0, 0, 0, 0, 0, offset, offset >>> 16);
            parts.push(local, name, ...chunks);
            directory.push(central, name);
            offset += local.length + name.length + length;
            size += central.length + name.length;
        }
        return new Blob([
            ...parts,
            ...directory,
            header(0x4b50, 0x0605, 0, 0, files.length, files.length, size, size >>> 16, offset, offset >>> 16, 0),
        ]);
    }
    const ns = "http://schemas.openxmlformats.org/";
    const main = ns + "spreadsheetml/2006/main";
    const rel = ns + "officeDocument/2006/relationships";
    const xml = (text) =>
        String(text)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
            .replace(/_x[\da-f]{4}_/gi, (token) => "_x005F" + token.slice(1));
    function worksheet(rows) {
        const columns = rows[0].map((_, i) => (i >= 26 ? "A" : "") + String.fromCharCode(65 + (i % 26)));
        const chunks = [];
        let data =
            `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>` +
            rows[0]
                .map(
                    (label, i) =>
                        `<col min="${i + 1}" max="${i + 1}" width="${Math.max(18, label.length + 5)}" customWidth="1"/>`
                )
                .join("") +
            "</cols><sheetData>";
        rows.forEach((row, i) => {
            data += `<row r="${i + 1}">`;
            row.forEach((value, j) => {
                if (value == null) return;
                const cell = `<c r="${columns[j]}${i + 1}"`;
                data +=
                    typeof value === "number"
                        ? cell + `><v>${value}</v></c>`
                        : cell + ` t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
            });
            data += "</row>";
            if (data.length > 262144) {
                chunks.push(encoder.encode(data));
                data = "";
            }
        });
        chunks.push(
            encoder.encode(data + `</sheetData><autoFilter ref="A1:${columns.at(-1)}${rows.length}"/></worksheet>`)
        );
        return chunks;
    }
    A.workbook = (sheets) => {
        const files = [];
        const add = (name, text) => files.push([name, [encoder.encode(text)]]);
        const links = (items) =>
            `<Relationships xmlns="${ns}package/2006/relationships">` +
            items
                .map(([kind, path], i) => `<Relationship Id="rId${i + 1}" Type="${rel}/${kind}" Target="${path}"/>`)
                .join("") +
            "</Relationships>";
        const types = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
        add(
            "[Content_Types].xml",
            `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}sheet.main+xml"/>` +
                sheets
                    .map(
                        (_, i) =>
                            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${types}worksheet+xml"/>`
                    )
                    .join("") +
                "</Types>"
        );
        add("_rels/.rels", links([["officeDocument", "xl/workbook.xml"]]));
        add(
            "xl/_rels/workbook.xml.rels",
            links(sheets.map((_, i) => ["worksheet", "worksheets/sheet" + (i + 1) + ".xml"]))
        );
        add(
            "xl/workbook.xml",
            `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>` +
                sheets
                    .map(([name], i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
                    .join("") +
                "</sheets></workbook>"
        );
        sheets.forEach(([, rows], i) => files.push(["xl/worksheets/sheet" + (i + 1) + ".xml", worksheet(rows)]));
        return zip(files);
    };
    A.downloadWorkbook = async (name, sheets) => {
        let workbook, worker, url;
        if (sheets.some(([, rows]) => rows.length > 300) && typeof Worker !== "undefined") {
            try {
                const code =
                    "const A={};(" +
                    installWorkbook.toString() +
                    ")(A);self.onmessage=e=>self.postMessage(A.workbook(e.data));";
                url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
                worker = new Worker(url);
                workbook = await new Promise((resolve, reject) => {
                    worker.onmessage = (e) => resolve(e.data);
                    worker.onerror = reject;
                    worker.postMessage(sheets);
                });
            } catch {
                /* Local policy may disallow blob workers. */
            } finally {
                worker?.terminate();
                if (url) URL.revokeObjectURL(url);
            }
        }
        A.download(
            name,
            workbook || A.workbook(sheets),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
    };
})(Arena);
