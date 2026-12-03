export const CHANNELS = [
    { id: 'ch1', name: 'Tự Do 01', badge: 'ĐÔNG' },
    { id: 'ch2', name: 'Tự Do 02', badge: 'NHIỀU' },
    { id: 'ch3', name: 'Tân Binh 01', badge: 'TỐT' },
    { id: 'ch4', name: 'Trung Cấp 01', badge: 'TỐT' },
    { id: 'ch5', name: 'Cao Cấp 01', badge: 'TỐT' },
    { id: 'ch6', name: 'Siêu Cấp 01', badge: 'TỐT' },
];

const BOT_NAMES = [
    'Ghost_VN', 'Sniper_Pro', 'Rifle_King', 'Viper_BL', 'Eagle_GR',
    'Shadow_CF', 'Hunter_99', 'Ace_Shooter', 'Ranger_X', 'Flash_VN',
    'Blade_Master', 'Steel_Fox', 'Dragon_BL', 'Hawk_GR', 'Titan_CF',
    'Nova_VN', 'Zero_Killer', 'Storm_CF', 'Cobra_VN', 'Apex_Bot',
];

const TD_RULES = new Set(['kill_40', 'kill_80', 'kill_120', 'time_5', 'time_10']);
export function normalizeTdRule(v) {
    const s = String(v || '').trim();
    return TD_RULES.has(s) ? s : 'kill_40';
}

export class RoomManager {
    constructor(catalog = null) {
        this.catalog = catalog;
        this.nextRoomNum = 1;
        this.nextBotSeq = 1;
        this.rooms = new Map();
        this.activeRoomId = '';
    }

    _nextBotName(room) {
        const used = new Set((room.botList || []).map(b => b.name.toLowerCase()));
        const free = BOT_NAMES.find(n => !used.has(n.toLowerCase()));
        if (free) return free;
        let idx = 1;
        while (used.has(`bot_${idx}`)) idx++;
        return `Bot_${idx}`;
    }

    _syncBotList(room, targetCount) {
        const target = Math.max(0, Math.min(20, Math.floor(Number(targetCount) || 0)));
        if (!Array.isArray(room.botList)) room.botList = [];
        while (room.botList.length < target) {
            const blTotal = room.members.filter(m => m.team === 1).length + room.botList.filter(b => b.team === 1).length;
            const grTotal = room.members.filter(m => m.team === 2).length + room.botList.filter(b => b.team === 2).length;
            const team = blTotal <= grTotal ? 1 : 2;
            room.botList.push({
                id: `b${this.nextBotSeq++}`,
                name: this._nextBotName(room),
                team,
            });
        }
        if (room.botList.length > target) {
            room.botList.length = target;
        }
        room.bots = room.botList.length;
    }

    _assertHost(room, actorName) {
        if (!room) throw new Error('Phòng không tồn tại');
        if (!actorName || room.host !== actorName) {
            throw new Error('Chỉ trưởng phòng mới có quyền thực hiện thao tác này!');
        }
    }

    mapsForMode(modeId) {
        const maps = this.catalog?.maps || [];
        const matched = maps.filter(m => !Array.isArray(m.modes) || m.modes.includes(modeId));
        return matched.length ? matched : maps;
    }

    defaultMapForMode(modeId) {
        const valid = this.mapsForMode(modeId);
        const modeInfo = this.catalog?.modes?.find(m => m.id === modeId);
        if (modeInfo?.defaultMap && valid.some(m => m.id === modeInfo.defaultMap)) {
            return modeInfo.defaultMap;
        }
        return valid[0]?.id || '#cf_blacktown';
    }

    validateModeAndMap(mode, map, { strictMap = true } = {}) {
        const validMode = this.catalog?.modes?.some(m => m.id === mode)
            ? mode
            : (this.catalog?.modes?.[0]?.id || 'td');
        const validMaps = this.mapsForMode(validMode);
        if (!map) return { mode: validMode, map: this.defaultMapForMode(validMode) };
        const matched = validMaps.find(m => m.id.toLowerCase() === String(map).toLowerCase());
        if (matched) return { mode: validMode, map: matched.id };
        if (strictMap && validMaps.length > 0) {
            throw new Error(`Bản đồ ${map} không thuộc chế độ ${validMode}`);
        }
        return { mode: validMode, map: this.defaultMapForMode(validMode) };
    }

    list(channelId) {
        return [...this.rooms.values()]
            .filter(r => !channelId || r.channelId === channelId)
            .map(r => ({ ...r, playerCount: r.members.length }));
    }

    get(id) {
        return this.rooms.get(id) || null;
    }

    create({ channelId, name, host, mode, map, maxPlayers, bots, tdRule }) {
        const num = this.nextRoomNum++;
        const id = `r${num}`;
        const ch = CHANNELS.find(c => c.id === channelId) || CHANNELS[0];
        const resolved = this.validateModeAndMap(mode || 'td', map, { strictMap: true });
        const room = {
            id,
            num,
            channelId: ch.id,
            name: String(name || `Phòng CF Steve #${num}`).slice(0, 42),
            host: host || 'Chiến Binh',
            mode: resolved.mode,
            tdRule: normalizeTdRule(tdRule),
            map: resolved.map,
            maxPlayers: Math.max(2, Math.min(16, Number(maxPlayers || 16))),
            bots: Math.max(0, Math.min(20, Number(bots ?? 6))),
            botList: [],
            state: 'waiting',
            members: [{ username: host, team: 1, ready: true, isHost: true }],
        };
        this._syncBotList(room, room.bots);
        this.rooms.set(id, room);
        return room;
    }

    join(roomId, username, preferredTeam = 1) {
        const room = this.rooms.get(roomId);
        if (!room) throw new Error('Phòng không tồn tại');
        this.leaveAll(username, roomId);
        const blCount = room.members.filter(m => m.team === 1).length;
        const grCount = room.members.filter(m => m.team === 2).length;
        const team = preferredTeam === 1 || preferredTeam === 2 ? preferredTeam : (blCount <= grCount ? 1 : 2);
        const isHost = room.host === username;
        room.members.push({ username, team, ready: isHost, isHost });
        return room;
    }

    leave(roomId, username) {
        const room = this.rooms.get(roomId);
        if (!room) return null;
        room.members = room.members.filter(m => m.username !== username);
        if (room.members.length === 0) {
            this.rooms.delete(room.id);
            if (this.activeRoomId === room.id) this.activeRoomId = '';
            return null;
        }
        if (room.host === username) {
            room.host = room.members[0].username;
            room.members[0].isHost = true;
            room.members[0].ready = true;
        }
        return room;
    }

    leaveAll(username, exceptRoomId = null) {
        if (!username) return;
        for (const r of [...this.rooms.values()]) {
            if (r.id === exceptRoomId) continue;
            if (r.members.some(m => m.username === username)) {
                this.leave(r.id, username);
            }
        }
    }

    setTeam(roomId, username, team) {
        const room = this.rooms.get(roomId);
        if (!room) throw new Error('Phòng không tồn tại');
        const m = room.members.find(x => x.username === username);
        if (m) m.team = team === 2 ? 2 : 1;
        return room;
    }

    updateSettings(roomId, { mode, map, bots, name, tdRule }, actorName) {
        const room = this.rooms.get(roomId);
        this._assertHost(room, actorName);
        const nextMode = mode || room.mode;
        const resolved = this.validateModeAndMap(
            nextMode,
            map || room.map,
            { strictMap: Boolean(map) },
        );
        room.mode = resolved.mode;
        room.map = resolved.map;
        if (tdRule) room.tdRule = normalizeTdRule(tdRule);
        if (typeof bots === 'number' && !Number.isNaN(bots)) {
            this._syncBotList(room, bots);
        }
        if (name) room.name = String(name).slice(0, 42);
        return room;
    }

    addBot(roomId, actorName, team) {
        const room = this.rooms.get(roomId);
        this._assertHost(room, actorName);
        if ((room.botList?.length || 0) >= 20) {
            throw new Error('Đã đạt giới hạn tối đa 20 Bot trong phòng');
        }
        if (!Array.isArray(room.botList)) room.botList = [];
        const blTotal = room.members.filter(m => m.team === 1).length + room.botList.filter(b => b.team === 1).length;
        const grTotal = room.members.filter(m => m.team === 2).length + room.botList.filter(b => b.team === 2).length;
        const pickTeam = team === 1 || team === 2 ? team : (blTotal <= grTotal ? 1 : 2);
        room.botList.push({
            id: `b${this.nextBotSeq++}`,
            name: this._nextBotName(room),
            team: pickTeam,
        });
        room.bots = room.botList.length;
        return room;
    }

    kickBot(roomId, actorName, botId) {
        const room = this.rooms.get(roomId);
        this._assertHost(room, actorName);
        if (!Array.isArray(room.botList)) room.botList = [];
        const before = room.botList.length;
        room.botList = room.botList.filter(b => b.id !== botId);
        if (room.botList.length === before) {
            throw new Error('Không tìm thấy Bot cần kick');
        }
        room.bots = room.botList.length;
        return room;
    }

    kickPlayer(roomId, actorName, targetUsername) {
        const room = this.rooms.get(roomId);
        this._assertHost(room, actorName);
        if (!targetUsername || targetUsername === actorName) {
            throw new Error('Không thể tự kick trưởng phòng');
        }
        const exists = room.members.some(m => m.username === targetUsername);
        if (!exists) throw new Error('Người chơi không ở trong phòng');
        room.members = room.members.filter(m => m.username !== targetUsername);
        return room;
    }

    transferHost(roomId, actorName, targetUsername) {
        const room = this.rooms.get(roomId);
        this._assertHost(room, actorName);
        const target = room.members.find(m => m.username === targetUsername);
        if (!target) throw new Error('Người chơi không ở trong phòng');
        room.host = target.username;
        for (const m of room.members) {
            m.isHost = m.username === room.host;
            if (m.isHost) m.ready = true;
        }
        return room;
    }

    toggleReady(roomId, username, ready) {
        const room = this.rooms.get(roomId);
        if (!room) throw new Error('Phòng không tồn tại');
        const m = room.members.find(x => x.username === username);
        if (!m) throw new Error('Bạn không ở trong phòng này');
        m.ready = m.isHost ? true : (typeof ready === 'boolean' ? ready : !m.ready);
        return room;
    }
}
