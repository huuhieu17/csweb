import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import { RUNTIME } from '../scripts/lib/config.mjs';

const DB_PATH = path.join(RUNTIME, 'db', 'users.json');

const RANKS = [
    { minExp: 0, name: 'Học Viên' },
    { minExp: 200, name: 'Binh Nhì' },
    { minExp: 600, name: 'Binh Nhất' },
    { minExp: 1400, name: 'Hạ Sĩ' },
    { minExp: 2600, name: 'Trung Sĩ' },
    { minExp: 4500, name: 'Thượng Sĩ' },
    { minExp: 8000, name: 'Thiếu Úy' },
    { minExp: 14000, name: 'Trung Úy' },
    { minExp: 22000, name: 'Đại Úy' },
    { minExp: 35000, name: 'Thiếu Tá' },
    { minExp: 55000, name: 'Đại Tá' },
    { minExp: 90000, name: 'Thiếu Tướng' },
    { minExp: 150000, name: 'Đại Tướng' },
];

function rankForExp(exp) {
    let cur = RANKS[0].name;
    for (const r of RANKS) {
        if (exp >= r.minExp) cur = r.name;
    }
    return cur;
}

function hashPass(password, salt = crypto.randomBytes(16).toString('hex')) {
    const hash = crypto.scryptSync(password, salt, 32).toString('hex');
    return `${salt}:${hash}`;
}

function verifyPass(password, stored) {
    const [salt, hash] = (stored || '').split(':');
    if (!salt || !hash) return false;
    const calc = crypto.scryptSync(password, salt, 32).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(calc, 'hex'));
}

function defaultProfile(username, catalog) {
    const findOrFirst = (list, prefer) =>
        list.find(w => w.id.toLowerCase() === prefer.toLowerCase())?.id || list[0]?.id || '';

    const defMain = findOrFirst(catalog.weapons.main, 'M4A1');
    const defAk = findOrFirst(catalog.weapons.main, 'AK47');
    const defAwm = findOrFirst(catalog.weapons.main, 'AWM');
    const defMinor = findOrFirst(catalog.weapons.minor, 'DEAGLE');
    const defNear = findOrFirst(catalog.weapons.near, 'KNIFE');
    const defThrow = findOrFirst(catalog.weapons.throw, 'HEGRENADE');

    const owned = [...new Set([defMain, defAk, defAwm, defMinor, defNear, defThrow].filter(Boolean))];
    return {
        username,
        displayName: username,
        gp: 150000,
        vcoin: 5000,
        exp: 250,
        kills: 0,
        deaths: 0,
        ownedWeapons: owned,
        treasureWeapons: [],
        ownedCharacters: ['SWAT', 'OMOH'],
        activeCharacter: 'SWAT',
        activeBag: 1,
        bags: {
            1: { main: defMain, minor: defMinor, near: defNear, throw: defThrow },
            2: { main: defAk, minor: '', near: '', throw: '' },
            3: { main: defAwm, minor: '', near: '', throw: '' },
            4: { main: '', minor: '', near: '', throw: '' },
            5: { main: '', minor: '', near: '', throw: '' },
            6: { main: '', minor: '', near: '', throw: '' },
            7: { main: '', minor: '', near: '', throw: '' },
        },
        roleBl: catalog.roles.find(r => r.team === 'BL')?.id || 'NEW_OMOH_BL',
        roleGr: catalog.roles.find(r => r.team === 'GR')?.id || 'NEW_SAS_GR',
        gachaPity: 0,
        onlineSeconds: 0,
        onlineSteps: 0,
        onlineMilestones: [],
        mobileLayout: null,
        createdAt: Date.now(),
    };
}

export class UserDatabase {
    constructor(catalog) {
        this.catalog = catalog;
        this.users = {};
        this.tokens = new Map(); // token -> username
        this.mongoClient = null;
        this.usersCol = null;
        this.sessionsCol = null;
        this.mongoReady = false;
        this.mongoUri = '';
        this.mongoDbName = 'cf_steve';
        this._mongoQueue = Promise.resolve();
        this.load();
    }

    dedupeUserBags(u) {
        if (!u?.bags) return false;
        let changed = false;
        const seen = new Set();
        const active = (u.activeBag >= 1 && u.activeBag <= 7) ? Number(u.activeBag) : 1;
        const order = [active, ...[1, 2, 3, 4, 5, 6, 7].filter(i => i !== active)];
        for (const idx of order) {
            const b = u.bags[idx];
            if (!b) continue;
            for (const k of ['main', 'minor', 'near', 'throw']) {
                const wid = (b[k] || '').trim();
                if (!wid) continue;
                const low = wid.toLowerCase();
                if (seen.has(low)) {
                    b[k] = '';
                    changed = true;
                } else {
                    seen.add(low);
                }
            }
        }
        return changed;
    }

    load() {
        try {
            if (fs.existsSync(DB_PATH)) {
                const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
                this.users = raw.users || {};
                let migrated = false;
                for (const u of Object.values(this.users)) {
                    if (this.dedupeUserBags(u)) migrated = true;
                }
                for (const [tok, uname] of Object.entries(raw.tokens || {})) {
                    if (this.users[uname]) this.tokens.set(tok, uname);
                }
                if (migrated) this.save();
            }
        } catch {
            this.users = {};
        }
    }

    async initMongo(cfg = {}) {
        const uri = String(process.env.MONGODB_URI || cfg.mongodbUri || 'mongodb://127.0.0.1:27017').trim();
        const dbName = String(process.env.MONGODB_DB || cfg.mongodbDb || 'cf_steve').trim() || 'cf_steve';
        this.mongoUri = uri;
        this.mongoDbName = dbName;
        if (!uri) return false;
        try {
            const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
            await client.connect();
            const db = client.db(dbName);
            this.mongoClient = client;
            this.usersCol = db.collection('users');
            this.sessionsCol = db.collection('sessions');
            this.mongoReady = true;

            const remoteUsers = await this.usersCol.find({}).toArray();
            const remoteSessions = await this.sessionsCol.find({}).toArray();
            const localBackupUsers = { ...this.users };
            const localBackupTokens = new Map(this.tokens);

            for (const doc of remoteUsers) {
                const key = String(doc._id || doc.username || '').toLowerCase();
                if (!key) continue;
                const { _id, ...profile } = doc;
                this.users[key] = profile;
            }
            for (const s of remoteSessions) {
                if (s._id && s.key && this.users[s.key]) {
                    this.tokens.set(String(s._id), String(s.key));
                }
            }

            let needsSeed = false;
            for (const [k, u] of Object.entries(localBackupUsers)) {
                if (!remoteUsers.some(d => String(d._id || '').toLowerCase() === k)) {
                    this.users[k] = u;
                    needsSeed = true;
                }
            }
            for (const [tok, k] of localBackupTokens.entries()) {
                if (this.users[k] && !this.tokens.has(tok)) {
                    this.tokens.set(tok, k);
                    needsSeed = true;
                }
            }
            for (const u of Object.values(this.users)) {
                if (this.dedupeUserBags(u)) needsSeed = true;
            }
            if (needsSeed || remoteUsers.length === 0) {
                await this._flushMongo(this._snapshotState());
            }
            console.log(`[db] MongoDB connected (${dbName}, ${Object.keys(this.users).length} users)`);
            return true;
        } catch (err) {
            this.mongoReady = false;
            this.mongoClient = null;
            this.usersCol = null;
            this.sessionsCol = null;
            console.warn(`[db] MongoDB chưa kết nối được (${uri}): ${err.message} — đang dùng fallback JSON (${DB_PATH}).`);
            return false;
        }
    }

    _snapshotState() {
        return {
            users: Object.entries(this.users).map(([key, profile]) => [key, structuredClone(profile)]),
            tokens: [...this.tokens.entries()],
        };
    }

    async _flushMongo(snap) {
        if (!this.mongoReady || !this.usersCol || !this.sessionsCol) return;
        if (snap.users.length) {
            await this.usersCol.bulkWrite(
                snap.users.map(([key, profile]) => ({
                    replaceOne: {
                        filter: { _id: key },
                        replacement: { _id: key, ...profile },
                        upsert: true,
                    },
                })),
                { ordered: false },
            );
        }
        if (snap.tokens.length) {
            await this.sessionsCol.bulkWrite(
                snap.tokens.map(([tok, key]) => ({
                    replaceOne: {
                        filter: { _id: tok },
                        replacement: { _id: tok, key, updatedAt: Date.now() },
                        upsert: true,
                    },
                })),
                { ordered: false },
            );
        }
    }

    save() {
        fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
        const tokens = Object.fromEntries(this.tokens.entries());
        fs.writeFileSync(DB_PATH, JSON.stringify({ users: this.users, tokens }, null, 2));
        if (this.mongoReady) {
            const snap = this._snapshotState();
            this._mongoQueue = this._mongoQueue
                .then(() => this._flushMongo(snap))
                .catch((err) => console.warn(`[db] MongoDB write error: ${err.message}`));
        }
    }

    async close() {
        try {
            await this._mongoQueue;
        } catch { /* ignore */ }
        if (this.mongoClient) {
            await this.mongoClient.close().catch(() => undefined);
            this.mongoClient = null;
            this.mongoReady = false;
        }
    }

    publicUser(u) {
        if (!u) return null;
        return {
            username: u.username,
            displayName: u.displayName,
            gp: u.gp,
            vcoin: u.vcoin,
            exp: u.exp,
            rank: rankForExp(u.exp),
            kills: u.kills,
            deaths: u.deaths,
            ownedWeapons: u.ownedWeapons,
            treasureWeapons: u.treasureWeapons,
            ownedCharacters: u.ownedCharacters || ['SWAT', 'OMOH'],
            activeCharacter: u.activeCharacter || 'SWAT',
            activeBag: u.activeBag,
            bags: u.bags,
            roleBl: u.roleBl,
            roleGr: u.roleGr,
            gachaPity: Math.max(0, Number(u.gachaPity || 0)),
            onlineSeconds: u.onlineSeconds || 0,
            mobileLayout: u.mobileLayout || null,
        };
    }

    setMobileLayout(token, layout) {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        if (!layout || typeof layout !== 'object') {
            u.mobileLayout = null;
            this.save();
            return this.publicUser(u);
        }
        const allowedKeys = new Set([
            'joystick', 'aim', 'fire', 'fireLeft', 'jump', 'crouch', 'reload', 'alt',
            'weapons', 'bag', 'score', 'chat', 'settings',
        ]);
        const clamp = (n, min, max, fallback) => {
            const v = Number(n);
            return Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v * 100) / 100)) : fallback;
        };
        const clean = {};
        for (const [k, raw] of Object.entries(layout)) {
            if (!allowedKeys.has(k) || !raw || typeof raw !== 'object') continue;
            clean[k] = {
                x: clamp(raw.x, 0, 94, 50),
                y: clamp(raw.y, 0, 92, 50),
                scale: clamp(raw.scale, 0.65, 1.6, 1),
                opacity: clamp(raw.opacity, 0.3, 1, 0.9),
                visible: raw.visible !== false,
            };
        }
        u.mobileLayout = Object.keys(clean).length ? clean : null;
        this.save();
        return this.publicUser(u);
    }

    register(usernameRaw, password) {
        const username = String(usernameRaw || '').trim();
        if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(username)) {
            throw new Error('Tên tài khoản 3-20 ký tự (chữ, số, _ . -)');
        }
        if (String(password || '').length < 4) {
            throw new Error('Mật khẩu tối thiểu 4 ký tự');
        }
        const key = username.toLowerCase();
        if (this.users[key]) {
            throw new Error('Tài khoản đã tồn tại');
        }
        const profile = defaultProfile(username, this.catalog);
        profile.passwordHash = hashPass(password);
        this.users[key] = profile;
        const token = crypto.randomBytes(24).toString('hex');
        this.tokens.set(token, key);
        this.save();
        return { token, user: this.publicUser(profile) };
    }

    login(usernameRaw, password) {
        const key = String(usernameRaw || '').trim().toLowerCase();
        const u = this.users[key];
        if (!u || !verifyPass(String(password || ''), u.passwordHash)) {
            throw new Error('Sai tài khoản hoặc mật khẩu');
        }
        const token = crypto.randomBytes(24).toString('hex');
        this.tokens.set(token, key);
        this.save();
        return { token, user: this.publicUser(u) };
    }

    getByToken(token) {
        const key = this.tokens.get(token);
        return key ? this.users[key] || null : null;
    }

    buyWeapon(token, weaponId, currency = 'gp') {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        const w = this.catalog.allWeapons.find(x => x.id.toLowerCase() === String(weaponId).toLowerCase());
        if (!w) throw new Error('Vũ khí không tồn tại');
        if (w.isHero || w.isCapsule) throw new Error('Súng VIP chỉ có thể nhận qua Quay Báu Vật (QCMM)!');
        if (u.ownedWeapons.includes(w.id)) throw new Error('Bạn đã sở hữu vũ khí này');

        if (currency === 'vcoin' || w.gpPrice === 0) {
            const cost = w.vcoinPrice || 880;
            if (u.vcoin < cost) throw new Error(`Không đủ Vcoin (cần ${cost} Vcoin)`);
            u.vcoin -= cost;
        } else {
            const cost = w.gpPrice;
            if (u.gp < cost) throw new Error(`Không đủ GP (cần ${cost} GP)`);
            u.gp -= cost;
        }
        u.ownedWeapons.push(w.id);
        this.save();
        return { user: this.publicUser(u), weapon: w };
    }

    buyCharacter(token, charId, currency = 'vcoin') {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        const ch = (this.catalog.characters || []).find(x => x.id.toLowerCase() === String(charId).toLowerCase());
        if (!ch) throw new Error('Nhân vật không tồn tại');
        if (!u.ownedCharacters) u.ownedCharacters = ['SWAT', 'OMOH'];
        if (u.ownedCharacters.includes(ch.id)) throw new Error('Bạn đã sở hữu nhân vật này');

        if (currency === 'gp' && ch.gpPrice > 0) {
            if (u.gp < ch.gpPrice) throw new Error(`Không đủ GP (cần ${ch.gpPrice} GP)`);
            u.gp -= ch.gpPrice;
        } else {
            const cost = ch.vcoinPrice || 500;
            if (u.vcoin < cost) throw new Error(`Không đủ Vcoin (cần ${cost} Vcoin)`);
            u.vcoin -= cost;
        }
        u.ownedCharacters.push(ch.id);
        u.activeCharacter = ch.id;
        this.save();
        return { user: this.publicUser(u), character: ch };
    }

    setActiveCharacter(token, charId) {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        if (!u.ownedCharacters) u.ownedCharacters = ['SWAT', 'OMOH'];
        const ch = (this.catalog.characters || []).find(x => x.id.toLowerCase() === String(charId).toLowerCase());
        if (!ch || !u.ownedCharacters.includes(ch.id)) throw new Error('Bạn chưa sở hữu nhân vật này');
        u.activeCharacter = ch.id;
        this.save();
        return this.publicUser(u);
    }

    spinGacha(token, capsuleId, count = 1) {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        const cap = this.catalog.capsules.find(c => c.id === capsuleId);
        if (!cap) throw new Error('Quả cầu may mắn không tồn tại');
        const spins = count === 5 ? 5 : 1;

        if (cap.vcoinCost) {
            const totalCost = cap.vcoinCost * spins;
            if (u.vcoin < totalCost) throw new Error(`Không đủ Vcoin (cần ${totalCost} Vcoin)`);
            u.vcoin -= totalCost;
        } else {
            const totalCost = (cap.gpCost || 10000) * spins;
            if (u.gp < totalCost) throw new Error(`Không đủ GP (cần ${totalCost} GP)`);
            u.gp -= totalCost;
        }

        const poolItems = cap.pool
            .map((pid) => {
                if (pid.startsWith('char:')) {
                    const cid = pid.slice(5);
                    const ch = (this.catalog.characters || []).find(c => c.id.toLowerCase() === cid.toLowerCase());
                    return ch ? { type: 'char', item: ch } : null;
                }
                const w = this.catalog.allWeapons.find(x => x.id.toLowerCase() === pid.toLowerCase());
                return w ? { type: 'weapon', item: w } : null;
            })
            .filter(Boolean);

        u.gachaPity = Math.max(0, Number(u.gachaPity || 0));
        const rewards = [];
        for (let i = 0; i < spins; i++) {
            const roll = Math.random();
            const isPity = u.gachaPity >= 9;
            // 32% chance per spin, or guaranteed at pity 10/10 (prefers unowned VIP item)
            if (poolItems.length && (isPity || roll < 0.32)) {
                const unowned = poolItems.filter((p) => {
                    if (p.type === 'char') return !(u.ownedCharacters || ['SWAT', 'OMOH']).includes(p.item.id);
                    return !u.ownedWeapons.includes(p.item.id);
                });
                const source = (isPity && unowned.length) ? unowned : poolItems;
                const picked = source[Math.floor(Math.random() * source.length)];
                u.gachaPity = 0;
                if (picked.type === 'char') {
                    const ch = picked.item;
                    if (!u.ownedCharacters) u.ownedCharacters = ['SWAT', 'OMOH'];
                    const isNew = !u.ownedCharacters.includes(ch.id);
                    if (isNew) u.ownedCharacters.push(ch.id);
                    else {
                        u.gp += 25000;
                        if (cap.vcoinCost) u.vcoin += 80;
                    }
                    rewards.push({
                        kind: 'character',
                        rare: true,
                        isNew,
                        pityHit: isPity,
                        character: ch,
                        label: isNew ? `${ch.name} (Vĩnh viễn)` : `${ch.name} (Trùng -> +25,000 GP${cap.vcoinCost ? ' & +80 Vcoin' : ''})`,
                    });
                } else {
                    const w = picked.item;
                    const isNew = !u.ownedWeapons.includes(w.id);
                    if (isNew) u.ownedWeapons.push(w.id);
                    if (!u.treasureWeapons.includes(w.id)) u.treasureWeapons.push(w.id);
                    if (!isNew) {
                        u.gp += 25000;
                        if (cap.vcoinCost) u.vcoin += 80;
                    }
                    rewards.push({
                        kind: 'weapon',
                        rare: true,
                        isNew,
                        pityHit: isPity,
                        weapon: w,
                        label: isNew ? `${w.name} (Vĩnh viễn)` : `${w.name} (Trùng -> +25,000 GP${cap.vcoinCost ? ' & +80 Vcoin' : ''})`,
                    });
                }
            } else {
                u.gachaPity += 1;
                const gpGain = cap.gpBonus + Math.floor(Math.random() * 4000);
                const vcoinGain = Math.random() < 0.2 ? 60 : 0;
                u.gp += gpGain;
                u.vcoin += vcoinGain;
                rewards.push({
                    kind: 'currency',
                    rare: false,
                    gp: gpGain,
                    vcoin: vcoinGain,
                    label: vcoinGain ? `+${gpGain.toLocaleString()} GP & +${vcoinGain} Vcoin` : `+${gpGain.toLocaleString()} GP`,
                });
            }
        }
        u.exp += spins * 25;
        this.save();
        return { user: this.publicUser(u), rewards, pity: u.gachaPity };
    }

    saveBag(token, bagNum, slots, activeBag) {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        const idx = Number(bagNum);
        if (!(idx >= 1 && idx <= 7)) throw new Error('Balo không hợp lệ (1-7)');
        const cur = u.bags[idx] || {};
        for (const k of ['main', 'minor', 'near', 'throw']) {
            if (!slots || !Object.prototype.hasOwnProperty.call(slots, k)) continue;
            const wid = String(slots[k] || '').trim();
            if (!wid) {
                cur[k] = '';
                continue;
            }
            if (!u.ownedWeapons.includes(wid)) throw new Error(`Bạn chưa sở hữu ${wid}`);
            // Enforce: 1 vũ khí chỉ có thể nằm ở 1 balo
            const low = wid.toLowerCase();
            for (let otherIdx = 1; otherIdx <= 7; otherIdx++) {
                if (otherIdx === idx) continue;
                const ob = u.bags[otherIdx];
                if (!ob) continue;
                for (const ok of ['main', 'minor', 'near', 'throw']) {
                    if ((ob[ok] || '').toLowerCase() === low) {
                        ob[ok] = '';
                    }
                }
            }
            cur[k] = wid;
        }
        u.bags[idx] = cur;
        if (activeBag >= 1 && activeBag <= 7) u.activeBag = Number(activeBag);
        this.save();
        return this.publicUser(u);
    }

    setActiveBag(token, bagNum) {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        const idx = Number(bagNum);
        if (idx >= 1 && idx <= 7) u.activeBag = idx;
        this.save();
        return this.publicUser(u);
    }

    rewardMatchAction(displayName, { kill = false, death = false }) {
        const key = Object.keys(this.users).find(k => this.users[k].displayName.toLowerCase() === String(displayName || '').toLowerCase());
        if (!key) return;
        const u = this.users[key];
        if (kill) {
            u.kills += 1;
            u.exp += 20;
            u.gp += 150;
        }
        if (death) u.deaths += 1;
        this.save();
    }

    rewardMatchEnd(displayName, { won = false, kills = 0, deaths = 0 } = {}) {
        const key = Object.keys(this.users).find(k => this.users[k].displayName.toLowerCase() === String(displayName || '').toLowerCase());
        const kCount = Math.max(0, Number(kills) || 0);
        const dCount = Math.max(0, Number(deaths) || 0);
        const gpGain = (won ? 400 : 180) + kCount * 85;
        const expGain = (won ? 150 : 70) + kCount * 25;
        if (!key) {
            return {
                won,
                kills: kCount,
                deaths: dCount,
                gpGain,
                expGain,
                totalGp: gpGain,
                totalExp: expGain,
                oldRank: 'Học Viên',
                newRank: 'Học Viên',
                leveledUp: false,
            };
        }
        const u = this.users[key];
        const oldRank = rankForExp(u.exp);
        u.gp += gpGain;
        u.exp += expGain;
        const newRank = rankForExp(u.exp);
        this.save();
        return {
            won,
            kills: kCount,
            deaths: dCount,
            gpGain,
            expGain,
            totalGp: u.gp,
            totalExp: u.exp,
            oldRank,
            newRank,
            leveledUp: newRank !== oldRank,
        };
    }

    heartbeatOnline(token) {
        const u = this.getByToken(token);
        if (!u) throw new Error('Chưa đăng nhập');
        const now = Date.now();
        const delta = u.lastOnlinePingAt
            ? Math.min(60, Math.max(5, Math.round((now - u.lastOnlinePingAt) / 1000)))
            : 15;
        u.lastOnlinePingAt = now;
        u.onlineSeconds = (u.onlineSeconds || 0) + delta;

        const STEP_SEC = 180;
        const nextStep = Math.floor(u.onlineSeconds / STEP_SEC);
        let gpGain = 0;
        let vcoinGain = 0;
        let expGain = 0;
        const reasons = [];

        if (nextStep > (u.onlineSteps || 0)) {
            const diff = nextStep - (u.onlineSteps || 0);
            u.onlineSteps = nextStep;
            gpGain += diff * 1500;
            vcoinGain += diff * 25;
            expGain += diff * 40;
            reasons.push(`Tích lũy ${Math.floor(u.onlineSeconds / 60)}p`);
        }

        if (!Array.isArray(u.onlineMilestones)) u.onlineMilestones = [];
        const milestones = [
            { sec: 300, gp: 5000, vcoin: 50, exp: 100, label: 'Mốc 5 phút' },
            { sec: 900, gp: 15000, vcoin: 150, exp: 250, label: 'Mốc 15 phút' },
            { sec: 1800, gp: 35000, vcoin: 350, exp: 500, label: 'Mốc 30 phút' },
            { sec: 3600, gp: 80000, vcoin: 800, exp: 1000, label: 'Mốc 60 phút' },
        ];
        for (const m of milestones) {
            if (u.onlineSeconds >= m.sec && !u.onlineMilestones.includes(m.sec)) {
                u.onlineMilestones.push(m.sec);
                gpGain += m.gp;
                vcoinGain += m.vcoin;
                expGain += m.exp;
                reasons.push(m.label);
            }
        }

        if (gpGain > 0 || vcoinGain > 0 || expGain > 0) {
            u.gp += gpGain;
            u.vcoin += vcoinGain;
            u.exp += expGain;
        }
        this.save();

        return {
            user: this.publicUser(u),
            granted: (gpGain > 0 || vcoinGain > 0)
                ? { gp: gpGain, vcoin: vcoinGain, exp: expGain, reason: reasons.join(' + ') }
                : null,
            nextRewardInSec: STEP_SEC - (u.onlineSeconds % STEP_SEC),
        };
    }
}
