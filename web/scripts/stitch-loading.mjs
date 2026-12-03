import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function decodeTga(buf) {
    const idLen = buf[0];
    const colorMapType = buf[1];
    const imgType = buf[2];
    const cmLen = buf.readUInt16LE(5);
    const cmBpp = buf[7];
    const w = buf.readUInt16LE(12);
    const h = buf.readUInt16LE(14);
    const bpp = buf[16];
    const desc = buf[17];
    const topDown = (desc & 0x20) !== 0;

    let off = 18 + idLen + (colorMapType ? cmLen * Math.ceil(cmBpp / 8) : 0);
    const bytesPerPx = bpp >> 3;
    const raw = Buffer.alloc(w * h * bytesPerPx);

    if (imgType === 2 || imgType === 3) {
        buf.copy(raw, 0, off, off + raw.length);
    } else if (imgType === 10 || imgType === 11) {
        let out = 0;
        while (out < raw.length && off < buf.length) {
            const hdr = buf[off++];
            const cnt = (hdr & 0x7f) + 1;
            if (hdr & 0x80) {
                for (let i = 0; i < cnt && out < raw.length; i++) {
                    buf.copy(raw, out, off, off + bytesPerPx);
                    out += bytesPerPx;
                }
                off += bytesPerPx;
            } else {
                const len = cnt * bytesPerPx;
                buf.copy(raw, out, off, off + len);
                out += len;
                off += len;
            }
        }
    } else {
        throw new Error(`Unsupported TGA type ${imgType}`);
    }

    const rgba = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
        const srcY = topDown ? y : (h - 1 - y);
        for (let x = 0; x < w; x++) {
            const s = (srcY * w + x) * bytesPerPx;
            const d = (y * w + x) * 4;
            if (bytesPerPx === 3) {
                rgba[d] = raw[s + 2];
                rgba[d + 1] = raw[s + 1];
                rgba[d + 2] = raw[s];
                rgba[d + 3] = 255;
            } else if (bytesPerPx === 4) {
                rgba[d] = raw[s + 2];
                rgba[d + 1] = raw[s + 1];
                rgba[d + 2] = raw[s];
                rgba[d + 3] = raw[s + 3];
            } else {
                rgba[d] = rgba[d + 1] = rgba[d + 2] = raw[s];
                rgba[d + 3] = 255;
            }
        }
    }
    return { w, h, rgba };
}

const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
}

function encodePng(w, h, rgba) {
    const stride = w * 4 + 1;
    const raw = Buffer.alloc(stride * h);
    for (let y = 0; y < h; y++) {
        raw[y * stride] = 0;
        rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const idat = zlib.deflateSync(raw, { level: 6 });
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', idat),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
}

export function stitchLoadingScreens(gamePathAbs, uiCacheDir) {
    const loadingSrc = path.join(gamePathAbs, 'cstrike', 'SUIC_UI', 'LOADING');
    const loadingDest = path.join(uiCacheDir, 'LOADING');
    if (!fs.existsSync(loadingSrc)) return 0;
    fs.mkdirSync(loadingDest, { recursive: true });
    let count = 0;

    for (const ent of fs.readdirSync(loadingSrc, { withFileTypes: true })) {
        if (!ent.isDirectory()) continue;
        const folder = ent.name;
        const outPng = path.join(loadingDest, `${folder}.png`);
        if (fs.existsSync(outPng)) { count++; continue; }

        const sub = path.join(loadingSrc, folder);
        try {
            const files = fs.readdirSync(sub);
            const grid = [];
            let maxRow = 0, maxCol = 0;
            for (const f of files) {
                const m = f.match(/^(\d+)_(\d+)\.tga$/i);
                if (!m) continue;
                const r = Number(m[1]), c = Number(m[2]);
                if (r < 1 || r > 6 || c < 1 || c > 6) continue;
                const img = decodeTga(fs.readFileSync(path.join(sub, f)));
                grid.push({ r, c, img });
                if (r > maxRow) maxRow = r;
                if (c > maxCol) maxCol = c;
            }
            if (!grid.length || !maxRow || !maxCol) continue;

            const colWidths = Array(maxCol + 1).fill(0);
            const rowHeights = Array(maxRow + 1).fill(0);
            for (const cell of grid) {
                if (cell.img.w > colWidths[cell.c]) colWidths[cell.c] = cell.img.w;
                if (cell.img.h > rowHeights[cell.r]) rowHeights[cell.r] = cell.img.h;
            }
            const colX = Array(maxCol + 1).fill(0);
            const rowY = Array(maxRow + 1).fill(0);
            let totalW = 0, totalH = 0;
            for (let c = 1; c <= maxCol; c++) { colX[c] = totalW; totalW += colWidths[c]; }
            for (let r = 1; r <= maxRow; r++) { rowY[r] = totalH; totalH += rowHeights[r]; }
            if (totalW <= 0 || totalH <= 0) continue;

            const canvas = Buffer.alloc(totalW * totalH * 4);
            for (const cell of grid) {
                const ox = colX[cell.c], oy = rowY[cell.r];
                for (let y = 0; y < cell.img.h; y++) {
                    const dstOff = ((oy + y) * totalW + ox) * 4;
                    cell.img.rgba.copy(canvas, dstOff, y * cell.img.w * 4, (y + 1) * cell.img.w * 4);
                }
            }
            fs.writeFileSync(outPng, encodePng(totalW, totalH, canvas));
            count++;
        } catch { /* ignore */ }
    }
    return count;
}

if (process.argv[1] && process.argv[1].endsWith('stitch-loading.mjs')) {
    const gameAbs = path.resolve(process.cwd(), '..');
    const dest = path.resolve(process.cwd(), 'runtime', 'suic-ui');
    const n = stitchLoadingScreens(gameAbs, dest);
    console.log(`[stitch-loading] Ready: ${n} map loading screens in ${dest}/LOADING`);
}
