import fs from 'node:fs';
import path from 'node:path';
import { ROOT, WEB_DIR, UI_CACHE_DIR } from '../scripts/lib/config.mjs';
import { CHANNELS } from './rooms.mjs';

const DIST = path.join(ROOT, 'dist');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.zip': 'application/zip',
    '.pk3': 'application/octet-stream',
    '.bsp': 'application/octet-stream',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
}

function sendFile(req, res, file, cacheControl, etag) {
    let stat;
    try {
        stat = fs.statSync(file);
        if (!stat.isFile()) throw new Error('not file');
    } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
    }
    const headers = {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Cache-Control': cacheControl,
        'Last-Modified': stat.mtime.toUTCString(),
    };
    if (etag) {
        headers.ETag = `"${etag}"`;
        if (req.headers['if-none-match'] === headers.ETag) {
            res.writeHead(304, headers);
            res.end();
            return;
        }
    }
    const range = req.headers.range;
    if (range && /^bytes=\d+-\d*$/.test(range)) {
        const [sStr, eStr] = range.slice(6).split('-');
        const start = Number(sStr);
        const end = eStr ? Math.min(stat.size - 1, Number(eStr)) : stat.size - 1;
        if (start >= stat.size || start > end) {
            res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
            res.end();
            return;
        }
        headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
        headers['Content-Length'] = end - start + 1;
        res.writeHead(206, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
    }
    headers['Content-Length'] = stat.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', (chunk) => {
            body += chunk;
            if (body.length > 65536) reject(new Error('Body too large'));
        });
        req.on('end', () => {
            try { resolve(body ? JSON.parse(body) : {}); }
            catch (e) { reject(e); }
        });
        req.on('error', reject);
    });
}

function getToken(req) {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
    return '';
}

export function readAssetsMeta() {
    try {
        return JSON.parse(fs.readFileSync(path.join(WEB_DIR, 'assets.json'), 'utf8'));
    } catch {
        return null;
    }
}

function collectMatchPriority(u, db) {
    const priorityWeapons = [];
    const priorityChars = [];
    if (u?.activeCharacter) priorityChars.push(u.activeCharacter);
    for (const usr of Object.values(db.users || {})) {
        if (usr?.activeCharacter) priorityChars.push(usr.activeCharacter);
    }
    if (u?.bags) {
        const active = u.bags[u.activeBag || 1];
        if (active) priorityWeapons.push(...Object.values(active).filter(Boolean));
        for (const bag of Object.values(u.bags)) {
            if (bag) priorityWeapons.push(...Object.values(bag).filter(Boolean));
        }
    }
    return { priorityWeapons, priorityChars };
}

export function createRequestHandler({
    cfg,
    getStatus,
    catalog,
    db,
    rooms,
    isRoomRunning,
    onSwitchMatch,
    onKickPlayer,
    onRoomEmpty,
}) {
    const assets = readAssetsMeta();
    const mapsDir = path.join(cfg.gamePathAbs, 'cstrike', 'maps');
    const gpdataDir = path.join(cfg.gamePathAbs, 'gpdata');
    const rezUiDir = path.join(cfg.gamePathAbs, 'rez', 'UI');
    const soundsDir = path.join(cfg.gamePathAbs, 'cstrike', 'SUIC_SOUNDS');
    const csSoundsDir = path.join(cfg.gamePathAbs, 'cstrike', 'sound');
    const handDir = path.join(cfg.gamePathAbs, 'cstrike', 'SUIC_TEXTURES', 'HAND');

    return async (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const pathname = decodeURIComponent(url.pathname);

        try {
            if (req.method === 'POST') {
                const body = await readJsonBody(req);
                const token = getToken(req) || url.searchParams.get('token') || '';

                if (pathname === '/api/auth/register') {
                    return sendJson(res, 200, { ok: true, ...db.register(body.username, body.password) });
                }
                if (pathname === '/api/auth/login') {
                    return sendJson(res, 200, { ok: true, ...db.login(body.username, body.password) });
                }
                if (pathname === '/api/shop/buy') {
                    return sendJson(res, 200, { ok: true, ...db.buyWeapon(token, body.weaponId, body.currency) });
                }
                if (pathname === '/api/shop/buy-character') {
                    return sendJson(res, 200, { ok: true, ...db.buyCharacter(token, body.characterId, body.currency) });
                }
                if (pathname === '/api/character/active') {
                    return sendJson(res, 200, { ok: true, user: db.setActiveCharacter(token, body.characterId) });
                }
                if (pathname === '/api/gacha/spin') {
                    return sendJson(res, 200, { ok: true, ...db.spinGacha(token, body.capsuleId, body.count) });
                }
                if (pathname === '/api/bag/save') {
                    return sendJson(res, 200, { ok: true, user: db.saveBag(token, body.bagNum, body.slots, body.activeBag) });
                }
                if (pathname === '/api/bag/active') {
                    return sendJson(res, 200, { ok: true, user: db.setActiveBag(token, body.bagNum) });
                }
                if (pathname === '/api/online/heartbeat') {
                    return sendJson(res, 200, { ok: true, ...db.heartbeatOnline(token) });
                }
                if (pathname === '/api/mobile-layout') {
                    return sendJson(res, 200, { ok: true, user: db.setMobileLayout(token, body.layout) });
                }
                if (pathname === '/api/rooms') {
                    const u = db.getByToken(token);
                    const hostName = u?.displayName || body.host || 'Chiến Binh';
                    const prevRoomIds = [...rooms.rooms.values()]
                        .filter(r => r.members.some(m => m.username === hostName))
                        .map(r => r.id);
                    rooms.leaveAll(hostName);
                    for (const rid of prevRoomIds) {
                        onKickPlayer?.(hostName, rid);
                        if (!rooms.get(rid)) onRoomEmpty?.(rid);
                    }
                    const room = rooms.create({ ...body, host: hostName });
                    return sendJson(res, 200, { ok: true, room });
                }
                if (pathname === '/api/rooms/leave-all') {
                    const u = db.getByToken(token);
                    if (u) {
                        const prevRoomIds = [...rooms.rooms.values()]
                            .filter(r => r.members.some(m => m.username === u.displayName))
                            .map(r => r.id);
                        rooms.leaveAll(u.displayName);
                        for (const rid of prevRoomIds) {
                            onKickPlayer?.(u.displayName, rid);
                            if (!rooms.get(rid)) onRoomEmpty?.(rid);
                        }
                    }
                    return sendJson(res, 200, { ok: true });
                }
                const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/(join|team|settings|ready|start|join-game|leave|add-bot|kick-bot|kick-player|transfer-host)$/);
                if (roomMatch) {
                    const [, roomId, action] = roomMatch;
                    const u = db.getByToken(token);
                    const uname = u?.displayName || body.username || 'Chiến Binh';
                    if (action === 'join') {
                        const prevRoomIds = [...rooms.rooms.values()]
                            .filter(r => r.id !== roomId && r.members.some(m => m.username === uname))
                            .map(r => r.id);
                        const room = rooms.join(roomId, uname, body.team);
                        for (const rid of prevRoomIds) {
                            onKickPlayer?.(uname, rid);
                            if (!rooms.get(rid)) onRoomEmpty?.(rid);
                        }
                        return sendJson(res, 200, { ok: true, room });
                    }
                    if (action === 'leave') {
                        onKickPlayer?.(uname, roomId);
                        const updated = rooms.leave(roomId, uname);
                        if (!updated) onRoomEmpty?.(roomId);
                        return sendJson(res, 200, { ok: true, room: updated });
                    }
                    if (action === 'team') {
                        return sendJson(res, 200, { ok: true, room: rooms.setTeam(roomId, uname, body.team) });
                    }
                    if (action === 'settings') {
                        return sendJson(res, 200, { ok: true, room: rooms.updateSettings(roomId, body, uname) });
                    }
                    if (action === 'ready') {
                        return sendJson(res, 200, { ok: true, room: rooms.toggleReady(roomId, uname, body.ready) });
                    }
                    if (action === 'add-bot') {
                        return sendJson(res, 200, { ok: true, room: rooms.addBot(roomId, uname, body.team) });
                    }
                    if (action === 'kick-bot') {
                        return sendJson(res, 200, { ok: true, room: rooms.kickBot(roomId, uname, body.botId) });
                    }
                    if (action === 'kick-player') {
                        const updated = rooms.kickPlayer(roomId, uname, body.username);
                        onKickPlayer?.(body.username, roomId);
                        return sendJson(res, 200, { ok: true, room: updated });
                    }
                    if (action === 'transfer-host') {
                        return sendJson(res, 200, { ok: true, room: rooms.transferHost(roomId, uname, body.username) });
                    }
                    if (action === 'start') {
                        const room = rooms.get(roomId);
                        if (!room) throw new Error('Phòng không tồn tại');
                        if (room.host !== uname) throw new Error('Chỉ trưởng phòng mới có thể bắt đầu trận đấu!');
                        const alreadyRunning = room.state === 'playing' && isRoomRunning?.(room.id);
                        room.state = 'playing';
                        if (!alreadyRunning) {
                            const { priorityWeapons, priorityChars } = collectMatchPriority(u, db);
                            await onSwitchMatch({ room, map: room.map, mode: room.mode, tdRule: room.tdRule, bots: room.bots, priorityWeapons, priorityChars });
                        }
                        return sendJson(res, 200, { ok: true, room, status: getStatus(room.id) });
                    }
                    if (action === 'join-game') {
                        const room = rooms.get(roomId);
                        if (!room) throw new Error('Phòng không tồn tại');
                        if (room.state !== 'playing') {
                            throw new Error('Trận đấu chưa bắt đầu! Hãy bấm Sẵn sàng và chờ trưởng phòng.');
                        }
                        const member = room.members.find(m => m.username === uname);
                        if (!member) throw new Error('Bạn không ở trong phòng này');
                        member.ready = true;
                        if (!isRoomRunning?.(room.id)) {
                            const { priorityWeapons, priorityChars } = collectMatchPriority(u, db);
                            await onSwitchMatch({ room, map: room.map, mode: room.mode, tdRule: room.tdRule, bots: room.bots, priorityWeapons, priorityChars });
                        }
                        return sendJson(res, 200, { ok: true, room, status: getStatus(room.id) });
                    }
                }
                if (pathname === '/api/match') {
                    const room = body?.roomId ? rooms.get(body.roomId) : null;
                    if (!room) throw new Error('Thiếu phòng hợp lệ để chuyển trận');
                    await onSwitchMatch({ ...body, room });
                    return sendJson(res, 200, { ok: true, ...getStatus(room.id) });
                }
                return sendJson(res, 404, { ok: false, error: 'Not found' });
            }
        } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message || 'Bad request' });
        }

        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405);
            res.end();
            return;
        }

        if (pathname === '/api/auth/me') {
            const u = db.getByToken(getToken(req));
            if (!u) return sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập' });
            return sendJson(res, 200, { ok: true, user: db.publicUser(u) });
        }

        if (pathname === '/api/status') {
            const roomId = url.searchParams.get('roomId') || '';
            return sendJson(res, 200, { ...getStatus(roomId), assets });
        }

        if (pathname === '/api/catalog') {
            return sendJson(res, 200, catalog);
        }

        if (pathname === '/api/channels') {
            return sendJson(res, 200, { channels: CHANNELS });
        }

        if (pathname === '/api/rooms') {
            const channelId = url.searchParams.get('channel') || '';
            return sendJson(res, 200, { rooms: rooms.list(channelId) });
        }

        const roomGetMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
        if (roomGetMatch) {
            const room = rooms.get(roomGetMatch[1]);
            if (!room) return sendJson(res, 404, { ok: false, error: 'Phòng không tồn tại' });
            return sendJson(res, 200, { ok: true, room });
        }

        if (pathname.startsWith('/api/map/')) {
            const name = pathname.slice('/api/map/'.length);
            if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) {
                res.writeHead(403); res.end(); return;
            }
            const file = path.resolve(mapsDir, name);
            if (!file.startsWith(mapsDir + path.sep)) { res.writeHead(403); res.end(); return; }
            sendFile(req, res, file, 'public, max-age=86400');
            return;
        }

        if (pathname === '/game/valve.zip') {
            sendFile(req, res, path.join(WEB_DIR, 'valve.zip'), 'no-store', assets?.version);
            return;
        }

        if (pathname.startsWith('/hand-tex/')) {
            const rel = pathname.slice('/hand-tex/'.length).replace(/^\/+/, '');
            const file = path.resolve(handDir, rel);
            if (!file.startsWith(handDir + path.sep)) { res.writeHead(403); res.end(); return; }
            sendFile(req, res, file, 'public, max-age=86400');
            return;
        }

        if (pathname.startsWith('/suic-ui/')) {
            const rel = pathname.slice('/suic-ui/'.length).replace(/^\/+/, '');
            const file = path.resolve(UI_CACHE_DIR, rel);
            if (!file.startsWith(UI_CACHE_DIR + path.sep)) { res.writeHead(403); res.end(); return; }
            sendFile(req, res, file, 'public, max-age=86400');
            return;
        }

        if (pathname.startsWith('/rez-ui/')) {
            const rel = pathname.slice('/rez-ui/'.length).replace(/^\/+/, '');
            const file = path.resolve(rezUiDir, rel);
            if (!file.startsWith(rezUiDir + path.sep)) { res.writeHead(403); res.end(); return; }
            sendFile(req, res, file, 'public, max-age=86400');
            return;
        }

        if (pathname.startsWith('/gpdata/')) {
            const rel = pathname.slice('/gpdata/'.length).replace(/^\/+/, '');
            const file = path.resolve(gpdataDir, rel);
            if (!file.startsWith(gpdataDir + path.sep)) { res.writeHead(403); res.end(); return; }
            sendFile(req, res, file, 'public, max-age=86400');
            return;
        }

        if (pathname.startsWith('/suic-sound/')) {
            const rel = pathname.slice('/suic-sound/'.length).replace(/^\/+/, '');
            let file = path.resolve(soundsDir, rel);
            if (!file.startsWith(soundsDir + path.sep)) { res.writeHead(403); res.end(); return; }
            if (!fs.existsSync(file)) {
                const roleMatch = rel.match(/^ROLE\/([^/]+)\/MSG\/(.+)$/i);
                if (roleMatch) {
                    const [, roleDir, rest] = roleMatch;
                    const tryRels = [
                        `ROLE/${roleDir}/MESSAGE/${rest}`,
                        `ROLE/WOMAN/MSG/${rest}`,
                        `ROLE/ENGLISH/MSG/${rest}`,
                    ];
                    for (const alt of tryRels) {
                        const cand = path.resolve(soundsDir, alt);
                        if (cand.startsWith(soundsDir + path.sep) && fs.existsSync(cand)) {
                            file = cand;
                            break;
                        }
                    }
                }
            }
            if (!fs.existsSync(file)) {
                file = path.resolve(csSoundsDir, rel);
                if (!file.startsWith(csSoundsDir + path.sep)) { res.writeHead(403); res.end(); return; }
            }
            sendFile(req, res, file, 'public, max-age=86400');
            return;
        }

        const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const file = path.resolve(DIST, rel);
        if (!file.startsWith(DIST + path.sep)) { res.writeHead(403); res.end(); return; }
        const immutable = rel.startsWith('assets/');
        sendFile(req, res, file, immutable ? 'public, max-age=31536000, immutable' : 'no-store, must-revalidate');
    };
}
