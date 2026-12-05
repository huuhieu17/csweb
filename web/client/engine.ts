import type { Xash3D, Xash3DOptions } from 'xash3d-fwgs';
import { isMobileDevice, isSafariBrowser } from './ui';
import xashURL from 'xash3d-fwgs/xash.wasm?url';
import webgl2URL from 'xash3d-fwgs/libref_webgl2.wasm?url';
import filesystemURL from 'xash3d-fwgs/filesystem_stdio.wasm?url';
import valveExtrasURL from 'xash3d-fwgs/extras.pk3?url';
import clientURL from '@cs16/cl_dlls/client_emscripten_wasm32.wasm?url';
import menuURL from '@cs16/cl_dlls/menu_emscripten_wasm32.wasm?url';
import serverURL from '@cs16/dlls/cs_emscripten_wasm32.wasm?url';
import csExtrasURL from '@cs16/extras.pk3?url';

export const PRECACHE_ENGINE_URLS = [
    xashURL,
    webgl2URL,
    filesystemURL,
    valveExtrasURL,
    clientURL,
    menuURL,
    serverURL,
    csExtrasURL,
];

export const SERVER_ADDRESS = '127.0.0.1:8080';
export const SERVER_IP: [number, number, number, number] = [127, 0, 0, 1];
export const SERVER_PORT = 8080;

type FS = NonNullable<Xash3D['em']>['FS'];

let engineAlive = false;
export const isEngineAlive = () => engineAlive;

const engineLines: string[] = [];
function logEngine(line: string) {
    engineLines.push(line);
    if (engineLines.length > 80) engineLines.shift();
}
export const engineLogTail = () => engineLines.join('\n');

let abortHandler: ((reason: string) => void) | null = null;
export function onEngineAbort(fn: (reason: string) => void) {
    abortHandler = fn;
}

const QUIT_MARKER = 'ckoggy_web_quit';
let quitHandler: (() => void) | null = null;
export function onEngineQuit(fn: () => void) {
    quitHandler = fn;
}

let mapChangeHandler: ((map: string) => void) | null = null;
export function onEngineMapRequest(fn: (map: string) => void) {
    mapChangeHandler = fn;
}

function watchEngineOutput(line: string) {
    const text = line.replace(/^\[\d\d:\d\d:\d\d\]\s*/, '').trim();
    if (text === QUIT_MARKER) {
        setTimeout(() => quitHandler?.(), 0);
    } else if (line.includes('Issuing host shutdown')) {
        engineDied(line.trim());
    }
    const missingMap = line.match(/maps\/([^\s/]+)\.bsp not found/i);
    if (missingMap) {
        mapChangeHandler?.(missingMap[1]);
    }
}

function engineDied(reason: string) {
    const wasAlive = engineAlive;
    engineAlive = false;
    logEngine(`[web] engine stopped: ${reason}`);
    if (wasAlive) abortHandler?.(reason);
}

const nativeAlert = window.alert.bind(window);
window.alert = (message?: unknown) => {
    const text = String(message ?? '');
    if (/^(Xash|Host) Error/.test(text)) {
        engineDied(text.replace(/\s+/g, ' ').trim());
        return;
    }
    nativeAlert(text);
};

window.addEventListener('error', (e) => {
    if (e.error === Infinity) engineDied('Uncaught engine longjmp');
    else if (e.error instanceof WebAssembly.RuntimeError) engineDied(`WASM error: ${e.error.message}`);
});
window.addEventListener('unhandledrejection', (e) => {
    if (e.reason === Infinity) engineDied('Uncaught engine rejection');
});

export function engineOptions(canvas: HTMLCanvasElement): Xash3DOptions {
    return {
        canvas,
        arguments: ['-windowed', '-game', 'cstrike'],
        libraries: {
            filesystem: filesystemURL,
            xash: xashURL,
            menu: menuURL,
            server: serverURL,
            client: clientURL,
            render: { gl4es: webgl2URL },
        },
        dynamicLibraries: ['dlls/cs_emscripten_wasm32.wasm', '/rodir/filesystem_stdio.wasm'],
        filesMap: {
            'dlls/cs_emscripten_wasm32.wasm': serverURL,
            '/rodir/filesystem_stdio.wasm': filesystemURL,
        },
        module: {
            elementPointerLock: true,
            print: (s: string) => {
                logEngine(s);
                watchEngineOutput(s);
                console.log(s);
            },
            printErr: (s: string) => {
                logEngine(s);
                watchEngineOutput(s);
                console.warn(s);
            },
            onAbort: (what: unknown) => {
                const reason = String(what);
                logEngine(`ABORT: ${reason}`);
                engineDied(reason);
            },
            instantiateWasm: (imports: WebAssembly.Imports, receive: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
                (imports.env as Record<string, unknown>).emscripten_sleep = () => undefined;
                WebAssembly.instantiateStreaming(fetch(xashURL), imports)
                    .catch(() => fetch(xashURL).then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b, imports)))
                    .then(({ instance, module }) => receive(instance, module))
                    .catch((e) => {
                        const msg = `Failed to load WASM engine: ${(e as Error).message}`;
                        logEngine(msg);
                        abortHandler?.(msg);
                    });
                return {};
            },
        } as never,
    };
}

export function fetchExtras(): Promise<[ArrayBuffer, ArrayBuffer]> {
    return Promise.all([
        fetch(valveExtrasURL).then(r => r.arrayBuffer()),
        fetch(csExtrasURL).then(r => r.arrayBuffer()),
    ]);
}

const soundCaseMap = new Map<string, string>();
const suicMdlMemfsPaths: string[] = [];

function registerSoundPathCase(relAfterCstrike: string) {
    const low = relAfterCstrike.toLowerCase();
    if (low.startsWith('suic_sounds/')) {
        soundCaseMap.set(low, relAfterCstrike);
    } else if (low.startsWith('sound/')) {
        const afterSound = relAfterCstrike.slice('sound/'.length);
        soundCaseMap.set(afterSound.toLowerCase(), afterSound);
    }
}

function patchMdlViewOffset(relPath: string, data: Uint8Array) {
    if (!/\.mdl$/i.test(relPath) || data.length < 260) return;
    if (data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x53 || data[3] !== 0x54) return;
    if (/\/PV-[^/]+\.mdl$/i.test(relPath)) {
        const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const numBones = dv.getInt32(140, true);
        const boneIdx = dv.getInt32(144, true);
        if (numBones >= 1 && boneIdx > 0 && boneIdx + 112 <= data.length) {
            const isNear = /\/NEAR\//i.test(relPath);
            const pullX = isNear ? -4.0 : -8.5;
            const dropZ = isNear ? -0.8 : -2.2;
            dv.setFloat32(boneIdx + 64, dv.getFloat32(boneIdx + 64, true) + pullX, true);
            dv.setFloat32(boneIdx + 72, dv.getFloat32(boneIdx + 72, true) + dropZ, true);
        }
    }
}

function patchMdlSoundEvents(data: Uint8Array): boolean {
    const txt = new TextDecoder('latin1').decode(data);
    const re = /(?:(?:\.\.[\\/])+)?(?:SUIC_SOUNDS|suic_sounds|weapons|player|NANO|rez)[\\/][^\0\r\n"']+\.wav/gi;
    let changed = false;
    let m: RegExpExecArray | null;
    while ((m = re.exec(txt)) !== null) {
        const raw = m[0];
        let norm = raw.replace(/\\/g, '/').replace(/^(?:\.\.\/)+/, '');
        if (/^rez\/snd\/weapon\/an94\/an94_select\.wav$/i.test(norm)) {
            norm = 'SUIC_SOUNDS/MAIN/AN94/AN94_SELECT.wav';
        }
        const actual = soundCaseMap.get(norm.toLowerCase()) || norm;
        if (actual.length <= raw.length && actual !== raw) {
            for (let j = 0; j < actual.length; j++) {
                data[m.index + j] = actual.charCodeAt(j);
            }
            for (let j = actual.length; j < raw.length; j++) {
                data[m.index + j] = 0;
            }
            changed = true;
        }
    }
    return changed;
}

export function createFsSink(fs: FS) {
    const dirs = new Set<string>();
    const stats = { files: 0, bytes: 0 };
    suicMdlMemfsPaths.length = 0;
    const sink = (name: string, data: Uint8Array) => {
        const p = `/rodir/${name}`;
        const dir = p.slice(0, p.lastIndexOf('/'));
        if (!dirs.has(dir)) {
            fs.mkdirTree(dir, 0o777);
            dirs.add(dir);
        }
        patchMdlViewOffset(name, data);
        fs.writeFile(p, data, { canOwn: true });
        if (name.toLowerCase().includes('suic_models/') && /\.mdl$/i.test(name)) {
            suicMdlMemfsPaths.push(p);
        }
        registerSoundPathCase(name.replace(/^cstrike\//i, ''));
        stats.files++;
        stats.bytes += data.length;
    };
    return { sink, stats };
}

function ensureSoundAlias(fs: FS, aliasAbs: string, targetRel: string) {
    try {
        if (fs.analyzePath(aliasAbs).exists) return;
        const resolved = soundCaseMap.get(targetRel.toLowerCase());
        const targetAbs = resolved
            ? (resolved.toLowerCase().startsWith('suic_sounds/') ? `/rodir/cstrike/${resolved}` : `/rodir/cstrike/sound/${resolved}`)
            : `/rodir/cstrike/${targetRel}`;
        if (!fs.analyzePath(targetAbs).exists) return;
        const parent = aliasAbs.slice(0, aliasAbs.lastIndexOf('/'));
        fs.mkdirTree(parent, 0o777);
        fs.symlink(targetAbs, aliasAbs);
        registerSoundPathCase(aliasAbs.replace(/^\/rodir\/cstrike\//, ''));
    } catch { /* ignore */ }
}

export function mountExtras(fs: FS, [valveExtras, csExtras]: [ArrayBuffer, ArrayBuffer]) {
    fs.mkdirTree('/rodir/valve', 0o777);
    fs.mkdirTree('/rodir/cstrike', 0o777);
    fs.mkdirTree('/rodir/cstrike/maps', 0o777);
    fs.mkdirTree('/rodir/cstrike/sound', 0o777);
    fs.writeFile('/rodir/valve/extras.pk3', new Uint8Array(valveExtras), { canOwn: true });
    fs.writeFile('/rodir/cstrike/extras.pk3', new Uint8Array(csExtras), { canOwn: true });
    // Ensure WASM client loads cs16-client WASM binaries instead of Windows metamod.dll
    fs.writeFile('/rodir/cstrike/liblist.gam', [
        'game "CF Steve Web"',
        'version "1.0"',
        'type "multiplayer_only"',
        'cldll "1"',
        'mpentity "info_player_start"',
        'gamedll "dlls/cs.dll"',
        'gamedll_linux "dlls/cs.so"',
        '',
    ].join('\n'));
    for (const [upper, lower] of [
        ['SUIC_SOUNDS', 'suic_sounds'],
        ['SUIC_MODELS', 'suic_models'],
        ['SUIC_SPRITES', 'suic_sprites'],
        ['NAI_SPRS', 'nai_sprs'],
    ]) {
        try {
            if (fs.analyzePath(`/rodir/cstrike/${upper}`).exists && !fs.analyzePath(`/rodir/cstrike/${lower}`).exists) {
                fs.symlink(`/rodir/cstrike/${upper}`, `/rodir/cstrike/${lower}`);
            }
        } catch { /* ignore */ }
    }
    try {
        if (fs.analyzePath('/rodir/cstrike/SUIC_SOUNDS').exists) {
            if (!fs.analyzePath('/rodir/cstrike/sound/suic_sounds').exists) {
                fs.symlink('/rodir/cstrike/SUIC_SOUNDS', '/rodir/cstrike/sound/suic_sounds');
            }
            if (!fs.analyzePath('/rodir/cstrike/sound/SUIC_SOUNDS').exists) {
                fs.symlink('/rodir/cstrike/SUIC_SOUNDS', '/rodir/cstrike/sound/SUIC_SOUNDS');
            }
        }
    } catch { /* ignore */ }

    const aliases: Array<[string, string]> = [
        ['/rodir/cstrike/sound/weapons/AA12_Buster_Select.WAV', 'weapons/AA12_Select.wav'],
        ['/rodir/cstrike/sound/weapons/Thompson-InfernalDragon_Select.WAV', 'weapons/THOMPSON_DRUM_SELECT.wav'],
        ['/rodir/cstrike/sound/weapons/BCAxeBeast_Attack_1.wav', 'suic_sounds/NEAR/AXE/AXE_ATTACK_1.wav'],
        ['/rodir/cstrike/sound/weapons/BCAxeBeast_Attack_2.wav', 'suic_sounds/NEAR/AXE/AXE_ATTACK_2.wav'],
        ['/rodir/cstrike/sound/weapons/BCAxeBeast_Attack_3.wav', 'suic_sounds/NEAR/AXE/AXE_ATTACK_3.wav'],
        ['/rodir/cstrike/sound/weapons/BCAxeBeast_draw.wav', 'suic_sounds/NEAR/AXE/AXE_SELECT.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MAIN/AK47-VIP/AK47-VIP_Reload.WAV', 'suic_sounds/MAIN/AK47-VIP/AK47-BEAST_RELOAD.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MAIN/AK47_NOBLEGOLD/akk.WAV', 'suic_sounds/MAIN/AK47-VIP/akk.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MAIN/SteyrTMP/55.WAV', 'suic_sounds/MAIN/SteyrTMP/SteyrTMP_ClipOut.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MAIN/SteyrTMP/00.WAV', 'suic_sounds/MAIN/SteyrTMP/SteyrTMP_ClipIn.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MAIN/RPK/200.WAV', 'suic_sounds/MAIN/RPK/G_MZC_RPK_CLIPOUT.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MAIN/RPK/300.WAV', 'suic_sounds/MAIN/RPK/G_MZC_RPK_CLIPIN.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MINOR/DesertEagleEl/DesertEagleEl_ClipOut.WAV', 'suic_sounds/MINOR/DORADO/1.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/MINOR/DesertEagleEl/DesertEagleEl_ClipIn.WAV', 'suic_sounds/MINOR/DORADO/2.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/THROW/HEGRENADE/HEGRENADE_DRAW.WAV', 'suic_sounds/THROW/HEGRENADE/HEGRENADE_SELECT.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/NANO/JIANGSHINANO_DIE.wav', 'NANO/JIANGSHINANO_DIE.wav'],
        ['/rodir/cstrike/SUIC_SOUNDS/NANO/TERMINATORDEATH.wav', 'NANO/TERMINATORDEATH.wav'],
    ];
    for (const [aliasAbs, targetRel] of aliases) {
        ensureSoundAlias(fs, aliasAbs, targetRel);
    }

    for (const mdlPath of suicMdlMemfsPaths) {
        try {
            const raw = fs.readFile(mdlPath, { encoding: 'binary' }) as Uint8Array;
            if (patchMdlSoundEvents(raw)) {
                fs.writeFile(mdlPath, raw, { canOwn: true });
            }
        } catch { /* ignore */ }
    }

    fs.chdir('/rodir');
}

export function writeMapFile(fs: FS, mapName: string, data: Uint8Array) {
    fs.mkdirTree('/rodir/cstrike/maps', 0o777);
    fs.writeFile(`/rodir/cstrike/maps/${mapName}.bsp`, data, { canOwn: true });
}

function parseBmp8(bmp: Uint8Array): { w: number; h: number; pixels: Uint8Array; palRgb: Uint8Array } | null {
    if (bmp.length < 1078 || bmp[0] !== 0x42 || bmp[1] !== 0x4d) return null;
    const dv = new DataView(bmp.buffer, bmp.byteOffset, bmp.byteLength);
    const pxOff = dv.getUint32(10, true);
    const w = dv.getInt32(18, true);
    const hRaw = dv.getInt32(22, true);
    const bpp = dv.getUint16(28, true);
    const h = Math.abs(hRaw);
    if (bpp !== 8 || w <= 0 || h <= 0 || pxOff + w * h > bmp.length) return null;

    const palRgb = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
        const bi = 54 + i * 4;
        palRgb[i * 3] = bmp[bi + 2];
        palRgb[i * 3 + 1] = bmp[bi + 1];
        palRgb[i * 3 + 2] = bmp[bi];
    }
    const pixels = new Uint8Array(w * h);
    if (hRaw > 0) {
        for (let y = 0; y < h; y++) {
            const srcY = h - 1 - y;
            pixels.set(bmp.subarray(pxOff + srcY * w, pxOff + (srcY + 1) * w), y * w);
        }
    } else {
        pixels.set(bmp.subarray(pxOff, pxOff + w * h));
    }
    return { w, h, pixels, palRgb };
}

export function patchMdlHands(
    fs: FS,
    mdlRelPath: string,
    armBmp: Uint8Array | null,
    handBmp: Uint8Array | null,
    isFemale = false,
    team = 1,
) {
    if (!mdlRelPath) return;
    const full = `/rodir/cstrike/${mdlRelPath}`;
    let raw: Uint8Array;
    try {
        raw = fs.readFile(full) as Uint8Array;
    } catch {
        return;
    }
    if (raw.length < 212 || raw[0] !== 0x49 || raw[1] !== 0x44 || raw[2] !== 0x53 || raw[3] !== 0x54) return;
    const mdl = raw.slice();
    const dv = new DataView(mdl.buffer, mdl.byteOffset, mdl.byteLength);
    const numTex = dv.getInt32(180, true);
    const texIdx = dv.getInt32(184, true);
    const arm = armBmp ? parseBmp8(armBmp) : null;
    const hand = handBmp ? parseBmp8(handBmp) : null;
    let changed = false;

    for (let i = 0; i < numTex; i++) {
        const off = texIdx + i * 80;
        if (off + 80 > mdl.length) break;
        let name = '';
        for (let k = 0; k < 64 && mdl[off + k] !== 0; k++) name += String.fromCharCode(mdl[off + k]);
        const tw = dv.getInt32(off + 68, true);
        const th = dv.getInt32(off + 72, true);
        const dataOff = dv.getInt32(off + 76, true);
        const upper = name.toUpperCase();
        const src = (upper.includes('FVIEW_ARM_') || upper.includes('_ARM'))
            ? arm
            : (upper.includes('FVIEW_HAND_') || upper.includes('_HAND'))
                ? hand
                : null;
        if (src && src.w === tw && src.h === th && dataOff + tw * th + 768 <= mdl.length) {
            mdl.set(src.pixels, dataOff);
            mdl.set(src.palRgb, dataOff + tw * th);
            changed = true;
        }
    }

    // Ensure bp[0] submodel 0 (often "blank" in CF PV-*.mdl) renders the matching hand mesh
    const numBp = dv.getInt32(204, true);
    const bpIdx = dv.getInt32(208, true);
    if (numBp >= 1 && bpIdx + 76 <= mdl.length) {
        let bpName = '';
        for (let k = 0; k < 64 && mdl[bpIdx + k] !== 0; k++) bpName += String.fromCharCode(mdl[bpIdx + k]);
        const numModels = dv.getInt32(bpIdx + 64, true);
        const modelIdx = dv.getInt32(bpIdx + 72, true);
        if (numModels >= 2 && modelIdx + numModels * 112 <= mdl.length) {
            const names: string[] = [];
            for (let m = 0; m < numModels; m++) {
                const moff = modelIdx + m * 112;
                let mname = '';
                for (let k = 0; k < 64 && mdl[moff + k] !== 0; k++) mname += String.fromCharCode(mdl[moff + k]);
                names.push(mname.toUpperCase());
            }
            const isHandsBp = bpName.toUpperCase().includes('HAND')
                || bpName.toUpperCase().includes('CKOGGY')
                || names.some(n => n === 'BLANK' || n.includes('HAND') || n.endsWith('_BL') || n.endsWith('_GR'));
            if (isHandsBp) {
                const valid = names.map((n, idx) => ({ n, idx })).filter(x => x.n && x.n !== 'BLANK');
                const pick = (pred: (n: string) => boolean) => valid.find(x => pred(x.n))?.idx ?? -1;
                let targetIdx = -1;
                if (isFemale) {
                    targetIdx = team === 2
                        ? (pick(n => n.includes('WOMAN') && n.includes('GR')) >= 0 ? pick(n => n.includes('WOMAN') && n.includes('GR')) : pick(n => n.includes('WOMAN')))
                        : (pick(n => n.includes('WOMAN') && n.includes('BL')) >= 0 ? pick(n => n.includes('WOMAN') && n.includes('BL')) : pick(n => n.includes('WOMAN')));
                }
                if (targetIdx < 0) {
                    targetIdx = team === 2
                        ? (pick(n => !n.includes('WOMAN') && n.includes('GR')) >= 0 ? pick(n => !n.includes('WOMAN') && n.includes('GR')) : pick(n => !n.includes('WOMAN')))
                        : (pick(n => !n.includes('WOMAN') && n.includes('BL')) >= 0 ? pick(n => !n.includes('WOMAN') && n.includes('BL')) : pick(n => !n.includes('WOMAN')));
                }
                if (targetIdx < 0 && valid.length > 0) targetIdx = valid[0].idx;
                if (targetIdx > 0) {
                    mdl.set(mdl.subarray(modelIdx + targetIdx * 112, modelIdx + (targetIdx + 1) * 112), modelIdx);
                    changed = true;
                }
            }
        }
    }

    if (soundCaseMap.size > 0 && patchMdlSoundEvents(mdl)) {
        changed = true;
    }

    if (changed) fs.writeFile(full, mdl, { canOwn: true });
}

const CONFIG_KEY = 'ckoggy:config';

function restoreUserConfig(fs: FS) {
    try {
        const saved = localStorage.getItem(CONFIG_KEY);
        if (!saved) return;
        fs.mkdirTree('/rodir/cstrike', 0o777);
        fs.writeFile('/rodir/cstrike/config.cfg', saved);
    } catch { /* ignore */ }
}

function saveUserConfig(fs: FS) {
    try {
        const data = fs.readFile('/rodir/cstrike/config.cfg', { encoding: 'utf8' }) as string;
        if (data) localStorage.setItem(CONFIG_KEY, data);
    } catch { /* ignore */ }
}

function writeRenderConfig(fs: FS) {
    let cfg = '';
    try {
        cfg = fs.readFile('/rodir/cstrike/opengl.cfg', { encoding: 'utf8' }) as string;
    } catch { /* ignore */ }
    const lowOverhead = isMobileDevice() || isSafariBrowser();
    fs.mkdirTree('/rodir/cstrike', 0o777);
    fs.writeFile('/rodir/cstrike/opengl.cfg', `${cfg}
gl_check_errors "0"
gl_vbo "1"
gl_finish "0"
gamma "3.2"
brightness "3.5"
texgamma "1.7"
lightgamma "1.6"
r_lighting_ambient "0.28"
gl_overbright "1"
r_dynamic "${lowOverhead ? '0' : '1'}"
gl_shadows "0"
cl_shadows "0"
r_detailtextures "0"
gl_round_down "${lowOverhead ? '1' : '0'}"
r_decals "${lowOverhead ? '32' : '128'}"
mp_decals "${lowOverhead ? '32' : '128'}"
fps_max "${lowOverhead ? '60' : '120'}"
`);
}

function patchSafariWebGlContext(canvas: HTMLCanvasElement) {
    const tagged = canvas as HTMLCanvasElement & { __cfGlPatched?: boolean };
    if (tagged.__cfGlPatched) return;
    tagged.__cfGlPatched = true;
    const origGetContext = canvas.getContext.bind(canvas);
    canvas.getContext = ((type: string, attrs?: Record<string, unknown>) => {
        if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') {
            return origGetContext(type, {
                ...(attrs || {}),
                antialias: false,
                powerPreference: 'high-performance',
                desynchronized: true,
                preserveDrawingBuffer: false,
            } as WebGLContextAttributes);
        }
        return origGetContext(type, attrs);
    }) as typeof canvas.getContext;
}

export async function startEngine(x: Xash3D, timeoutMs = 120000) {
    restoreUserConfig(x.em!.FS);
    writeRenderConfig(x.em!.FS);
    const canvas = x.opts.canvas;
    if (canvas) {
        const lowOverhead = isMobileDevice() || isSafariBrowser();
        if (lowOverhead) patchSafariWebGlContext(canvas);
        const cssW = canvas.clientWidth || window.innerWidth || 1280;
        const cssH = canvas.clientHeight || window.innerHeight || 720;
        const scale = lowOverhead && cssW > 900 ? Math.min(1, 900 / cssW) : 1;
        canvas.width = Math.max(480, Math.round(cssW * scale));
        canvas.height = Math.max(270, Math.round(cssH * scale));
    }
    x.main();
    const mod = x.em!.Module as { calledRun?: boolean };
    const t0 = performance.now();
    while (!mod.calledRun) {
        if (performance.now() - t0 > timeoutMs) {
            throw new Error('WASM engine timed out during startup.');
        }
        await new Promise(r => setTimeout(r, 50));
    }
    engineAlive = true;

    const fs = x.em!.FS;
    const persist = () => {
        if (!engineAlive) return;
        queueCommands(x, ['host_writeconfig']);
        saveUserConfig(fs);
    };
    setInterval(persist, 30000);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') persist();
    });
    window.addEventListener('pagehide', persist);
}

export function queueCommands(x: Xash3D, cmds: string[]) {
    if (!engineAlive || !x.em) return;
    x.em.FS.writeFile('/rodir/cstrike/_web_cmd.cfg', `${cmds.join('\n')}\n`);
    x.Cmd_ExecuteString('exec _web_cmd.cfg');
}

export function quoteCvar(s: string) {
    return `"${String(s).replace(/["\r\n;]/g, '')}"`;
}

export function bagCommand(bag: { main?: string; minor?: string; near?: string; throw?: string }) {
    return `ck_bag ${quoteCvar(bag.main || '')} ${quoteCvar(bag.minor || '')} ${quoteCvar(bag.near || '')} ${quoteCvar(bag.throw || '')}`;
}

export function roleCommand(charId: string) {
    return `ck_role ${quoteCvar(charId || 'SWAT')}`;
}

export function playerCommands({
    name,
    webid,
    team = 2,
    bag = { main: 'M4A1', minor: 'DEAGLE', near: 'KNIFE', throw: 'HEGRENADE' },
    touch,
    password = '',
}: {
    name: string;
    webid: string;
    team?: number;
    bag?: { main?: string; minor?: string; near?: string; throw?: string };
    touch: boolean;
    password?: string;
}) {
    return [
        `alias quit "echo ${QUIT_MARKER}"`,
        `alias exit "echo ${QUIT_MARKER}"`,
        'alias num ""',
        'bind "`" ""',
        'bind "~" ""',
        'bind "b" ""',
        'unbind "TAB"',
        'bind "TAB" ""',
        '-showscores',
        'bind "e" "+use"',
        'cl_lw "0"',
        'bind "1" "cf_slot 1"',
        'bind "2" "cf_slot 2"',
        'bind "3" "cf_slot 3"',
        'bind "4" "cf_slot 4"',
        'bind "5" "cf_slot 5"',
        'bind "6" "slot6"',
        'bind "7" "slot7"',
        'bind "8" "slot8"',
        'bind "9" "slot9"',
        'bind "0" "slot10"',
        '_vgui_menus 0',
        'setinfo _vgui_menus 0',
        'touch_enable 0',
        `name ${quoteCvar(name)}`,
        `setinfo _webid ${quoteCvar(webid)}`,
        `setinfo _team ${quoteCvar(String(team))}`,
        // NOTE: bag weapons are NOT stored in userinfo (256-byte limit overflowed
        // and broke the connection). They are sent with `ck_bag` after connect.
        `password ${quoteCvar(password)}`,
        'hud_fastswitch 1',
        'hud_deathnotice_time "0"',
        'cl_weapon_wallpuff "1"',
        'cl_gunsmoke "1"',
        'developer "0"',
        'con_notifytime "0"',
        'cl_hide_motd "1"',
        'spec_autodirector "0"',
        'spec_drawstatus "0"',
        'spec_drawnames "0"',
        'spec_drawcone "0"',
        'crosshair "0"',
        'default_fov "76"',
        'gl_widescreen_yfov "0"',
        'cl_bob "0"',
        'cl_bobup "0"',
        'unbind ESCAPE',
        'unbind ~',
        'unbind `',
        'hideconsole',
        'gamma "3.2"',
        'brightness "3.5"',
        'texgamma "1.7"',
        'lightgamma "1.6"',
        'r_lighting_ambient "0.28"',
        'gl_overbright "1"',
        'gl_spriteblend "1"',
        `r_dynamic "${isMobileDevice() || isSafariBrowser() ? '0' : '1'}"`,
        `cl_himodels "${isMobileDevice() || isSafariBrowser() ? '0' : '1'}"`,
        'gl_shadows "0"',
        'cl_shadows "0"',
        'cl_weather "0"',
        `r_detailtextures "${isMobileDevice() || isSafariBrowser() ? '0' : '1'}"`,
        `r_decals "${isMobileDevice() || isSafariBrowser() ? '32' : '128'}"`,
        `fps_max "${isMobileDevice() || isSafariBrowser() ? '60' : '120'}"`,
        'hideradar',
        'in_mouse "1"',
        'hud_capturemouse "1"',
        '+mlook',
        'rate 100000',
        `cl_cmdrate ${isMobileDevice() || isSafariBrowser() ? '60' : '100'}`,
        `cl_updaterate ${isMobileDevice() || isSafariBrowser() ? '60' : '100'}`,
        'ex_interp "0.03"',
    ];
}
