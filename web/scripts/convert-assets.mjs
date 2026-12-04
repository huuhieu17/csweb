import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePngRgba(width, height, rgba) {
    const stride = width * 4;
    const raw = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y++) {
        const dstRow = y * (stride + 1);
        raw[dstRow] = 0; // filter None
        rgba.copy(raw, dstRow + 1, y * stride, (y + 1) * stride);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    const idat = zlib.deflateSync(raw, { level: 6 });
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', idat),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
}

function decodeTgaToRgba(buf) {
    const idLen = buf[0];
    const cmapType = buf[1];
    const imageType = buf[2];
    const cmapLen = buf.readUInt16LE(5);
    const cmapBpp = buf[7];
    const width = buf.readUInt16LE(12);
    const height = buf.readUInt16LE(14);
    const bpp = buf[16];
    const desc = buf[17];
    const topDown = (desc & 0x20) !== 0;
    const bytesPerPx = bpp >> 3;
    if (!width || !height || (bytesPerPx !== 3 && bytesPerPx !== 4) || (imageType !== 2 && imageType !== 10)) {
        return null;
    }

    let pos = 18 + idLen + (cmapType ? cmapLen * (cmapBpp >> 3) : 0);
    const pxCount = width * height;
    const pixels = Buffer.alloc(pxCount * 4);

    if (imageType === 2) {
        for (let i = 0; i < pxCount; i++) {
            const b = buf[pos++];
            const g = buf[pos++];
            const r = buf[pos++];
            const a = bytesPerPx === 4 ? buf[pos++] : 255;
            const o = i * 4;
            pixels[o] = r;
            pixels[o + 1] = g;
            pixels[o + 2] = b;
            pixels[o + 3] = a;
        }
    } else {
        let i = 0;
        while (i < pxCount && pos < buf.length) {
            const hdr = buf[pos++];
            const count = (hdr & 0x7f) + 1;
            if (hdr & 0x80) {
                const b = buf[pos++];
                const g = buf[pos++];
                const r = buf[pos++];
                const a = bytesPerPx === 4 ? buf[pos++] : 255;
                for (let k = 0; k < count && i < pxCount; k++, i++) {
                    const o = i * 4;
                    pixels[o] = r;
                    pixels[o + 1] = g;
                    pixels[o + 2] = b;
                    pixels[o + 3] = a;
                }
            } else {
                for (let k = 0; k < count && i < pxCount; k++, i++) {
                    const b = buf[pos++];
                    const g = buf[pos++];
                    const r = buf[pos++];
                    const a = bytesPerPx === 4 ? buf[pos++] : 255;
                    const o = i * 4;
                    pixels[o] = r;
                    pixels[o + 1] = g;
                    pixels[o + 2] = b;
                    pixels[o + 3] = a;
                }
            }
        }
    }

    if (topDown) return { width, height, rgba: pixels };
    const flipped = Buffer.alloc(pixels.length);
    const stride = width * 4;
    for (let y = 0; y < height; y++) {
        pixels.copy(flipped, y * stride, (height - 1 - y) * stride, (height - y) * stride);
    }
    return { width, height, rgba: flipped };
}

function decodeBmpToRgba(buf, keyPureGreen = true) {
    if (buf[0] !== 0x42 || buf[1] !== 0x4d) return null;
    const dataOffset = buf.readUInt32LE(10);
    const dibSize = buf.readUInt32LE(14);
    const width = buf.readInt32LE(18);
    const rawHeight = buf.readInt32LE(22);
    const height = Math.abs(rawHeight);
    const topDown = rawHeight < 0;
    const bpp = buf.readUInt16LE(28);
    const comp = buf.readUInt32LE(30);
    if (!width || !height || comp !== 0 || (bpp !== 8 && bpp !== 24 && bpp !== 32)) return null;

    const paletteOffset = 14 + dibSize;
    const colorsUsed = buf.readUInt32LE(46) || (bpp === 8 ? 256 : 0);
    const palette = bpp === 8 ? buf.subarray(paletteOffset, paletteOffset + colorsUsed * 4) : null;
    const rowBytes = bpp === 8 ? ((width + 3) & ~3) : (bpp === 24 ? (((width * 3) + 3) & ~3) : width * 4);
    const rgba = Buffer.alloc(width * height * 4);

    for (let y = 0; y < height; y++) {
        const srcY = topDown ? y : (height - 1 - y);
        const srcRow = dataOffset + srcY * rowBytes;
        const dstRow = y * width * 4;
        for (let x = 0; x < width; x++) {
            let r = 0, g = 0, b = 0, a = 255;
            if (bpp === 8) {
                const idx = buf[srcRow + x] * 4;
                b = palette[idx];
                g = palette[idx + 1];
                r = palette[idx + 2];
            } else if (bpp === 24) {
                const p = srcRow + x * 3;
                b = buf[p]; g = buf[p + 1]; r = buf[p + 2];
            } else {
                const p = srcRow + x * 4;
                b = buf[p]; g = buf[p + 1]; r = buf[p + 2]; a = buf[p + 3] || 255;
            }
            if (keyPureGreen && r <= 20 && g >= 235 && b <= 20) {
                a = 0;
            }
            const o = dstRow + x * 4;
            rgba[o] = r;
            rgba[o + 1] = g;
            rgba[o + 2] = b;
            rgba[o + 3] = a;
        }
    }
    return { width, height, rgba };
}

function convertDirFiles(srcDir, dstDir, exts, force = false) {
    if (!fs.existsSync(srcDir)) return { converted: 0, skipped: 0 };
    fs.mkdirSync(dstDir, { recursive: true });
    let converted = 0, skipped = 0;
    const files = fs.readdirSync(srcDir).filter(f => exts.some(ext => f.toLowerCase().endsWith(ext)));
    // Prefer .tga over .bmp when both share the same stem
    files.sort((a, b) => {
        const aTga = a.toLowerCase().endsWith('.tga') ? 1 : 0;
        const bTga = b.toLowerCase().endsWith('.tga') ? 1 : 0;
        return aTga - bTga;
    });
    for (const file of files) {
        const srcPath = path.join(srcDir, file);
        const base = file.replace(/\.[^.]+$/, '');
        const dstPath = path.join(dstDir, `${base}.png`);
        if (!force && fs.existsSync(dstPath) && !file.toLowerCase().endsWith('.tga')) {
            if (fs.statSync(dstPath).mtimeMs >= fs.statSync(srcPath).mtimeMs) {
                skipped++;
                continue;
            }
        }
        try {
            const buf = fs.readFileSync(srcPath);
            const decoded = file.toLowerCase().endsWith('.tga') ? decodeTgaToRgba(buf) : decodeBmpToRgba(buf, true);
            if (!decoded) continue;
            fs.writeFileSync(dstPath, encodePngRgba(decoded.width, decoded.height, decoded.rgba));
            converted++;
        } catch {
            // Skip invalid/corrupt files
        }
    }
    return { converted, skipped };
}

export function ensureExtraUiAssets(gamePathAbs, uiCacheDir, force = false) {
    if (!gamePathAbs || !uiCacheDir) return { mark: 0, overviews: 0 };
    const markRes = convertDirFiles(
        path.join(gamePathAbs, 'cstrike', 'Mark'),
        path.join(uiCacheDir, 'MARK'),
        ['.tga', '.png'],
        force,
    );
    const mapDst = path.join(uiCacheDir, 'OVERVIEW', 'MAP');
    const ov1 = convertDirFiles(
        path.join(gamePathAbs, 'cstrike', 'SUIC_UI', 'OVERVIEW', 'MAP'),
        mapDst,
        ['.bmp', '.tga', '.png'],
        force,
    );
    const ov2 = convertDirFiles(
        path.join(gamePathAbs, 'cstrike', 'overviews'),
        mapDst,
        ['.bmp', '.tga', '.png'],
        force,
    );
    return {
        mark: markRes.converted,
        overviews: ov1.converted + ov2.converted,
    };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('convert-assets.mjs')) {
    const { loadConfig, UI_CACHE_DIR } = await import('./lib/config.mjs');
    const cfg = loadConfig();
    const res = ensureExtraUiAssets(cfg.gamePathAbs, UI_CACHE_DIR, process.argv.includes('--force'));
    console.log(`[convert-assets] MARK converted: ${res.mark}, OVERVIEW/MAP converted: ${res.overviews}`);
}
