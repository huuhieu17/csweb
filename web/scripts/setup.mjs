import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ZipWriter } from './lib/zip.mjs';
import { loadConfig, ROOT, RUNTIME, SERVER_DIR, WEB_DIR, UI_CACHE_DIR, VENDOR } from './lib/config.mjs';
import { stitchLoadingScreens } from './stitch-loading.mjs';

const args = new Set(process.argv.slice(2));
const FORCE = args.has('--force');
const NO_BUILD = args.has('--no-build');
const SKIP_UI = args.has('--skip-ui');

const PACK_FORMAT = 2;

const DOWNLOADS = {
    engine: {
        file: 'xash3d-fwgs-win32-i386.7z',
        url: 'https://github.com/FWGS/xash3d-fwgs/releases/download/continuous/xash3d-fwgs-win32-i386.7z',
    },
    cs: {
        file: 'CS16Client-Windows-X86.zip',
        url: 'https://github.com/Velaron/cs16-client/releases/download/continuous/CS16Client-Windows-X86.zip',
    },
    metamod: {
        file: 'metamod-p-windows.zip',
        url: 'https://github.com/ludufre/metamod-p/releases/download/v1.21p37-xash3d-git2/metamod-1.21p37-xash3d-git2-windows.zip',
    },
    amxxBase: {
        file: 'amxmodx-base-windows.zip',
        url: 'https://github.com/ludufre/amxmodx/releases/download/v1.9.0-git5302-xash-git2/amxmodx-1.9.0-git5302-xash-git2-base-windows.zip',
    },
    amxxCs: {
        file: 'amxmodx-cstrike-windows.zip',
        url: 'https://github.com/ludufre/amxmodx/releases/download/v1.9.0-git5302-xash-git2/amxmodx-1.9.0-git5302-xash-git2-cstrike-windows.zip',
    },
};

// Excluded from WASM MEMFS zip: native binaries, MetaHook TIF UI (300MB, served as PNG over HTTP),
// maps (213MB, fetched on-demand via /api/map/:name.bsp).
const EXCLUDED_DIRS = {
    valve: ['maps', 'media', 'overviews', 'cl_dlls', 'dlls', 'save', 'logs', 'controller_configs', 'downloads'],
    cstrike: ['addons', 'metahook', 'suic_ui', 'maps', 'overviews', 'manual', 'save', 'logs', 'downloads', 'cl_dlls', 'dlls', 'dlls_net', 'media'],
};
const EXCLUDED_EXT = new Set(['.dll', '.so', '.dylib', '.exe', '.icns', '.ico', '.dem', '.pdb', '.lib', '.vdf', '.fgd', '.tif', '.tiff', '.sfk', '.bak', '.lnk']);

const log = (...m) => console.log('[setup]', ...m);
const fail = (msg) => { console.error(`\n[setup] ERROR: ${msg}\n`); process.exit(1); };
const fmtMB = (b) => `${(b / 1048576).toFixed(1)} MB`;

const TAR = process.platform === 'win32'
    ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'bsdtar';

function tar(argv, cwd) {
    const r = spawnSync(TAR, argv, { cwd, stdio: 'inherit' });
    if (r.error) fail(`Cannot run ${TAR}: ${r.error.message}`);
    if (r.status !== 0) fail(`Extraction failed (${TAR} ${argv.join(' ')})`);
}

async function ensureDownload({ file, url }) {
    const dest = path.join(VENDOR, 'downloads', file);
    if (fs.existsSync(dest)) return dest;
    log(`Downloading ${url}`);
    const res = await fetch(url);
    if (!res.ok) fail(`Download failed (${res.status}): ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    log(`  Saved ${fmtMB(buf.length)} -> ${path.relative(ROOT, dest)}`);
    return dest;
}

async function setupServer(cfg) {
    if (process.platform !== 'win32') fail('Windows dedicated server setup requires win32.');
    const engineArc = await ensureDownload(DOWNLOADS.engine);
    const csArc = await ensureDownload(DOWNLOADS.cs);
    const mmArc = await ensureDownload(DOWNLOADS.metamod);
    const amxBaseArc = await ensureDownload(DOWNLOADS.amxxBase);
    const amxCsArc = await ensureDownload(DOWNLOADS.amxxCs);

    const exe = path.join(SERVER_DIR, 'xash3d.exe');
    if (fs.existsSync(exe)) {
        try { fs.closeSync(fs.openSync(exe, 'r+')); }
        catch { fail('Dedicated server is running. Stop it before running setup.'); }
    }

    const marker = path.join(SERVER_DIR, '.setup.json');
    const stamp = JSON.stringify({
        v: 2,
        engine: fs.statSync(engineArc).size,
        cs: fs.statSync(csArc).size,
        mm: fs.statSync(mmArc).size,
    });

    if (FORCE || !fs.existsSync(marker) || fs.readFileSync(marker, 'utf8') !== stamp || !fs.existsSync(exe)) {
        log('Extracting Xash3D-FWGS dedicated server + YaPB + Metamod-P + AMXModX...');
        fs.mkdirSync(SERVER_DIR, { recursive: true });
        tar(['-xf', engineArc, '--exclude', '*.pdb', '-C', SERVER_DIR]);
        tar(['-xf', csArc, '-C', SERVER_DIR, 'cstrike/dlls/mp.dll', 'cstrike/dlls/yapb.dll', 'cstrike/extras.pk3']);

        const yapbCfg = spawnSync(TAR, ['-xOf', path.join(SERVER_DIR, 'cstrike', 'extras.pk3'), 'addons/yapb/conf/yapb.cfg'], { maxBuffer: 16 << 20 });
        if (yapbCfg.status === 0) {
            fs.writeFileSync(path.join(SERVER_DIR, 'yapb.default.cfg'), yapbCfg.stdout);
        }

        const srvCs = path.join(SERVER_DIR, 'cstrike');
        fs.cpSync(path.join(cfg.gamePathAbs, 'cstrike', 'addons'), path.join(srvCs, 'addons'), { recursive: true, force: true });
        tar(['-xf', mmArc, '-C', srvCs]);
        tar(['-xf', amxBaseArc, '-C', srvCs]);
        tar(['-xf', amxCsArc, '-C', srvCs]);

        // Keep CF Steve AMXX configs & SUIC_CONFIG while using ReGameDLL mp.dll for Xash3D WASM protocol compatibility
        fs.cpSync(path.join(cfg.gamePathAbs, 'cstrike', 'addons', 'amxmodx', 'configs'), path.join(srvCs, 'addons', 'amxmodx', 'configs'), { recursive: true, force: true });
        fs.cpSync(path.join(cfg.gamePathAbs, 'cstrike', 'SUIC_CONFIG'), path.join(srvCs, 'SUIC_CONFIG'), { recursive: true, force: true });
        const naiZi = path.join(cfg.gamePathAbs, 'NaiZi');
        if (fs.existsSync(naiZi)) fs.cpSync(naiZi, path.join(SERVER_DIR, 'NaiZi'), { recursive: true, force: true });

        fs.writeFileSync(path.join(srvCs, 'addons', 'metamod', 'plugins.ini'),
            'win32 addons/amxmodx/dlls/amxmodx_mm.dll\nwin32 dlls/yapb.dll\n');

        for (const f of ['listip.cfg', 'banned.cfg']) {
            const p = path.join(srvCs, f);
            if (!fs.existsSync(p)) fs.writeFileSync(p, '');
        }
        fs.writeFileSync(marker, stamp);
        log('Dedicated server binaries ready.');
    } else {
        log('Dedicated server binaries already up to date.');
    }

    // Compile and install AMXX plugins (web_hud_bridge & ckoggy_weapons)
    const scriptingDir = path.join(ROOT, 'tools', 'amxxpc', 'addons', 'amxmodx', 'scripting');
    const amxxpc = path.join(scriptingDir, 'amxxpc.exe');
    for (const smaName of ['web_hud_bridge.sma', 'ckoggy_weapons.sma']) {
        const smaSrc = path.join(ROOT, 'tools', 'amxxpc', smaName);
        if (!fs.existsSync(smaSrc) || !fs.existsSync(amxxpc)) continue;
        fs.copyFileSync(smaSrc, path.join(scriptingDir, smaName));
        const r = spawnSync(amxxpc, [smaName], { cwd: scriptingDir, encoding: 'utf8' });
        const compiledName = smaName.replace(/\.sma$/, '.amxx');
        const compiled = path.join(scriptingDir, compiledName);
        if (r.status === 0 && fs.existsSync(compiled)) {
            fs.copyFileSync(compiled, path.join(SERVER_DIR, 'cstrike', 'addons', 'amxmodx', 'plugins', compiledName));
            log(`Compiled and installed ${compiledName}.`);
        } else {
            log(`WARN: ${smaName} compile failed:`, r.stdout, r.stderr);
        }
    }
}

function walk(dir, rel, out, seen = new Set()) {
    let real;
    try { real = fs.realpathSync(dir); } catch { return; }
    if (seen.has(real)) return;
    seen.add(real);
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, ent.name);
        const r = rel ? `${rel}/${ent.name}` : ent.name;
        let st;
        try { st = ent.isSymbolicLink() ? fs.statSync(abs) : null; } catch { continue; }
        if (ent.isDirectory() || st?.isDirectory()) walk(abs, r, out, seen);
        else if (ent.isFile() || st?.isFile()) out.push({ abs, rel: r });
    }
}

function collectAssets(cfg) {
    const files = [];
    for (const game of ['valve', 'cstrike']) {
        const base = path.join(cfg.gamePathAbs, game);
        for (const ent of fs.readdirSync(base, { withFileTypes: true })) {
            if (ent.isDirectory() && EXCLUDED_DIRS[game].includes(ent.name.toLowerCase())) continue;
            const abs = path.join(base, ent.name);
            if (ent.isDirectory()) walk(abs, `${game}/${ent.name}`, files);
            else if (ent.isFile()) files.push({ abs, rel: `${game}/${ent.name}` });
        }
    }
    return files
        .filter(f => !EXCLUDED_EXT.has(path.extname(f.rel).toLowerCase()))
        .map(f => ({ ...f, stat: fs.statSync(f.abs) }))
        .sort((a, b) => a.rel.localeCompare(b.rel));
}

function buildAssetPack(cfg) {
    const files = collectAssets(cfg);
    const hash = crypto.createHash('sha1');
    hash.update(`format:${PACK_FORMAT}\n`);
    for (const f of files) hash.update(`${f.rel}|${f.stat.size}|${Math.floor(f.stat.mtimeMs)}\n`);
    const version = hash.digest('hex').slice(0, 16);

    fs.mkdirSync(WEB_DIR, { recursive: true });
    const zipPath = path.join(WEB_DIR, 'valve.zip');
    const metaPath = path.join(WEB_DIR, 'assets.json');
    if (!FORCE && fs.existsSync(zipPath) && fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta.version === version) {
            log(`Core asset pack up to date (${meta.files} files, ${fmtMB(meta.size)} zipped)`);
            return;
        }
    }

    const total = files.reduce((s, f) => s + f.stat.size, 0);
    log(`Packing ${files.length} files (${fmtMB(total)} unpacked) into runtime/web/valve.zip...`);
    const tmp = `${zipPath}.tmp`;
    const zip = new ZipWriter(tmp);
    let done = 0;
    for (let i = 0; i < files.length; i++) {
        const f = files[i];
        zip.addFile(f.rel, fs.readFileSync(f.abs), f.stat.mtime);
        done += f.stat.size;
        if ((i + 1) % 800 === 0 || i + 1 === files.length) {
            process.stdout.write(`\r[setup]   ${i + 1}/${files.length} (${Math.round((done / total) * 100)}%)`);
        }
    }
    zip.close();
    process.stdout.write('\n');
    fs.renameSync(tmp, zipPath);
    const size = fs.statSync(zipPath).size;
    fs.writeFileSync(metaPath, JSON.stringify({ version, size, files: files.length, unpacked: total }, null, 2));
    log(`Built valve.zip: ${fmtMB(size)} (from ${fmtMB(total)} unpacked)`);
}

function convertHudImages(cfg) {
    if (SKIP_UI) return;
    const src = path.join(cfg.gamePathAbs, 'cstrike', 'SUIC_UI');
    if (!fs.existsSync(src)) return;
    log('Converting CrossFire SUIC_UI .tif sprites to .png (cached)...');
    const ps = path.join(ROOT, 'scripts', 'convert-ui.ps1');
    const r = spawnSync('powershell.exe', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps,
        '-SourceDir', src, '-DestDir', UI_CACHE_DIR,
    ], { encoding: 'utf8' });
    if (r.stdout) log(' ', r.stdout.trim());
    if (r.status !== 0 && r.stderr) log('  WARN:', r.stderr.trim());
    const stitched = stitchLoadingScreens(cfg.gamePathAbs, UI_CACHE_DIR);
    if (stitched > 0) log(`  Stitched ${stitched} map loading screens.`);
}

const cfg = loadConfig();
if (!cfg.gamePathAbs) fail('Could not locate valve/ and cstrike/ folders.');
log(`Game source: ${cfg.gamePathAbs}`);

if (args.has('--pack-only')) {
    buildAssetPack(cfg);
    process.exit(0);
}

spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'patch-menu-wasm.mjs')], { stdio: 'inherit' });
await setupServer(cfg);
buildAssetPack(cfg);
convertHudImages(cfg);

if (!NO_BUILD) {
    log('Building Vite client bundle...');
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const r = spawnSync(npm, ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) fail('Vite build failed.');
}

log('Setup complete! Run: npm start');
