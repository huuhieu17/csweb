import { WebSocketServer } from 'ws';

// Weapon ID -> CS 1.6 standard name & CrossFire HUD fallback label
const WEAPON_NAMES = {
    1: 'P228', 3: 'SCOUT', 4: 'HE GRENADE', 5: 'XM1014', 6: 'C4',
    7: 'MAC-10', 8: 'AUG', 9: 'SMOKE', 10: 'DUAL ELITES', 11: 'FIVE-SEVEN',
    12: 'UMP45', 13: 'SG550', 14: 'GALIL', 15: 'FAMAS', 16: 'USP',
    17: 'GLOCK-18', 18: 'AWP', 19: 'MP5', 20: 'M249', 21: 'M3',
    22: 'M4A1', 23: 'TMP', 24: 'G3SG1', 25: 'FLASHBANG', 26: 'DESERT EAGLE',
    27: 'SG552', 28: 'AK-47', 29: 'KNIFE', 30: 'P90',
};

export class HudRelay {
    constructor(game, db = null, rooms = null, roomId = '', { onRoomEmpty = null } = {}) {
        this.game = game;
        this.db = db;
        this.rooms = rooms;
        this.roomId = roomId;
        this.onRoomEmpty = onRoomEmpty;
        this.wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
        this.clients = new Set(); // { ws, webid, uid }
        this.players = new Map(); // uid -> { uid, name, team, frags, deaths, bot }
        this.teamScore = { BL: 0, GR: 0 };
        this.roundTime = 0;
        this.roundTimeAt = Date.now();
        this.lastMH = [];

        game.on('webhud', (line) => this.handleLine(line));
        game.on('map', (map) => {
            this.players.clear();
            this.teamScore = { BL: 0, GR: 0 };
            this.broadcast({ type: 'map', map, mode: game.mode });
        });
    }

    handleUpgrade(req, socket, head) {
        const url = new URL(req.url, 'http://localhost');
        const webid = (url.searchParams.get('webid') || '').slice(0, 48);
        const userName = (url.searchParams.get('user') || '').slice(0, 40);
        this.wss.handleUpgrade(req, socket, head, (ws) => {
            const client = { ws, webid, uid: 0, name: userName };
            this.clients.add(client);
            this.send(ws, {
                type: 'init',
                map: this.game.map,
                mode: this.game.mode,
                tdRule: this.game.tdRule,
                teamScore: this.teamScore,
                roundTime: this.roundTime,
                roundTimeAt: this.roundTimeAt,
                players: [...this.players.values()],
            });
            ws.on('message', (raw) => {
                try {
                    const msg = JSON.parse(String(raw || ''));
                    if (msg?.type === 'chat') {
                        const text = String(msg.text || '').replace(/[\r\n]/g, ' ').trim().slice(0, 120);
                        if (!text) return;
                        const scope = msg.scope === 'team' ? 'team' : 'all';
                        const p = this.players.get(client.uid) || [...this.players.values()].find(x => x.name === client.name);
                        const teamRaw = p?.team || 'UNASSIGNED';
                        const team = teamRaw === 'TERRORIST' ? 'BL' : (teamRaw === 'CT' ? 'GR' : 'SPEC');
                        const sender = p?.name || client.name || 'Chiến Binh';
                        this.emitChat({ sender, team, teamRaw, scope, text });
                    }
                } catch { /* ignore */ }
            });
            const onLeave = () => {
                this.clients.delete(client);
                if (client.name) {
                    const stillHere = [...this.clients].some(c => c.name === client.name);
                    if (!stillHere) {
                        if (this.roomId) this.rooms?.leave(this.roomId, client.name);
                        else this.rooms?.leaveAll(client.name);
                        const safe = client.name.replace(/["\r\n;]/g, '');
                        if (safe) this.game.command(`kick "${safe}"`).catch(() => undefined);
                    }
                }
                if (this.clients.size === 0) {
                    this.onRoomEmpty?.(this.roomId);
                }
            };
            ws.on('close', onLeave);
            ws.on('error', onLeave);
        });
    }

    send(ws, obj) {
        if (ws.readyState === 1) ws.send(JSON.stringify(obj));
    }

    closeAll() {
        for (const c of [...this.clients]) {
            try { c.ws.close(1000, 'room stopped'); } catch { /* ignore */ }
        }
        this.clients.clear();
    }

    broadcast(obj) {
        const raw = JSON.stringify(obj);
        for (const c of this.clients) {
            if (c.ws.readyState === 1) c.ws.send(raw);
        }
    }

    sendToUid(uid, obj) {
        if (!uid) {
            this.broadcast(obj);
            return;
        }
        const raw = JSON.stringify(obj);
        for (const c of this.clients) {
            if (c.uid === uid && c.ws.readyState === 1) c.ws.send(raw);
        }
    }

    emitChat({ sender, team, teamRaw, scope, text }) {
        const payload = { type: 'chat', sender, team, scope, text, ts: Date.now() };
        if (scope !== 'team' || (teamRaw !== 'TERRORIST' && teamRaw !== 'CT')) {
            this.broadcast(payload);
            return;
        }
        const raw = JSON.stringify(payload);
        for (const c of this.clients) {
            if (c.ws.readyState !== 1) continue;
            const p = this.players.get(c.uid) || [...this.players.values()].find(x => x.name === c.name);
            if (!p || p.team === teamRaw) c.ws.send(raw);
        }
    }

    handleLine(line) {
        const parts = line.split('|');
        const tag = parts[0];

        if (tag === 'HELLO') {
            const uid = Number(parts[1]);
            const webid = parts[2] || '';
            const name = parts[3] || '';
            if (webid) {
                for (const c of this.clients) {
                    if (c.webid === webid) {
                        c.uid = uid;
                        this.send(c.ws, { type: 'uid', uid, name });
                    }
                }
            }
            const cur = this.players.get(uid) || { uid, name, team: 'UNASSIGNED', frags: 0, deaths: 0, bot: false };
            cur.name = name;
            this.players.set(uid, cur);
            this.broadcast({ type: 'players', players: [...this.players.values()] });
            return;
        }

        if (tag === 'NEWROUND') {
            this.broadcast({ type: 'newround' });
            return;
        }

        if (tag === 'TSCORE') {
            const team = parts[1];
            const score = Number(parts[2] || 0);
            if (team === 'TERRORIST') this.teamScore.BL = score;
            else if (team === 'CT') this.teamScore.GR = score;
            this.broadcast({ type: 'teamScore', ...this.teamScore });
            return;
        }

        if (tag === 'RTIME') {
            const sec = Number(parts[2] || 0);
            this.roundTime = sec;
            this.roundTimeAt = Date.now();
            this.broadcast({ type: 'roundTime', seconds: sec, at: this.roundTimeAt });
            return;
        }

        if (tag === 'HP') {
            this.sendToUid(Number(parts[1]), { type: 'hp', hp: Number(parts[2] || 0) });
            return;
        }

        if (tag === 'AP') {
            this.sendToUid(Number(parts[1]), { type: 'ap', ap: Number(parts[2] || 0) });
            return;
        }

        if (tag === 'RADAR') {
            const uid = Number(parts[1]);
            const [x = 0, y = 0, yaw = 0] = (parts[2] || '').split(',').map(Number);
            const rawItems = (parts[3] || '').trim();
            const items = rawItems ? rawItems.split(';').filter(Boolean).map((entry) => {
                const [pUid, alive, role, px, py, c4] = entry.split(':').map(Number);
                return { uid: pUid, alive: Boolean(alive), role: role || 0, x: px || 0, y: py || 0, c4: Boolean(c4) };
            }) : [];
            this.sendToUid(uid, { type: 'radar', x, y, yaw, items });
            return;
        }

        if (tag === 'WPN') {
            const uid = Number(parts[1]);
            const id = Number(parts[2] || 0);
            const clip = Number(parts[3] || 0);
            this.sendToUid(uid, {
                type: 'weapon',
                id,
                name: WEAPON_NAMES[id] || `WPN_${id}`,
                clip,
            });
            return;
        }

        if (tag === 'AMMO') {
            this.sendToUid(Number(parts[1]), {
                type: 'ammo',
                ammoId: Number(parts[2] || 0),
                amount: Number(parts[3] || 0),
            });
            return;
        }

        if (tag === 'BAR') {
            this.sendToUid(Number(parts[1]), { type: 'bar', duration: Number(parts[2] || 0) });
            return;
        }

        if (tag === 'CHAT') {
            const teamNum = Number(parts[2] || 0);
            const scope = parts[3] === 'team' ? 'team' : 'all';
            const sender = parts[4] || 'Chiến Binh';
            const text = parts.slice(5).join('|').trim().slice(0, 120);
            if (!text) return;
            const teamRaw = teamNum === 1 ? 'TERRORIST' : (teamNum === 2 ? 'CT' : 'UNASSIGNED');
            const team = teamNum === 1 ? 'BL' : (teamNum === 2 ? 'GR' : 'SPEC');
            this.emitChat({ sender, team, teamRaw, scope, text });
            return;
        }

        if (tag === 'TEAM') {
            const uid = Number(parts[1]);
            const team = parts[2] || 'UNASSIGNED';
            const name = parts[3] || '';
            const bot = parts[4] === '1';
            const cur = this.players.get(uid) || { uid, name, team, frags: 0, deaths: 0, bot };
            cur.team = team;
            cur.name = name || cur.name;
            cur.bot = bot;
            this.players.set(uid, cur);
            this.broadcast({ type: 'players', players: [...this.players.values()] });
            return;
        }

        if (tag === 'SCORE') {
            const uid = Number(parts[1]);
            const frags = Number(parts[2] || 0);
            const deaths = Number(parts[3] || 0);
            const teamNum = Number(parts[4] || 0);
            const cur = this.players.get(uid) || {
                uid,
                name: `Player ${uid}`,
                team: teamNum === 1 ? 'TERRORIST' : teamNum === 2 ? 'CT' : 'SPECTATOR',
                frags,
                deaths,
                bot: false,
            };
            cur.frags = frags;
            cur.deaths = deaths;
            if (teamNum === 1) cur.team = 'TERRORIST';
            else if (teamNum === 2) cur.team = 'CT';
            this.players.set(uid, cur);
            this.broadcast({ type: 'players', players: [...this.players.values()] });
            return;
        }

        if (tag === 'CFMODE') {
            const mode = parts[1] || this.game.mode;
            const event = parts[2] || '';
            const arg1 = parts[3] || '';
            const arg2 = parts[4] || '';
            const arg3 = parts[5] || '';
            if (event === 'roundscore') {
                this.teamScore.BL = Number(arg1 || 0);
                this.teamScore.GR = Number(arg2 || 0);
                this.broadcast({ type: 'teamScore', ...this.teamScore });
            }
            if (event === 'matchend') {
                const winTeam = arg1 || 'GR';
                const score1 = Number(arg2 || this.teamScore.BL || 0);
                const score2 = Number(arg3 || this.teamScore.GR || 0);
                const sorted = [...this.players.values()].sort((a, b) => (b.frags - a.frags) || (a.deaths - b.deaths));
                const winIsBl = winTeam === 'BL' || winTeam === 'ZOMBIE';
                for (const c of this.clients) {
                    const me = this.players.get(c.uid) || sorted.find(p => p.name === c.name);
                    const myTeamIsBl = me ? me.team === 'TERRORIST' : false;
                    const won = winTeam === 'HUMAN' ? true : (me ? (winIsBl ? myTeamIsBl : !myTeamIsBl) : false);
                    const reward = this.db?.rewardMatchEnd(c.name || me?.name || '', {
                        won,
                        kills: me?.frags || 0,
                        deaths: me?.deaths || 0,
                        mode,
                    }) || null;
                    this.send(c.ws, {
                        type: 'matchend',
                        mode,
                        winTeam,
                        score1,
                        score2,
                        players: sorted,
                        reward,
                    });
                }
                return;
            }
            this.broadcast({
                type: 'cfmode',
                mode,
                event,
                arg1,
                arg2,
            });
            return;
        }

        if (tag === 'ZSTATS') {
            this.broadcast({
                type: 'zstats',
                total: Number(parts[1] || 0),
                zombies: Number(parts[2] || 0),
                humans: Number(parts[3] || 0),
                heroes: Number(parts[4] || 0),
                heroMax: Number(parts[5] || 1),
                infectPct: Number(parts[6] || 0),
                heroUnlocked: parts[7] === '1',
            });
            return;
        }

        if (tag === 'ZSENSE') {
            const uid = Number(parts[1] || 0);
            const [pitch, yaw] = (parts[2] || '0,0').split(',').map(Number);
            const eye = (parts[3] || '0,0,0').split(',').map(Number);
            const rawTargets = parts[4] ? parts[4].split(';').filter(Boolean) : [];
            const targets = rawTargets.map((tok) => {
                const [tid, isH, posStr, ...rest] = tok.split(':');
                const [x, y, z] = (posStr || '0,0,0').split(',').map(Number);
                return {
                    uid: Number(tid || 0),
                    isHero: isH === '1',
                    x: x || 0,
                    y: y || 0,
                    z: z || 0,
                    name: rest.join(':') || '',
                };
            });
            this.sendToUid(uid, { type: 'zsense', pitch: pitch || 0, yaw: yaw || 0, eye, targets });
            return;
        }

        if (tag === 'ZSKILL') {
            const uid = Number(parts[1] || 0);
            this.sendToUid(uid, {
                type: 'zskill',
                state: parts[2] || 'ready',
                seconds: Number(parts[3] || 0),
                kind: parts[4] || 'ZOM',
            });
            return;
        }

        if (tag === 'CFWPN') {
            const uid = Number(parts[1] || 0);
            this.sendToUid(uid, {
                type: 'cfweapon',
                weaponId: parts[2] || '',
                name: parts[3] || '',
                slot: Number(parts[4] || 1),
            });
            return;
        }

        if (tag === 'ROLEVOICE') {
            this.sendToUid(Number(parts[1] || 0), {
                type: 'rolevoice',
                kind: parts[2] || 'hurt',
                dmg: Number(parts[3] || 0),
            });
            return;
        }

        if (tag === 'GRETHROW') {
            this.sendToUid(Number(parts[1] || 0), {
                type: 'grethrow',
                wId: Number(parts[2] || 4),
                team: Number(parts[3] || 2),
            });
            return;
        }

        if (tag === 'RESPAWN') {
            this.sendToUid(Number(parts[1] || 0), {
                type: 'respawn',
                seconds: Number(parts[2] || 3.5),
            });
            return;
        }

        if (tag === 'DEATH') {
            const payload = {
                type: 'death',
                killerId: Number(parts[1] || 0),
                killerName: parts[2] || '',
                killerTeam: Number(parts[3] || 0),
                victimId: Number(parts[4] || 0),
                victimName: parts[5] || '',
                victimTeam: Number(parts[6] || 0),
                headshot: parts[7] === '1',
                weapon: parts[8] || '',
            };
            if (this.db) {
                if (payload.killerName && payload.killerId !== payload.victimId) {
                    this.db.rewardMatchAction(payload.killerName, { kill: true });
                }
                if (payload.victimName) {
                    this.db.rewardMatchAction(payload.victimName, { death: true });
                }
            }
            this.broadcast(payload);
            return;
        }

        if (tag === 'MH') {
            const uid = Number(parts[1] || 0);
            const args = parts.slice(3).map((token) => {
                if (token.startsWith('s:')) return token.slice(2);
                if (token.startsWith('f:')) return Number(token.slice(2));
                if (token.startsWith('i:')) return Number(token.slice(2));
                return token;
            });
            const event = { type: 'metahook', uid, args };
            if (this.lastMH.length > 30) this.lastMH.shift();
            this.lastMH.push(event);
            this.sendToUid(uid, event);
        }
    }
}
