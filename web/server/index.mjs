import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import readline from 'node:readline';
import { WebSocketServer } from 'ws';
import { loadConfig, ROOT, WEB_DIR, UI_CACHE_DIR } from '../scripts/lib/config.mjs';
import { ensureExtraUiAssets } from '../scripts/convert-assets.mjs';
import { RtcBridge } from './rtc.mjs';
import { RoomServerPool } from './room-pool.mjs';
import { loadCatalog } from './catalog.mjs';
import { UserDatabase } from './db.mjs';
import { RoomManager } from './rooms.mjs';
import { createRequestHandler } from './http.mjs';
import { ensureCertificate } from './tls.mjs';

const C = {
    dim: (s) => `\x1b[2m${s}\x1b[0m`,
    green: (s) => `\x1b[32m${s}\x1b[0m`,
    yellow: (s) => `\x1b[33m${s}\x1b[0m`,
    cyan: (s) => `\x1b[36m${s}\x1b[0m`,
    bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

const cfg = loadConfig();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
    const m = argv[i].match(/^--(map|mode|bots|botDifficulty|maxPlayers|hostname|password)$/);
    if (m && argv[i + 1] !== undefined) {
        cfg[m[1]] = typeof cfg[m[1]] === 'number' ? Number(argv[++i]) : argv[++i];
    }
}

if (!cfg.gamePathAbs) {
    console.error('Cannot find game files (valve/ and cstrike/). Check config.json.');
    process.exit(1);
}

for (const [p, hint] of [
    [path.join(ROOT, 'dist', 'index.html'), 'npm run setup'],
    [path.join(WEB_DIR, 'valve.zip'), 'npm run setup'],
]) {
    if (!fs.existsSync(p)) {
        console.error(`Missing ${path.relative(ROOT, p)}. Run: ${hint}`);
        process.exit(1);
    }
}

function lanAddresses() {
    const out = [];
    for (const [name, list] of Object.entries(os.networkInterfaces())) {
        for (const a of list || []) {
            if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
                out.push({ name, address: a.address });
            }
        }
    }
    return out;
}

ensureExtraUiAssets(cfg.gamePathAbs, UI_CACHE_DIR);
const catalog = loadCatalog(cfg.gamePathAbs);
const db = new UserDatabase(catalog);
await db.initMongo(cfg);
RoomServerPool.cleanupStaleDirs();
const rooms = new RoomManager(catalog);
const bridge = new RtcBridge(cfg);

const HIDDEN = [
    /^Rcon from /, /^rcon /, /^\s*$/, /^Adding directory/, /^FS_AddGameHierarchy/, /^FS_LoadProgs/,
    /SV_CvarGetPointer/, /^Program args:/, /^Developer level/, /is working directory now$/, /^EXT: /,
    /Cmd_AddServerCommand: game already defined/,
];
let hideNext = false;

const pool = new RoomServerPool({
    cfg,
    catalog,
    db,
    rooms,
    bridge,
    onLog: (roomId, kind, msg) => {
        if (kind === 'status') {
            console.log(C.yellow(`[${roomId}] ${msg}`));
            return;
        }
        if (kind === 'map') {
            console.log(C.green(`[${roomId}] map loaded: ${msg}`));
            return;
        }
        if (hideNext) { hideNext = false; return; }
        if (/^Rcon from /.test(msg)) { hideNext = true; return; }
        if (HIDDEN.some(r => r.test(msg))) return;
        console.log(C.dim(`[${roomId}] `) + msg);
    },
});

bridge.on('join', (p) => console.log(C.green(`[web:${p.roomId || 'global'}] player joined from ${p.remote} (${bridge.count} online)`)));
bridge.on('leave', (p, why) => {
    console.log(C.yellow(`[web:${p.roomId || 'global'}] player left ${p.remote}: ${why} (${bridge.count} online)`));
    if (p.roomId) pool.scheduleIdleCleanup(p.roomId, 15000);
});

const handler = createRequestHandler({
    cfg,
    catalog,
    db,
    rooms,
    isRoomRunning: (roomId) => pool.hasRunning(roomId),
    getStatus: (roomId = '') => {
        const inst = roomId ? pool.get(roomId) : null;
        return {
            hostname: cfg.hostname,
            map: inst?.game.map || cfg.map,
            mode: inst?.game.mode || cfg.mode,
            tdRule: inst?.game.tdRule || cfg.tdRule || 'kill_40',
            bots: inst?.game.cfg.bots ?? cfg.bots,
            maxPlayers: cfg.maxPlayers,
            webPlayers: bridge.count,
            activeMatches: pool.size,
            needsPassword: Boolean(cfg.password),
            dbBackend: db.mongoReady ? 'mongodb' : 'json',
        };
    },
    onSwitchMatch: (opts) => pool.ensureMatch(opts.room, opts),
    onKickPlayer: (name, roomId) => {
        if (roomId) {
            pool.kickPlayer(roomId, name);
        } else {
            for (const rid of pool.instances.keys()) pool.kickPlayer(rid, name);
        }
    },
    onRoomEmpty: (roomId) => pool.stopRoom(roomId),
});

const ips = lanAddresses();
const tlsCreds = await ensureCertificate(ips.map(i => i.address));
const httpServer = http.createServer(handler);
const httpsServer = https.createServer({ key: tlsCreds.key, cert: tlsCreds.cert }, handler);
httpsServer.on('tlsClientError', () => {});

const front = net.createServer((socket) => {
    socket.on('error', () => socket.destroy());
    socket.setTimeout(30000, () => socket.destroy());
    socket.once('data', (buf) => {
        socket.setTimeout(0);
        socket.pause();
        socket.unshift(buf);
        (buf[0] === 0x16 ? httpsServer : httpServer).emit('connection', socket);
        process.nextTick(() => socket.resume());
    });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
const onUpgrade = (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    const roomId = url.searchParams.get('roomId') || '';

    if (pathname === '/signal') {
        const port = pool.getGamePort(roomId);
        if (!port) { socket.destroy(); return; }
        wss.handleUpgrade(req, socket, head, (ws) => {
            const remote = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
            bridge.handle(ws, remote, port, roomId);
        });
        return;
    }
    if (pathname === '/wsnet') {
        const port = pool.getGamePort(roomId);
        if (!port) { socket.destroy(); return; }
        wss.handleUpgrade(req, socket, head, (ws) => {
            const remote = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
            bridge.handleWsNet(ws, remote, port, roomId);
        });
        return;
    }
    if (pathname === '/hud') {
        const relay = pool.getHudRelay(roomId);
        if (!relay) { socket.destroy(); return; }
        relay.handleUpgrade(req, socket, head);
        return;
    }
    socket.destroy();
};
httpServer.on('upgrade', onUpgrade);
httpsServer.on('upgrade', onUpgrade);

front.on('error', (err) => {
    console.error(`Failed to bind port ${cfg.httpPort}: ${err.message}`);
    shutdown(1);
});

front.listen(cfg.httpPort, '0.0.0.0', () => {
    console.log('');
    console.log(C.bold('  CF Steve Web Edition — Multi-Room Dedicated Pool + Web Client'));
    console.log('');
    console.log(`  Local:   ${C.cyan(`http://localhost:${cfg.httpPort}`)}`);
    for (const ip of ips) {
        console.log(`  LAN:     ${C.cyan(`https://${ip.address}:${cfg.httpPort}`)}  ${C.dim(ip.name)}`);
    }
    console.log('');
    console.log(`  DB: ${db.mongoReady ? 'MongoDB' : 'JSON fallback'} | Mode: On-demand per-room servers (0 idle CPU)`);
    console.log(C.dim('  Type server console commands (e.g. "r1 status", or "exit").'));
    console.log('');
});

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
    const cmd = line.trim();
    if (!cmd) return;
    if (['exit', 'quit', 'salir'].includes(cmd.toLowerCase())) {
        shutdown(0);
        return;
    }
    const m = cmd.match(/^(\S+)\s+(.+)$/);
    if (m && pool.get(m[1])) {
        pool.get(m[1]).game.command(m[2]);
    } else {
        const first = [...pool.instances.values()][0];
        if (first) first.game.command(cmd);
    }
});

let shuttingDown = false;
function shutdown(code) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(C.yellow('[server] shutting down...'));
    pool.stopAll();
    bridge.closeAll();
    front.close();
    Promise.resolve(db.close()).finally(() => setTimeout(() => process.exit(code), 150));
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('SIGHUP', () => shutdown(0));
process.on('exit', () => pool.stopAll());
