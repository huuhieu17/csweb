import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import { RUNTIME, SERVER_DIR } from '../scripts/lib/config.mjs';
import { GameServer } from './gameserver.mjs';
import { HudRelay } from './hud-relay.mjs';
import { writeServerRoleConfig, writeServerWeaponConfig, writeServerZombieConfig } from './catalog.mjs';

function linkOrCopy(src, dst) {
    try {
        fs.linkSync(src, dst);
    } catch {
        fs.copyFileSync(src, dst);
    }
}

function makeJunction(src, dst) {
    if (!fs.existsSync(src)) return;
    fs.symlinkSync(src, dst, process.platform === 'win32' ? 'junction' : 'dir');
}

function copyDirFiles(srcDir, dstDir, skip = new Set()) {
    if (!fs.existsSync(srcDir)) return;
    fs.mkdirSync(dstDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        if (skip.has(entry.name.toLowerCase())) continue;
        const src = path.join(srcDir, entry.name);
        const dst = path.join(dstDir, entry.name);
        if (entry.isDirectory()) {
            makeJunction(src, dst);
        } else {
            linkOrCopy(src, dst);
        }
    }
}

function prepareRoomServerDir(roomId) {
    const safeId = String(roomId || 'room').replace(/[^a-zA-Z0-9_-]/g, '_');
    const roomDir = path.join(RUNTIME, 'rooms', safeId);
    const serverDir = path.join(roomDir, 'server');
    try { fs.rmSync(serverDir, { recursive: true, force: true }); } catch { /* ignore */ }
    fs.mkdirSync(serverDir, { recursive: true });

    const skipRootFiles = new Set(['engine.log', '.setup.json', 'nai_weapon_sprites.log', 'listip.cfg', 'banned.cfg']);
    for (const entry of fs.readdirSync(SERVER_DIR, { withFileTypes: true })) {
        const src = path.join(SERVER_DIR, entry.name);
        const dst = path.join(serverDir, entry.name);
        const low = entry.name.toLowerCase();
        if (entry.isDirectory()) {
            if (low !== 'cstrike') {
                makeJunction(src, dst);
            }
        } else if (!skipRootFiles.has(low)) {
            linkOrCopy(src, dst);
        }
    }

    const srcCs = path.join(SERVER_DIR, 'cstrike');
    const dstCs = path.join(serverDir, 'cstrike');
    fs.mkdirSync(dstCs, { recursive: true });
    for (const entry of fs.readdirSync(srcCs, { withFileTypes: true })) {
        const src = path.join(srcCs, entry.name);
        const dst = path.join(dstCs, entry.name);
        const low = entry.name.toLowerCase();
        if (entry.isDirectory()) {
            if (low !== 'addons') {
                makeJunction(src, dst);
            }
        } else if (!['server.cfg', 'motd.txt', 'listip.cfg', 'banned.cfg'].includes(low)) {
            linkOrCopy(src, dst);
        }
    }

    const srcAddons = path.join(srcCs, 'addons');
    const dstAddons = path.join(dstCs, 'addons');
    fs.mkdirSync(dstAddons, { recursive: true });
    for (const entry of fs.readdirSync(srcAddons, { withFileTypes: true })) {
        const src = path.join(srcAddons, entry.name);
        const dst = path.join(dstAddons, entry.name);
        const low = entry.name.toLowerCase();
        if (!entry.isDirectory()) continue;
        if (low !== 'amxmodx' && low !== 'yapb') {
            makeJunction(src, dst);
        }
    }

    // YaPB: share data via junction, isolate conf/yapb.cfg
    const srcYapb = path.join(srcAddons, 'yapb');
    const dstYapb = path.join(dstAddons, 'yapb');
    fs.mkdirSync(dstYapb, { recursive: true });
    makeJunction(path.join(srcYapb, 'data'), path.join(dstYapb, 'data'));
    copyDirFiles(path.join(srcYapb, 'conf'), path.join(dstYapb, 'conf'));

    // AMXX: share dlls/modules/plugins/data/scripting, isolate configs/ & logs/
    const srcAmx = path.join(srcAddons, 'amxmodx');
    const dstAmx = path.join(dstAddons, 'amxmodx');
    fs.mkdirSync(dstAmx, { recursive: true });
    fs.mkdirSync(path.join(dstAmx, 'logs'), { recursive: true });
    for (const entry of fs.readdirSync(srcAmx, { withFileTypes: true })) {
        const src = path.join(srcAmx, entry.name);
        const dst = path.join(dstAmx, entry.name);
        const low = entry.name.toLowerCase();
        if (entry.isDirectory()) {
            if (low === 'configs') {
                copyDirFiles(src, dst, new Set(['naizi.log', 'plugins.ini', 'modules.ini', 'plugins-system.ini']));
            } else if (low !== 'logs') {
                makeJunction(src, dst);
            }
        } else {
            linkOrCopy(src, dst);
        }
    }

    return { roomDir, serverDir };
}

function isUdpPortFree(port) {
    return new Promise((resolve) => {
        const sock = dgram.createSocket('udp4');
        sock.once('error', () => {
            try { sock.close(); } catch { /* */ }
            resolve(false);
        });
        sock.bind(port, '127.0.0.1', () => {
            sock.close(() => resolve(true));
        });
    });
}

export class RoomServerPool {
    constructor({ cfg, catalog, db, rooms, bridge, onLog }) {
        this.cfg = cfg;
        this.catalog = catalog;
        this.db = db;
        this.rooms = rooms;
        this.bridge = bridge;
        this.onLog = onLog || (() => undefined);
        this.instances = new Map(); // roomId -> RoomMatchInstance
        this.pendingStarts = new Map(); // roomId -> Promise<RoomMatchInstance>
    }

    static cleanupStaleDirs() {
        const root = path.join(RUNTIME, 'rooms');
        try {
            if (fs.existsSync(root)) fs.rmSync(root, { recursive: true, force: true });
        } catch { /* ignore */ }
    }

    get size() {
        return this.instances.size;
    }

    get(roomId) {
        return roomId ? (this.instances.get(roomId) || null) : null;
    }

    hasRunning(roomId) {
        const inst = this.get(roomId);
        return Boolean(inst && inst.game.proc && !inst.game.stopping);
    }

    getGamePort(roomId) {
        const inst = this.get(roomId);
        return inst ? inst.gamePort : 0;
    }

    getHudRelay(roomId) {
        const inst = this.get(roomId);
        return inst ? inst.hudRelay : null;
    }

    async allocGamePort() {
        const used = new Set([...this.instances.values()].map(i => i.gamePort));
        for (let port = 27101; port <= 27299; port++) {
            if (used.has(port)) continue;
            if (await isUdpPortFree(port)) return port;
        }
        throw new Error('Không còn cổng trận đấu trống (27101-27299)');
    }

    async ensureMatch(room, opts = {}) {
        if (!room?.id) throw new Error('Thiếu thông tin phòng');
        const roomId = room.id;
        if (this.pendingStarts.has(roomId)) {
            await this.pendingStarts.get(roomId);
        }

        const task = (async () => {
            let inst = this.instances.get(roomId);
            if (!inst) {
                const gamePort = await this.allocGamePort();
                const { roomDir, serverDir } = prepareRoomServerDir(roomId);
                const roomCfg = {
                    ...this.cfg,
                    hostname: `${this.cfg.hostname} [${room.name || roomId}]`,
                    gamePort,
                    map: opts.map || room.map,
                    mode: opts.mode || room.mode,
                    tdRule: opts.tdRule || room.tdRule,
                    bots: typeof opts.bots === 'number' ? opts.bots : room.bots,
                    botList: Array.isArray(room.botList) ? room.botList : [],
                };
                const game = new GameServer(roomCfg, { serverDir });
                writeServerZombieConfig(serverDir, this.catalog);
                const hudRelay = new HudRelay(game, this.db, this.rooms, roomId, {
                    onRoomEmpty: (id) => this.scheduleIdleCleanup(id, 15000),
                });

                game.on('log', (line) => this.onLog(roomId, 'log', line));
                game.on('status', (msg) => this.onLog(roomId, 'status', msg));
                game.on('map', (map) => this.onLog(roomId, 'map', map));

                inst = {
                    roomId,
                    gamePort,
                    roomDir,
                    serverDir,
                    game,
                    hudRelay,
                    lastWeaponIds: '',
                    lastRoleIds: '',
                    idleTimer: null,
                };
                this.instances.set(roomId, inst);
            }

            if (inst.idleTimer) {
                clearTimeout(inst.idleTimer);
                inst.idleTimer = null;
            }

            const ids = writeServerWeaponConfig(inst.serverDir, this.catalog, opts.priorityWeapons || [], 12).join(',');
            const rIds = writeServerRoleConfig(inst.serverDir, this.catalog, opts.priorityChars || [], 8).join(',');
            const forceReload = Boolean(inst.game.proc) && (ids !== inst.lastWeaponIds || rIds !== inst.lastRoleIds);
            inst.lastWeaponIds = ids;
            inst.lastRoleIds = rIds;

            await inst.game.switchMatch({
                map: opts.map || room.map,
                mode: opts.mode || room.mode,
                tdRule: opts.tdRule || room.tdRule,
                bots: typeof opts.bots === 'number' ? opts.bots : room.bots,
                botList: Array.isArray(room.botList) ? room.botList : [],
                forceReload,
            });
            return inst;
        })();

        this.pendingStarts.set(roomId, task);
        try {
            return await task;
        } finally {
            this.pendingStarts.delete(roomId);
        }
    }

    kickPlayer(roomId, username) {
        const inst = this.get(roomId);
        const safe = String(username || '').replace(/["\r\n;]/g, '');
        if (inst && safe) {
            inst.game.command(`kick "${safe}"`).catch(() => undefined);
        }
    }

    scheduleIdleCleanup(roomId, delayMs = 15000) {
        const inst = this.get(roomId);
        if (!inst) return;
        const room = this.rooms?.get(roomId);
        if (!room) {
            this.stopRoom(roomId);
            return;
        }
        if (inst.idleTimer) clearTimeout(inst.idleTimer);
        inst.idleTimer = setTimeout(() => {
            inst.idleTimer = null;
            const cur = this.instances.get(roomId);
            if (!cur) return;
            const hasPlayers = cur.hudRelay.clients.size > 0 || (this.bridge?.countForRoom(roomId) || 0) > 0;
            if (!hasPlayers) {
                const r = this.rooms?.get(roomId);
                if (r) r.state = 'waiting';
                this.stopRoom(roomId);
            }
        }, delayMs);
    }

    stopRoom(roomId) {
        const inst = this.instances.get(roomId);
        if (!inst) return;
        if (inst.idleTimer) {
            clearTimeout(inst.idleTimer);
            inst.idleTimer = null;
        }
        this.instances.delete(roomId);
        inst.hudRelay.closeAll();
        this.bridge?.disconnectRoom(roomId);
        inst.game.stop();
        const dir = inst.roomDir;
        setTimeout(() => {
            try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
        }, 500);
        this.onLog(roomId, 'status', 'room server stopped & cleaned up');
    }

    stopAll() {
        for (const roomId of [...this.instances.keys()]) {
            this.stopRoom(roomId);
        }
    }
}
