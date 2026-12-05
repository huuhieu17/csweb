import fs from 'node:fs';
import path from 'node:path';
import { UI_CACHE_DIR } from '../scripts/lib/config.mjs';

function parseIniSections(filePath) {
    if (!fs.existsSync(filePath)) return [];
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    const sections = [];
    let current = null;
    for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('//') || line.startsWith(';')) continue;
        const sec = line.match(/^\[(.+)\]$/);
        if (sec) {
            current = { id: sec[1].trim(), props: {} };
            sections.push(current);
            continue;
        }
        const eq = line.indexOf('=');
        if (current && eq > 0) {
            current.props[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
        }
    }
    return sections;
}

const MODE_LABELS = {
    td: { name: 'Đấu Đội (Team Deathmatch)', amxx: 'ck_mod_td.amxx', defaultMap: '#TD_yunshuchuan-b' },
    bp: { name: 'Đặt Bom C4 (Search & Destroy)', amxx: 'ck_mod_bp.amxx', defaultMap: '#cf_blacktown' },
    ghost: { name: 'Chế Độ Ghost (Ghost Mode)', amxx: 'ck_mod_ghost.amxx', defaultMap: '#cf_satellite' },
    TERMINATOR: { name: 'Zombie V4 (Kẻ Hủy Diệt)', amxx: 'ck_mod_nano.amxx', defaultMap: '#NanoBar' },
    nano_d: { name: 'Hero vs Zombie (Chúa Quỷ)', amxx: 'ck_mod_nano_d.amxx', defaultMap: '#NanoResort' },
};

const MAP_META = {
    '#td_yunshuchuan-b': { label: 'Tàu Chở Hàng', modes: ['td'] },
    '#ship2015': { label: 'Tàu Chở Hàng 2015', modes: ['td'] },
    '#td_xiaoxinggongchang': { label: 'Nhà Máy TD', modes: ['td'] },
    '#td_jinzita': { label: 'Kim Tự Tháp TD', modes: ['td'] },
    '#tdkhuchohiemnguy': { label: 'Khu Chợ Hiểm Nguy', modes: ['td'] },
    '#td_kill': { label: 'Sân Đấu TD', modes: ['td'] },
    '#alaska': { label: 'Alaska', modes: ['td'] },
    '#cf_victory': { label: 'Quảng Trường Chiến Thắng', modes: ['td'] },
    '#cf_toycastle': { label: 'Lâu Đài Đồ Chơi', modes: ['td'] },
    '#jjc': { label: 'Đấu Trường Cổ Đại', modes: ['td'] },
    '#awp_lego_bricks': { label: 'Lego Sniper', modes: ['td'] },
    '#aquaria': { label: 'Thủy Cung Aquaria', modes: ['td'] },
    'thuycung': { label: 'Thủy Cung', modes: ['td'] },
    '#bottle_dust2_ren': { label: 'Sa Mạc Dust 2 (TD)', modes: ['td'] },
    'cf_penqueen': { label: 'Bến Tàu Penguin', modes: ['td'] },
    '#cf_blacktown': { label: 'Trạm Phát Sóng', modes: ['td', 'bp', 'ghost'] },
    '#cf_eagleye': { label: 'Đài Quan Sát', modes: ['td', 'bp', 'ghost'] },
    '#bp_gongdiansuo': { label: 'Cung Điện', modes: ['bp'] },
    '#cf_satellite': { label: 'Trạm Vệ Tinh', modes: ['bp', 'ghost'] },
    '#dethitranbohoang': { label: 'Thị Trấn Bỏ Hoang', modes: ['bp'] },
    '#cf_ankara_x': { label: 'Thành Phố Ankara', modes: ['bp'] },
    'hz_cf_mirage': { label: 'Ảo Ảnh Mirage', modes: ['bp'] },
    '#bottle_dust2': { label: 'Sa Mạc Dust 2', modes: ['td', 'bp'] },
    '#cf_darkvillag': { label: 'Làng Bóng Tối', modes: ['td', 'ghost'] },
    '#forest': { label: 'Rừng Rậm Ghost', modes: ['ghost'] },
    '#hz_floodedarea': { label: 'Phế Tích Ngập Lụt', modes: ['td', 'ghost'] },
    '#nanobar': { label: 'Quán Bar', modes: ['TERMINATOR', 'nano_d'] },
    '#nanoresort': { label: 'Khu Nghỉ Dưỡng', modes: ['TERMINATOR', 'nano_d'] },
    '#nanodust': { label: 'Sa Mạc Sinh Hóa', modes: ['TERMINATOR', 'nano_d'] },
    '#bottle_nanocement': { label: 'Nhà Máy Xi Măng', modes: ['TERMINATOR', 'nano_d'] },
    '#shenghuagangkou': { label: 'Cảng Sinh Hóa', modes: ['TERMINATOR', 'nano_d'] },
    '#shenghuajiaodouchang': { label: 'Đấu Trường Sinh Hóa', modes: ['TERMINATOR', 'nano_d'] },
    '#sh_jinzita': { label: 'Hoàng Lăng', modes: ['TERMINATOR', 'nano_d'] },
    '#lein-jinzita': { label: 'Kim Tự Tháp Sinh Hóa', modes: ['TERMINATOR', 'nano_d'] },
    '#sh_yfjd': { label: 'Xưởng Quân Dụng', modes: ['TERMINATOR', 'nano_d'] },
    '#leitingshanzhuan': { label: 'Lôi Đình Sơn Trang', modes: ['TERMINATOR', 'nano_d'] },
    '#zm_italy': { label: 'Làng Arigon', modes: ['TERMINATOR', 'nano_d'] },
    '#zmtambao': { label: 'Tâm Bão', modes: ['TERMINATOR', 'nano_d'] },
    'zb_cave': { label: 'Hang Động Cổ', modes: ['TERMINATOR', 'nano_d'] },
};

function inferMapModes(id) {
    const key = id.toLowerCase();
    if (MAP_META[key]) return MAP_META[key].modes;
    if (/nano|zm|zb_|shenghua|#sh_|lein/.test(key)) return ['TERMINATOR', 'nano_d'];
    if (/^#bp_|^#de|mirage/.test(key)) return ['bp'];
    if (/forest|ghost/.test(key)) return ['ghost'];
    return ['td'];
}

function isMdlVer10(filePath) {
    try {
        const fd = fs.openSync(filePath, 'r');
        const b = Buffer.alloc(8);
        fs.readSync(fd, b, 0, 8, 0);
        fs.closeSync(fd);
        return b.toString('ascii', 0, 4) === 'IDST' && b.readInt32LE(4) === 10;
    } catch {
        return false;
    }
}

function scanValidModels(gamePathAbs) {
    const map = new Map(); // lowerId -> relative cstrike path
    const base = path.join(gamePathAbs, 'cstrike', 'SUIC_MODELS');
    for (const cat of ['MAIN', 'MINOR', 'NEAR', 'THROW']) {
        const dir = path.join(base, cat);
        if (!fs.existsSync(dir)) continue;
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!ent.isDirectory()) continue;
            const sub = path.join(dir, ent.name);
            const files = fs.readdirSync(sub).filter(f => f.toLowerCase().endsWith('.mdl'));
            const pv = files.find(f => /^pv?-/i.test(f)) || files.find(f => /^v_/i.test(f));
            if (!pv) continue;
            const abs = path.join(sub, pv);
            if (!isMdlVer10(abs)) continue;
            map.set(`${cat.toLowerCase()}:${ent.name.toLowerCase()}`, `SUIC_MODELS/${cat}/${ent.name}/${pv}`);
        }
    }
    return map;
}

function buildIconLookup(subDir) {
    const dir = path.join(UI_CACHE_DIR, subDir);
    const map = new Map();
    if (!fs.existsSync(dir)) return map;
    for (const f of fs.readdirSync(dir)) {
        if (f.toLowerCase().endsWith('.png')) {
            map.set(f.toLowerCase(), `/suic-ui/${subDir}/${f}`);
        }
    }
    return map;
}

function findIcon(lookup, candidates) {
    for (const c of candidates) {
        const hit = lookup.get(c.toLowerCase());
        if (hit) return hit;
    }
    return '';
}

const CAPSULE_EXCLUSIVE = new Set([
    'M4A1_NOBLEGOLD',
    'M82A1_ROYALDRAGON6',
    'M82A1_S_BORNBEAST',
    'GATLINGGUN_DRAGON',
    'RPK_INFERNAL',
    'THOMPSON_INFERNAL',
    'AN94_SPACESHIP',
    'DE_BORN',
    'DEAGLE_EL_DORADO',
    'SHOVEL_BORNBEAST',
    'SHOVEL_NOBLEGOLD',
    'AXE_BEAST',
    'AA12-TRANS',
    'COP357-CL',
    'USP-THOR',
]);

export function loadCatalog(gamePathAbs) {
    const cfgDir = path.join(gamePathAbs, 'cstrike', 'SUIC_CONFIG', 'SYSTEM');
    const mapsDir = path.join(gamePathAbs, 'cstrike', 'maps');

    const modes = parseIniSections(path.join(cfgDir, 'SUIC_MODE.RC')).map(s => ({
        id: s.id,
        name: MODE_LABELS[s.id]?.name || s.props.name || s.id,
        amxx: s.props.amxx || MODE_LABELS[s.id]?.amxx || '',
        defaultMap: MODE_LABELS[s.id]?.defaultMap || '#cf_blacktown',
    }));

    const mapInfo = new Map();
    for (const s of parseIniSections(path.join(cfgDir, 'SUIC_MAP.RC'))) {
        if (!mapInfo.has(s.id)) mapInfo.set(s.id, s.props);
    }

    const rezLoadingDir = path.join(gamePathAbs, 'rez', 'UI', 'UI_Loading');
    const LOADING_THEME = [
        [/ship|yunshuchuan|gangkou|submarine|aquaria|thuycung|penqueen|td_kill/, 'cargo_port.png'],
        [/dust|jinzita|eagleye|ankara|mirage|jjc/, 'desert_ruins.png'],
        [/nano|zm|zb_|shenghua|sh_|lein|cave|tam|darkvillag|flooded|leitingshan|dethitran|gongdiansuo|xinnian/, 'zombie_biohazard.png'],
        [/alaska|satellite|forest|toycastle|lego|blade/, 'arctic_arena.png'],
    ];
    const resolveLoadingBg = (mapId) => {
        const key = String(mapId || '').toLowerCase();
        let file = 'default_tactical.png';
        for (const [re, target] of LOADING_THEME) {
            if (re.test(key)) {
                file = target;
                break;
            }
        }
        if (fs.existsSync(path.join(rezLoadingDir, file))) return `/rez-ui/UI_Loading/${file}`;
        if (fs.existsSync(path.join(rezLoadingDir, 'default_tactical.png'))) return '/rez-ui/UI_Loading/default_tactical.png';
        return '/suic-ui/LOADING/START.png';
    };

    const overviewDir = path.join(UI_CACHE_DIR, 'OVERVIEW', 'MAP');
    const overviewLookup = new Map();
    if (fs.existsSync(overviewDir)) {
        for (const f of fs.readdirSync(overviewDir)) {
            if (f.toLowerCase().endsWith('.png')) {
                overviewLookup.set(f.slice(0, -4).toLowerCase(), f);
            }
        }
    }
    const OVERVIEW_ALIAS = {
        '#bp_gongdiansuo': 'bp-gongdiansuo',
        '#td_kill': 'ship',
        '#nanodust': 'nanodust',
        '#forest': 'forest',
        'thuycung': '#aquaria',
        '#cf_toycastle': 'cf_toycastle',
        '#cf_victory': 'cf_victory',
        '#lein-jinzita': 'lein-jinzita',
        '#td_jinzita': '#sh_jinzita',
        '#zm_italy': '#italy',
        '#nanoresort': 'nanoresort',
        '#td_yunshuchuan-b': '#td_yunshuchuan',
        '#ship2015': 'ship2015',
        '#cf_ankara_x': 'cf_ankara_x',
    };
    const resolveOverview = (mapId) => {
        const key = String(mapId || '').toLowerCase();
        const bare = key.replace(/^#/, '');
        const alias = OVERVIEW_ALIAS[key];
        const candidates = [key, `#${bare}`, bare, alias, alias ? alias.replace(/^#/, '') : ''].filter(Boolean);
        for (const c of candidates) {
            const hit = overviewLookup.get(c);
            if (hit) return `/suic-ui/OVERVIEW/MAP/${encodeURIComponent(hit)}`;
        }
        return '/suic-ui/OVERVIEW/OVERVIEW_BG.png';
    };

    const maps = fs.existsSync(mapsDir)
        ? fs.readdirSync(mapsDir)
            .filter(f => f.toLowerCase().endsWith('.bsp'))
            .map((f) => {
                const id = f.slice(0, -4);
                const info = mapInfo.get(id) || {};
                const meta = MAP_META[id.toLowerCase()];
                const asciiName = info.name && !/[^\x20-\x7e]/.test(info.name) ? info.name : '';
                return {
                    id,
                    label: meta?.label || asciiName || id,
                    modes: inferMapModes(id),
                    sky: info.sky || info.SkyMap || 'dust',
                    loadingImage: resolveLoadingBg(id),
                    overviewImage: resolveOverview(id),
                    sizeMB: +(fs.statSync(path.join(mapsDir, f)).size / 1048576).toFixed(1),
                };
            })
            .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
        : [];

    const validModels = scanValidModels(gamePathAbs);
    const selectIcons = buildIconLookup('WEAPONICON');
    const buyIcons = buildIconLookup('BUYSETUP/ICON');
    const ammoIcons = buildIconLookup('AMMOICON/ICON');
    const killIcons = buildIconLookup('KILLMSG/WEAPON');

    // High-resolution CrossFire store/inventory weapon icons from rez/UI/ItemIcon/
    const itemIconDir = path.join(gamePathAbs, 'rez', 'UI', 'ItemIcon');
    const itemIconMap = new Map();
    if (fs.existsSync(itemIconDir)) {
        for (const f of fs.readdirSync(itemIconDir)) {
            if (/\.(png)$/i.test(f)) {
                itemIconMap.set(f.toLowerCase(), `/rez-ui/ItemIcon/${f}`);
            }
        }
    }
    const ITEM_ICON_OVERRIDES = {
        'M16A3-War': 'M16A3-WAR.png',
    };
    const resolveItemIcon = (id) => {
        const candidates = [
            ITEM_ICON_OVERRIDES[id],
            `${id}.png`,
            `${id.replace(/-/g, '_')}.png`,
            `${id.replace(/_/g, '-')}.png`,
        ].filter(Boolean);
        for (const c of candidates) {
            const hit = itemIconMap.get(c.toLowerCase());
            if (hit) return hit;
        }
        return '';
    };

    const normalizeCopyWpn = (raw, slot) => {
        const w = (raw || '').toLowerCase().trim();
        if (slot === 3) return 'knife';
        if (slot === 4) {
            if (w.includes('flash')) return 'flashbang';
            if (w.includes('smoke')) return 'smokegrenade';
            return 'hegrenade';
        }
        if (slot === 2) {
            if (w.includes('usp')) return 'usp';
            if (w.includes('glock')) return 'glock18';
            if (w.includes('p228')) return 'p228';
            if (w.includes('elite')) return 'elite';
            if (w.includes('five')) return 'fiveseven';
            return 'deagle';
        }
        const valid = new Set(['ak47', 'm4a1', 'awp', 'm249', 'aug', 'sg552', 'p90', 'mp5navy', 'tmp', 'xm1014', 'm3', 'famas', 'galil', 'scout', 'mac10', 'ump45']);
        if (w === 'mp5') return 'mp5navy';
        if (w === 'm4a1_s' || w === 'm4a1s') return 'm4a1';
        if (valid.has(w)) return w;
        return 'm4a1';
    };

    const resolveWeaponSounds = (cat, soundDirRaw, id) => {
        const out = { shootSnd: '', stabSnd: '', hitSnd: '', knifeSnd: '', swingSnd: '', selectSnd: '' };
        const catDirName = cat.toUpperCase();
        const catRoot = path.join(gamePathAbs, 'cstrike', 'SUIC_SOUNDS', catDirName);
        if (!fs.existsSync(catRoot)) return out;
        const target = (soundDirRaw || id || '').trim().toLowerCase();
        if (!target) return out;
        try {
            const subEnt = fs.readdirSync(catRoot, { withFileTypes: true })
                .find(e => e.isDirectory() && e.name.toLowerCase() === target);
            if (!subEnt) return out;
            const subPath = path.join(catRoot, subEnt.name);
            const files = fs.readdirSync(subPath).filter(f => /\.(wav)$/i.test(f) && !/\(\d+\)\.wav$/i.test(f));
            const allFiles = files.length ? files : fs.readdirSync(subPath).filter(f => /\.(wav)$/i.test(f));
            const pick = (re) => {
                const hit = allFiles.find(f => re.test(f));
                return hit ? `suic_sounds/${catDirName}/${subEnt.name}/${hit}` : '';
            };
            out.shootSnd = pick(/_shoot_1\.wav$/i)
                || pick(/_shoot\.wav$/i)
                || pick(/_attack_1\.wav$/i)
                || pick(/_boom\.wav$/i)
                || pick(/fire\.wav$/i);
            out.stabSnd = pick(/_stab\.wav$/i);
            out.hitSnd = pick(/_hit\.wav$/i);
            out.swingSnd = pick(/_swing\.wav$/i) || out.shootSnd;
            out.selectSnd = pick(/_select\.wav$/i) || pick(/select\.wav$/i);
            out.knifeSnd = pick(/_knife_attack\.wav$/i)
                || pick(/knife\.wav$/i)
                || pick(/_stab\.wav$/i);
        } catch { /* ignore */ }
        return out;
    };

    const detectMdlSeqs = (mdlRelPath, slot) => {
        const out = { fireSeq: -1, fireSeqCount: 1, knifeSeq: -1 };
        if (!mdlRelPath) return out;
        try {
            const b = fs.readFileSync(path.join(gamePathAbs, 'cstrike', mdlRelPath));
            if (b.length < 180) return out;
            const n = b.readInt32LE(164);
            const off0 = b.readInt32LE(168);
            if (n <= 1 || n > 64 || off0 <= 0 || off0 + n * 176 > b.length) return out;
            const seqs = [];
            for (let i = 0; i < n; i++) {
                seqs.push(b.toString('latin1', off0 + i * 176, off0 + i * 176 + 32).replace(/\0.*/, ''));
            }
            const re = slot === 3 ? /slash1|attack|fire/i : /fire|shoot/i;
            for (let i = 1; i < seqs.length; i++) {
                if (re.test(seqs[i]) && !/knife/i.test(seqs[i])) { out.fireSeq = i; break; }
            }
            if (out.fireSeq < 0 && slot === 1) {
                for (let i = 1; i < seqs.length; i++) {
                    if (/^s1_/i.test(seqs[i])) { out.fireSeq = i; break; }
                }
            }
            if (out.fireSeq < 0) {
                for (let i = 1; i < seqs.length; i++) {
                    if (re.test(seqs[i])) { out.fireSeq = i; break; }
                }
            }
            if (out.fireSeq > 0 && slot !== 3) {
                let cnt = 0;
                const countRe = /^s\d_/i.test(seqs[out.fireSeq]) ? /^s\d_/i : re;
                for (let i = out.fireSeq; i < seqs.length && cnt < 3; i++) {
                    if (countRe.test(seqs[i]) && !/knife/i.test(seqs[i])) cnt++;
                    else break;
                }
                out.fireSeqCount = Math.max(1, cnt);
            }
            if (slot === 1 || slot === 2) {
                for (let i = 1; i < seqs.length; i++) {
                    if (/knife/i.test(seqs[i])) { out.knifeSeq = i; break; }
                }
            }
        } catch { /* ignore */ }
        return out;
    };

    const readWeapons = (file, slot, cat) => parseIniSections(path.join(cfgDir, file))
        .filter(s => s.props.name && s.props.isBag !== '0')
        .map((s) => {
            const id = s.id;
            const modelPath = validModels.get(`${cat}:${id.toLowerCase()}`) || '';
            if (!modelPath) return null;
            let worldModelPath = '';
            try {
                const dirRel = path.posix.dirname(modelPath);
                const dirAbs = path.join(gamePathAbs, 'cstrike', dirRel);
                const qvFile = fs.readdirSync(dirAbs).find(f => /^qv-.*\.mdl$/i.test(f));
                if (qvFile && isMdlVer10(path.join(dirAbs, qvFile))) {
                    worldModelPath = `${dirRel}/${qvFile}`;
                }
            } catch { /* ignore */ }
            const isHero = s.props.isHero === '1';
            const upper = id.toUpperCase();
            const isCapsule = CAPSULE_EXCLUSIVE.has(upper);
            const copyDamageRaw = (s.props.copyDamage || '1').split('|')[0];
            const dmgMult = Math.max(0.7, Math.min(10.0, Number(copyDamageRaw) || 1.0));
            const clip = Math.max(1, Number(s.props.ammo || (slot === 1 ? 30 : slot === 2 ? 7 : 1)));
            const rawReserve = Number(s.props.clip || 0);
            let reserve = rawReserve;
            if (slot === 1) {
                reserve = rawReserve > 0 && rawReserve <= 12 ? rawReserve * clip : Math.max(rawReserve, clip * 3);
                reserve = Math.min(240, Math.max(40, reserve));
            } else if (slot === 2) {
                reserve = rawReserve > 0 && rawReserve <= 12 ? rawReserve * clip : Math.max(rawReserve, clip * 4);
                reserve = Math.min(120, Math.max(28, reserve));
            }
            const speed = Math.max(180, Math.min(270, Number(s.props.moveSpeed || 230)));
            const knockback = Math.max(0.05, Math.min(8.0, Number(s.props.knockback ?? (slot === 1 ? 1.0 : 0.3))));
            const intervalParts = (s.props.intervalTime || '0').split('|');
            const intervalRaw = Number(intervalParts[0]) || 0;
            const interval2Raw = Number(intervalParts[1]) || 0;
            const interval1 = intervalRaw >= 0.04 && intervalRaw <= 4.0 ? +intervalRaw.toFixed(4) : 0;
            const interval2 = interval2Raw >= 0.04 && interval2Raw <= 4.0 ? +interval2Raw.toFixed(4) : 0;
            const waitParts = (s.props.waitTime || '0').split('|');
            const wait1Raw = Number(waitParts[0]) || 0;
            const wait2Raw = Number(waitParts[1]) || 0;
            const wait1 = wait1Raw >= 0.01 && wait1Raw <= 2.5 ? +wait1Raw.toFixed(4) : 0;
            const wait2 = wait2Raw >= 0.01 && wait2Raw <= 2.5 ? +wait2Raw.toFixed(4) : 0;
            const reloadRaw = Number(s.props.reloadTime || 0) || 0;
            const reloadTime = reloadRaw >= 0.5 && reloadRaw <= 5.0 ? +reloadRaw.toFixed(3) : 0;
            const seqs = detectMdlSeqs(modelPath, slot);
            const sounds = resolveWeaponSounds(cat, s.props.soundDir, id);
            const specialType = (s.props.specialType === '1' && seqs.knifeSeq > 0) ? 1 : 0;
            const copyParts = (s.props.copyDamage || '1').split('|');
            const dmgParts = (s.props.damage || '0').split('|');
            const lenParts = (s.props.length || (slot === 3 ? '65' : '85')).split('|');
            const knifeDmg = slot === 3
                ? Math.max(25, Math.min(500, Number(dmgParts[0]) || 65))
                : Math.max(70, Math.min(200, Number(copyParts[1]) || 95));
            const knifeDmg2 = slot === 3
                ? Math.max(50, Math.min(1000, Number(dmgParts[1]) || 160))
                : 0;
            const knifeRange = Math.max(55, Math.min(125, Number(lenParts[0]) || (slot === 3 ? 65 : 85)));
            const knifeRange2 = slot === 3
                ? Math.max(55, Math.min(135, Number(lenParts[1]) || (knifeRange + 10)))
                : knifeRange;

            return {
                id,
                name: s.props.name,
                slot,
                cat,
                isHero,
                isCapsule,
                copyWpn: normalizeCopyWpn(s.props.copyWpn, slot),
                modelPath,
                worldModelPath,
                clip,
                reserve,
                dmgMult: +dmgMult.toFixed(2),
                moveSpeed: speed,
                knockback: +knockback.toFixed(2),
                interval1,
                interval2,
                wait1,
                wait2,
                reloadTime,
                fireSeq: seqs.fireSeq,
                fireSeqCount: seqs.fireSeqCount,
                shootSnd: sounds.shootSnd,
                stabSnd: sounds.stabSnd,
                hitSnd: sounds.hitSnd,
                swingSnd: sounds.swingSnd,
                selectSnd: sounds.selectSnd,
                specialType,
                knifeSeq: seqs.knifeSeq,
                knifeDmg,
                knifeDmg2,
                knifeRange,
                knifeRange2,
                knifeSnd: sounds.knifeSnd,
                gpPrice: !isHero && !isCapsule ? (slot === 1 ? 32000 : slot === 2 ? 14000 : 12000) : 0,
                vcoinPrice: isHero || isCapsule ? (isCapsule ? 1200 : 880) : 0,
                itemIcon: resolveItemIcon(id),
                selectIcon: findIcon(selectIcons, [`WEAPON_SELECT_${id}.png`, `${id}_LINE.png`]),
                buyIcon: findIcon(buyIcons, [`BUYWEAPON_INFO_${id}.png`]),
                ammoIcon: findIcon(ammoIcons, [`${id}_LINE.png`]),
                killIcon: findIcon(killIcons, [`SHOT_WEAPON_${id}.png`]),
            };
        })
        .filter(Boolean);

    const weapons = {
        main: readWeapons('SUIC_WEAPON_MAIN.RC', 1, 'main'),
        minor: readWeapons('SUIC_WEAPON_MINOR.RC', 2, 'minor'),
        near: readWeapons('SUIC_WEAPON_NEAR.RC', 3, 'near'),
        throw: readWeapons('SUIC_WEAPON_THROW.RC', 4, 'throw'),
    };

    const allWeapons = [...weapons.main, ...weapons.minor, ...weapons.near, ...weapons.throw];

    const roles = parseIniSections(path.join(cfgDir, 'SUIC_ROLE.RC')).map(s => ({
        id: s.id,
        name: s.props.name || s.id,
        team: s.props.team || 'BL',
    }));

    const characters = [
        {
            id: 'SWAT',
            name: 'SWAT (Mặc định)',
            sex: 'Nam',
            desc: 'Đặc nhiệm SWAT cơ bản — miễn phí cho mọi chiến binh',
            blModel: 'NEW_SWAT_BL',
            grModel: 'NEW_SWAT_GR',
            armPrefix: 'FVIEW_ARM_NEW_SWAT',
            handPrefix: 'FVIEW_HAND_NEW_SWAT',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FBG_SWAT.png',
            gpPrice: 0,
            vcoinPrice: 0,
            isFree: true,
            isRare: false,
        },
        {
            id: 'OMOH',
            name: 'OMOH',
            sex: 'Nam',
            desc: 'Biệt đội chống khủng bố OMOH — mặc định mở sẵn',
            blModel: 'NEW_OMOH_BL',
            grModel: 'NEW_OMOH_GR',
            armPrefix: 'FVIEW_ARM_NEW_OMOH',
            handPrefix: 'FVIEW_HAND_NEW_OMOH',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FBG_OMOH.png',
            gpPrice: 0,
            vcoinPrice: 0,
            isFree: true,
            isRare: false,
        },
        {
            id: 'SAS',
            name: 'SAS (Đặc Nhiệm Anh)',
            sex: 'Nam',
            desc: 'Đơn vị tinh nhuệ SAS cơ động cao',
            blModel: 'NEW_SAS_BL',
            grModel: 'NEW_SAS_GR',
            armPrefix: 'FVIEW_ARM_NEW_SAS',
            handPrefix: 'FVIEW_HAND_NEW_SAS',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FBG_SAS.png',
            gpPrice: 35000,
            vcoinPrice: 280,
            isFree: false,
            isRare: false,
        },
        {
            id: 'NGOCTRINH',
            name: 'Ngọc Trinh (VIP)',
            sex: 'Nữ',
            desc: 'Nhân vật VIP Việt Nam — dáng nhỏ, né đạn linh hoạt',
            blModel: 'NGOCTRINH_BL',
            grModel: 'NGOCTRINH_GR',
            armPrefix: 'FVIEW_ARM_VNWild',
            handPrefix: 'FVIEW_HAND_VNWild',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FBG_NGOCTRINH.png',
            gpPrice: 0,
            vcoinPrice: 680,
            isFree: false,
            isRare: true,
        },
        {
            id: 'FATES',
            name: 'Fates (Nữ Điệp Viên)',
            sex: 'Nữ',
            desc: 'Điệp viên bí ẩn với tốc độ di chuyển nhanh nhẹn',
            blModel: 'FATES_BL',
            grModel: 'FATES_GR',
            armPrefix: 'FVIEW_ARM_FATES',
            handPrefix: 'FVIEW_HAND_FATES',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FLINE_FATES.png',
            gpPrice: 0,
            vcoinPrice: 650,
            isFree: false,
            isRare: true,
        },
        {
            id: 'FURYGHOST_F',
            name: 'Fury Ghost (Nữ)',
            sex: 'Nữ',
            desc: 'Chiến binh Fury Ghost Nữ — báu vật QCMM',
            blModel: 'FURYGHOST_F_BL',
            grModel: 'FURYGHOST_F_GR',
            armPrefix: 'FVIEW_ARM_FURYGHOST_W',
            handPrefix: 'FVIEW_HAND_FURYGHOST_W',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FLINE_FuryGhost_F.png',
            gpPrice: 0,
            vcoinPrice: 780,
            isFree: false,
            isRare: true,
        },
        {
            id: 'FURYGHOST_M',
            name: 'Fury Ghost (Nam)',
            sex: 'Nam',
            desc: 'Chiến binh Fury Ghost Nam — báu vật QCMM',
            blModel: 'FURYGHOST_M_BL',
            grModel: 'FURYGHOST_M_GR',
            armPrefix: 'FVIEW_ARM_FURYGHOST_M',
            handPrefix: 'FVIEW_HAND_FURYGHOST_M',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FLINE_FuryGhost_M.png',
            gpPrice: 0,
            vcoinPrice: 720,
            isFree: false,
            isRare: true,
        },
        {
            id: 'SWITCHER',
            name: 'Switcher (Nữ Chiến Binh)',
            sex: 'Nữ',
            desc: 'Nữ chiến binh đột kích cận chiến sắc bén',
            blModel: 'SWITCHER_BL',
            grModel: 'SWITCHER_GR',
            armPrefix: 'FVIEW_ARM_Switcher',
            handPrefix: 'FVIEW_HAND_Switcher',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FLINE_SWITCHER.png',
            gpPrice: 65000,
            vcoinPrice: 520,
            isFree: false,
            isRare: true,
        },
        {
            id: 'SUBJECT',
            name: 'Subject (Ám Ảnh)',
            sex: 'Nam',
            desc: 'Đặc nhiệm thí nghiệm bóng đêm',
            blModel: 'Subject_BL',
            grModel: 'Subject_GR',
            armPrefix: 'FVIEW_ARM_SubjectAlpha',
            handPrefix: 'FVIEW_HAND_SubjectAlpha',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FLINE_Subject.png',
            gpPrice: 55000,
            vcoinPrice: 480,
            isFree: false,
            isRare: false,
        },
        {
            id: 'DEVILHUNTER',
            name: 'Devil Hunter (Thợ Săn Quỷ)',
            sex: 'Nam',
            desc: 'Thợ săn quỷ VVIP — báu vật cực hiếm',
            blModel: 'DEVILHUNTER_MERC_BL',
            grModel: 'DEVILHUNTER_MERC_GR',
            armPrefix: 'FVIEW_ARM_DevilHunter_Merc',
            handPrefix: 'FVIEW_HAND_DevilHunter_Merc',
            portrait: '/suic-ui/PLAYMAIN/ICON/HP_FLINE_DEVILHUNTER_MERC.png',
            gpPrice: 0,
            vcoinPrice: 980,
            isFree: false,
            isRare: true,
        },
    ];

    const capsules = [
        {
            id: 'vip_capsule',
            name: 'QCMM Born Beast VVIP',
            badge: 'VVIP',
            theme: 'vvip',
            desc: 'Siêu phẩm Born Beast & BeastDragon: M4A1-S Born Beast, AK47-Born Beast, M82A1-S Born Beast, Xẻng & Rìu Quái Thú',
            vcoinCost: 180,
            gpBonus: 5000,
            pool: ['M4A1_S_BORNBEAST', 'AK47_K_BORNBEAST', 'M82A1_S_BORNBEAST', 'M4A1_S_BEAST', 'DE_BORN', 'SHOVEL_BORNBEAST', 'AXE_BEAST'],
        },
        {
            id: 'transformer_capsule',
            name: 'QCMM Transformer VIP',
            badge: 'CYBER',
            theme: 'cyber',
            desc: 'Bộ vũ khí Transformer & Supernova: M4A1-Transformer, AK47-Transformer, M82A1-Transformer, AN94 Supernova VVIP',
            vcoinCost: 170,
            gpBonus: 4800,
            pool: ['M4A1_S_Transformers', 'AK47_K_IronBeast', 'M82A1-THOR', 'AN94_SPACESHIP', 'AA12-TRANS', 'USP-THOR', 'AXE-TRANS'],
        },
        {
            id: 'gold_capsule',
            name: 'QCMM Hoàng Kim Royal',
            badge: 'ROYAL',
            theme: 'gold',
            desc: 'Kho báu Hoàng Kim Royal: M4A1-NobleGold, Barrett-Royal6, M82A1 El Dorado, Dual D.E El Dorado, Xẻng Hoàng Kim',
            vcoinCost: 150,
            gpBonus: 4200,
            pool: ['M4A1_NobleGold', 'M82A1_RoyalDragon6', '3Z-El', 'DEAGLE_EL_DORADO', 'Cop357-CL', 'Shovel_NobleGold', 'Shovel-CL'],
        },
        {
            id: 'inferno_capsule',
            name: 'QCMM Hỏa Ngục & Đặc Chủng',
            badge: 'HOT',
            theme: 'crimson',
            desc: 'Súng máy Hỏa Ngục & Súng VIP đa dụng: GatlingGun-Inferno, RPK-Infernal, ThompsonVIP, M4A1 Predator, MG13',
            vcoinCost: 140,
            gpBonus: 4000,
            pool: ['GatlingGun_Dragon', 'RPK_INFERNAL', 'THOMPSON_INFERNAL', 'M16A3-War', 'M4A1_S_PREDATOR', 'M4A1_S_GSpirit', 'MG13', 'DualScorpionVZ61', 'SteyrTMP-CL'],
        },
        {
            id: 'role_capsule',
            name: 'QCMM Nhân Vật Báu Vật',
            badge: 'HERO',
            theme: 'role',
            desc: 'Cơ hội trúng nhân vật VIP vĩnh viễn: Ngọc Trinh, Fates, Fury Ghost Nam/Nữ, Switcher, Devil Hunter',
            vcoinCost: 160,
            gpBonus: 4500,
            pool: ['char:NGOCTRINH', 'char:FATES', 'char:FURYGHOST_F', 'char:FURYGHOST_M', 'char:DEVILHUNTER', 'char:SWITCHER'],
        },
        {
            id: 'gp_capsule',
            name: 'QCMM GP Săn Báu Vật',
            badge: 'GP',
            theme: 'gp',
            desc: 'Dùng GP quay miễn phí cơ hội trúng súng VIP: ThompsonVIP, SteyrTMP Royal6, COP-Royal6, AXE-TRANS, Shovel Royal6',
            gpCost: 15000,
            gpBonus: 2000,
            pool: ['THOMPSON_INFERNAL', 'SteyrTMP-CL', 'Cop357-CL', 'AXE-TRANS', 'Shovel-CL', 'DualScorpionVZ61'],
        },
    ];

    const nanoSecs = new Map(parseIniSections(path.join(cfgDir, 'SUIC_NANO.RC')).map(s => [s.id, s.props]));
    const heroSecs = new Map(parseIniSections(path.join(cfgDir, 'SUIC_HERO.RC')).map(s => [s.id, s.props]));
    const skillSecs = parseIniSections(path.join(cfgDir, 'SUIC_SKILL.RC')).filter(s => s.id === 'speed');
    const gn = nanoSecs.get('GHOST_NORMAL') || {};
    const tm = nanoSecs.get('TERMINATOR') || {};
    const tmu = nanoSecs.get('TERMINATOR_UP') || {};
    const hr = heroSecs.get('HERO') || {};
    const sk2 = skillSecs.find(s => s.props.level === '2')?.props || skillSecs[0]?.props || {};
    const zombieConfig = {
        zombieHp: Math.max(2000, Math.min(4000, Number(gn.health || 2000) + 500)),
        termHp: Math.max(6000, Math.min(9000, Number(tm.health || 5000) + 1000)),
        termUpHp: Math.max(7000, Math.min(10000, Number(tmu.health || 9000) - 2000)),
        heroHp: Math.max(4000, Math.min(9000, Number(hr.health || 7000))),
        bearKnockBack: Math.max(0.1, Math.min(1.5, Number(gn.bearKnockBack || 0.5))),
        recoverWait: Math.max(1.5, Number(gn.recoverWait || 3.0)),
        recoverPer: Math.max(5.0, Math.min(30.0, Number(gn.recoverPer || 15.0))),
        skillWait: Math.max(5.0, Number(tm.skillWait || 5.0) * 2.4),
        skillTime: 3.0,
        skillLoss: Math.max(200, Math.min(800, Number(tm.skillLoss || 500) - 100)),
        skillMulti: Math.max(1.2, Math.min(1.65, Number(sk2.multi || 1.35))),
        kbScale: 14.0,
    };

    return { modes, maps, weapons, allWeapons, roles, characters, capsules, zombieConfig };
}

const DEFAULT_PRIORITY_WEAPONS = [
    'AK47_K_BORNBEAST',
    'M4A1_S_BORNBEAST',
    'M82A1_S_BORNBEAST',
    'GatlingGun_Dragon',
    'DE_BORN',
    'DEAGLE_EL_DORADO',
    'SHOVEL_BORNBEAST',
    'AXE_BEAST',
    'KNIFE',
    'HEGRENADE',
    'M4A1_S_Transformers',
    'AK47_K_IronBeast',
];

export function writeServerWeaponConfig(serverDir, catalog, priorityIds = [], maxPrecache = 12) {
    const outPath = path.join(serverDir, 'cstrike', 'addons', 'amxmodx', 'configs', 'web_weapons.ini');
    const byId = new Map(catalog.allWeapons.map(w => [w.id, w]));
    const picked = [];
    const seen = new Set();

    const addId = (id) => {
        if (!id || seen.has(id) || picked.length >= maxPrecache) return;
        const w = byId.get(id);
        if (!w) return;
        seen.add(id);
        picked.push(w);
    };

    for (const id of priorityIds) addId(id);
    for (const id of DEFAULT_PRIORITY_WEAPONS) addId(id);
    for (const w of catalog.allWeapons) addId(w.id);

    const lines = picked.map(w =>
        `${w.id}|${w.slot}|${w.copyWpn}|${w.modelPath}|${w.worldModelPath || ''}|${w.clip}|${w.reserve}|${w.dmgMult}|${w.moveSpeed}|${w.knockback ?? 1.0}|${w.interval1 || 0}|${w.reloadTime || 0}|${w.fireSeq ?? -1}|${w.shootSnd || ''}|${w.stabSnd || ''}|${w.hitSnd || ''}|${w.specialType ? 1 : 0}|${w.knifeSeq ?? -1}|${w.knifeDmg || 95}|${w.knifeRange || 85}|${w.knifeSnd || ''}|${w.swingSnd || ''}|${w.selectSnd || ''}|${w.interval2 || 0}|${w.wait1 || 0}|${w.wait2 || 0}|${w.knifeDmg2 || 0}|${w.knifeRange2 || 0}|${w.fireSeqCount ?? 1}|${w.name.replace(/\|/g, ' ')}`,
    );
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
    return picked.map(w => w.id);
}

export function writeServerZombieConfig(serverDir, catalog) {
    const outPath = path.join(serverDir, 'cstrike', 'addons', 'amxmodx', 'configs', 'web_zombie.ini');
    const z = catalog.zombieConfig || {};
    const line = [
        z.zombieHp ?? 2500,
        z.termHp ?? 5000,
        z.termUpHp ?? 7000,
        z.heroHp ?? 3850,
        z.bearKnockBack ?? 0.5,
        z.recoverWait ?? 3.0,
        z.recoverPer ?? 15.0,
        z.skillWait ?? 10.0,
        z.skillTime ?? 3.5,
        z.skillLoss ?? 400,
        z.skillMulti ?? 1.35,
        z.kbScale ?? 14.0,
    ].join('|');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${line}\n`, 'utf8');
}

export function writeServerRoleConfig(serverDir, catalog, priorityIds = [], maxPrecache = 8) {
    const outPath = path.join(serverDir, 'cstrike', 'addons', 'amxmodx', 'configs', 'web_roles.ini');
    const byId = new Map((catalog.characters || []).map(c => [c.id.toLowerCase(), c]));
    const picked = [];
    const seen = new Set();

    const addId = (id) => {
        if (!id) return;
        const key = String(id).toLowerCase();
        if (seen.has(key) || picked.length >= maxPrecache) return;
        const c = byId.get(key);
        if (!c) return;
        seen.add(key);
        picked.push(c);
    };

    for (const id of priorityIds) addId(id);
    for (const id of ['FATES', 'NGOCTRINH', 'FURYGHOST_F', 'FURYGHOST_M', 'SWITCHER', 'DEVILHUNTER', 'SAS', 'SWAT']) addId(id);
    for (const c of catalog.characters || []) addId(c.id);

    const lines = picked.map(c => `${c.id}|${c.blModel}|${c.grModel}`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
    return picked.map(c => c.id);
}
