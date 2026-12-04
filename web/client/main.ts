import './style.css';
import './hud.css';
import './mobile.css';
import { Xash3DWebRTC } from './net';
import { loadAssets, loadMapBsp } from './assets';
import {
    SERVER_ADDRESS,
    bagCommand,
    roleCommand,
    createFsSink,
    engineLogTail,
    engineOptions,
    fetchExtras,
    mountExtras,
    onEngineAbort,
    onEngineMapRequest,
    onEngineQuit,
    patchMdlHands,
    playerCommands,
    queueCommands,
    startEngine,
    writeMapFile,
} from './engine';
import { CrossFireHud, playUiSound, type BagSlots } from './hud';
import { GachaController, type GachaCapsule, type GachaReward } from './gacha-ui';
import { GamePreloader } from './preloader';
import {
    normalizeMobileLayout,
    openMobileLayoutEditor,
    storeMobileLayoutLocal,
    type MobileLayoutConfig,
} from './mobile-controls';
import {
    $,
    allowUnload,
    defaultTouch,
    dismissMobileOrientPrompt,
    enterGame,
    esc,
    forceMobileFullscreenAndLandscape,
    isMobileDevice,
    mb,
    setLoading,
    setupGameGuards,
    showToast,
    syncMobileEnvironment,
} from './ui';

// Register Tab / Backquote blockers at module load (before SDL2/WASM listeners)
// so the CS 1.6 engine never receives Tab (+showscores) or ` (console).
window.addEventListener('keydown', (e) => {
    const gameEl = document.getElementById('game');
    if (!gameEl || gameEl.hidden) return;
    const chatBar = document.getElementById('cf-chat-bar');
    if (chatBar && !chatBar.hidden) {
        if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Enter') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) window.dispatchEvent(new CustomEvent('cf-chat-submit'));
            return;
        }
        if (e.code === 'Escape' || e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) window.dispatchEvent(new CustomEvent('cf-chat-close'));
            return;
        }
        if (e.code === 'Tab' || e.key === 'Tab') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) window.dispatchEvent(new CustomEvent('cf-chat-toggle-scope'));
            return;
        }
        e.stopImmediatePropagation();
        return;
    }
    if (e.code === 'Tab' || e.key === 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const sb = document.getElementById('cf-scoreboard');
        if (sb) sb.hidden = false;
        return;
    }
    if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) {
            window.dispatchEvent(new CustomEvent('cf-open-esc'));
        }
        return;
    }
    if (e.code === 'Backquote') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
    }
    const drawer = document.getElementById('cf-drawer');
    const escMenu = document.getElementById('cf-esc-menu');
    const matchEnd = document.getElementById('cf-matchend');
    if (drawer && !drawer.hidden) {
        const dm = e.code.match(/^(?:Digit|Numpad)([1-7])$/) || (/^[1-7]$/.test(e.key) ? [e.key, e.key] : null);
        if (dm) {
            e.preventDefault();
            e.stopImmediatePropagation();
            window.dispatchEvent(new CustomEvent('cf-select-bag', { detail: Number(dm[1]) }));
            return;
        }
    }
    if (matchEnd && !matchEnd.hidden) {
        if (/^(Digit|Numpad|Key[EG]|Enter|Space)/.test(e.code)) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
        return;
    }
    if ((!drawer || drawer.hidden) && (!escMenu || escMenu.hidden)) {
        if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.key === 'Enter' || e.code === 'KeyY') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) window.dispatchEvent(new CustomEvent('cf-chat-open', { detail: { scope: 'all' } }));
            return;
        }
        if (e.code === 'KeyU') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) window.dispatchEvent(new CustomEvent('cf-chat-open', { detail: { scope: 'team' } }));
            return;
        }
    }
}, true);

window.addEventListener('keyup', (e) => {
    const gameEl = document.getElementById('game');
    if (!gameEl || gameEl.hidden) return;
    const chatBar = document.getElementById('cf-chat-bar');
    if (chatBar && !chatBar.hidden) {
        e.stopImmediatePropagation();
        return;
    }
    if (e.code === 'Escape' || e.key === 'Escape' || e.code === 'Backquote') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
    }
    if (e.code === 'Tab' || e.key === 'Tab') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const sb = document.getElementById('cf-scoreboard');
        if (sb) sb.hidden = true;
    }
}, true);

window.addEventListener('keypress', (e) => {
    const gameEl = document.getElementById('game');
    if (!gameEl || gameEl.hidden) return;
    const chatBar = document.getElementById('cf-chat-bar');
    if (chatBar && !chatBar.hidden) {
        e.stopImmediatePropagation();
    }
}, true);

type WeaponItem = {
    id: string;
    name: string;
    slot: number;
    cat: string;
    isHero: boolean;
    isCapsule: boolean;
    copyWpn: string;
    modelPath: string;
    clip: number;
    reserve: number;
    dmgMult: number;
    moveSpeed: number;
    gpPrice: number;
    vcoinPrice: number;
    itemIcon?: string;
    selectIcon: string;
    buyIcon: string;
    ammoIcon: string;
    killIcon: string;
};

type Capsule = GachaCapsule;

type CharacterItem = {
    id: string;
    name: string;
    sex: string;
    desc: string;
    blModel: string;
    grModel: string;
    armPrefix?: string;
    handPrefix?: string;
    portrait: string;
    gpPrice: number;
    vcoinPrice: number;
    isFree: boolean;
    isRare: boolean;
};

type Catalog = {
    modes: { id: string; name: string; defaultMap?: string }[];
    maps: { id: string; label: string; modes?: string[]; sizeMB: number; loadingImage?: string; overviewImage?: string }[];
    weapons: { main: WeaponItem[]; minor: WeaponItem[]; near: WeaponItem[]; throw: WeaponItem[] };
    allWeapons: WeaponItem[];
    characters: CharacterItem[];
    capsules: Capsule[];
};

type UserProfile = {
    username: string;
    displayName: string;
    gp: number;
    vcoin: number;
    exp: number;
    rank: string;
    kills: number;
    deaths: number;
    ownedWeapons: string[];
    treasureWeapons: string[];
    ownedCharacters?: string[];
    activeCharacter?: string;
    activeBag: number;
    bags: Record<number, BagSlots>;
    gachaPity?: number;
    onlineSeconds?: number;
    mobileLayout?: Record<string, unknown> | null;
};

type Room = {
    id: string;
    num: number;
    channelId: string;
    name: string;
    host: string;
    mode: string;
    tdRule?: string;
    map: string;
    maxPlayers: number;
    bots: number;
    botList?: { id: string; name: string; team: number }[];
    state: string;
    playerCount?: number;
    members: { username: string; team: number; ready: boolean; isHost: boolean }[];
};

const TD_RULE_LABELS: Record<string, string> = {
    kill_40: '40 Mạng (∞ TG)',
    kill_80: '80 Mạng (∞ TG)',
    kill_120: '120 Mạng (∞ TG)',
    time_5: '5 Phút (∞ Mạng)',
    time_10: '10 Phút (∞ Mạng)',
};

function tdRuleLabel(rule?: string) {
    return TD_RULE_LABELS[rule || 'kill_40'] || '40 Mạng (∞ TG)';
}

type Channel = { id: string; name: string; badge: string };

function modeLabel(modeId: string) {
    return catalog?.modes.find(m => m.id === modeId)?.name || modeId;
}

function mapLabel(mapId: string) {
    const m = catalog?.maps.find(x => x.id === mapId);
    if (!m || m.label === m.id) return mapId;
    return `${m.label} (${m.id})`;
}

function populateMapsForMode(selectId: string, modeId: string, preferredMap?: string) {
    if (!catalog) return;
    const sel = $<HTMLSelectElement>(selectId);
    const valid = catalog.maps.filter(m => !m.modes?.length || m.modes.includes(modeId));
    const list = valid.length ? valid : catalog.maps;
    sel.innerHTML = list
        .map(m => {
            const text = m.label && m.label !== m.id ? `${m.label} (${m.id} · ${m.sizeMB} MB)` : `${m.id} (${m.sizeMB} MB)`;
            return `<option value="${esc(m.id)}">${esc(text)}</option>`;
        })
        .join('');
    const modeDefault = catalog.modes.find(m => m.id === modeId)?.defaultMap;
    if (preferredMap && list.some(m => m.id === preferredMap)) {
        sel.value = preferredMap;
    } else if (modeDefault && list.some(m => m.id === modeDefault)) {
        sel.value = modeDefault;
    } else if (list[0]) {
        sel.value = list[0].id;
    }
}

type Status = {
    hostname: string;
    map: string;
    mode: string;
    tdRule?: string;
    bots: number;
    maxPlayers: number;
    webPlayers: number;
    assets: { version: string; size: number; files: number; unpacked: number } | null;
};

const TOKEN_KEY = 'ckoggy:token';
let token = localStorage.getItem(TOKEN_KEY) || '';
let user: UserProfile | null = null;
let catalog: Catalog | null = null;
let channels: Channel[] = [];
let activeChannelId = 'ch1';
let currentRoom: Room | null = null;
let status: Status | null = null;

let authMode: 'login' | 'register' = 'login';
let activeNav = 'rooms';
let selectedBagEdit = 1;
let storageFilter = 'all';
let shopFilter = 'all';

const canvas = $<HTMLCanvasElement>('canvas');
const fullscreenInput = $<HTMLInputElement>('fullscreen');
const touchInput = $<HTMLInputElement>('touch');
const preloader = new GamePreloader();

async function api<T>(url: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(url, {
        method: body !== undefined ? 'POST' : 'GET',
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data as T;
}

function wpnById(id?: string) {
    if (!id || !catalog) return undefined;
    return catalog.allWeapons.find(w => w.id.toLowerCase() === id.toLowerCase());
}

function wpnThumb(w?: WeaponItem) {
    return w?.itemIcon || w?.selectIcon || w?.buyIcon || w?.ammoIcon || '/rez-ui/ItemIcon/M4A1.png';
}

function wpnTypeLabel(w: WeaponItem): string {
    if (w.slot === 3) return 'KNIFE';
    if (w.slot === 4) return 'GRENADE';
    if (w.slot === 2) return 'PISTOL';
    const id = `${w.id} ${w.copyWpn}`.toLowerCase();
    if (/awp|m82|3z|barrett|frf2|m200|trg|savage/.test(id)) return 'SNIPER';
    if (/gatling|rpk|mg13|m249|m240/.test(id)) return 'MG';
    if (/aa12|spas|xm1014|m3/.test(id)) return 'SHOTGUN';
    if (/tmp|thompson|scorpion|kriss|p90|mp5|bizon/.test(id)) return 'SMG';
    return 'RIFLE';
}

function findEquippedBags(weaponId: string): number[] {
    if (!user?.bags) return [];
    const target = weaponId.toLowerCase();
    const hits: number[] = [];
    for (let i = 1; i <= 7; i++) {
        const b = user.bags[i];
        if (!b) continue;
        if ([b.main, b.minor, b.near, b.throw].some(v => (v || '').toLowerCase() === target)) {
            hits.push(i);
        }
    }
    return hits;
}

// ---- AUTH ----
$('tab-login').addEventListener('click', () => {
    authMode = 'login';
    $('tab-login').classList.add('active');
    $('tab-register').classList.remove('active');
    $('auth-submit').textContent = 'ĐĂNG NHẬP';
    $('auth-error').hidden = true;
});

$('tab-register').addEventListener('click', () => {
    authMode = 'register';
    $('tab-register').classList.add('active');
    $('tab-login').classList.remove('active');
    $('auth-submit').textContent = 'ĐĂNG KÝ TÀI KHOẢN';
    $('auth-error').hidden = true;
});

$('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('auth-error').hidden = true;
    const username = $<HTMLInputElement>('auth-user').value.trim();
    const password = $<HTMLInputElement>('auth-pass').value;
    const mobileFsTask = isMobileDevice() ? forceMobileFullscreenAndLandscape() : null;
    try {
        const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
        const res = await api<{ token: string; user: UserProfile }>(endpoint, { username, password });
        token = res.token;
        localStorage.setItem(TOKEN_KEY, token);
        user = res.user;
        selectedBagEdit = user.activeBag || 1;
        await enterPortal();
        if (mobileFsTask) {
            const orient = await mobileFsTask;
            if (!orient.landscape && window.innerHeight > window.innerWidth) {
                showToast('Hãy xoay ngang điện thoại để hiển thị giao diện Mobile tốt nhất!', 4500);
            }
        }
    } catch (err) {
        $('auth-error').textContent = (err as Error).message;
        $('auth-error').hidden = false;
    }
});

$('btn-logout').addEventListener('click', () => {
    token = '';
    user = null;
    preloader.pause();
    currentRoom = null;
    localStorage.removeItem(TOKEN_KEY);
    $('channel-browser').hidden = false;
    $('room-browser').hidden = true;
    $('room-wait').hidden = true;
    setRoomSidebarMode(false);
    $('portal').hidden = true;
    $('auth-screen').hidden = false;
    syncMobileEnvironment();
});

// ---- PORTAL INIT ----
async function enterPortal() {
    $('auth-screen').hidden = true;
    $('portal').hidden = false;
    syncMobileEnvironment();
    if (user?.mobileLayout) {
        storeMobileLayoutLocal(normalizeMobileLayout(user.mobileLayout as never));
        window.dispatchEvent(new CustomEvent('cf-mobile-layout-updated'));
    }
    currentRoom = null;
    $('channel-browser').hidden = false;
    $('room-browser').hidden = true;
    $('room-wait').hidden = true;
    setRoomSidebarMode(false);

    const [catRes, chRes, stRes] = await Promise.all([
        api<Catalog>('/api/catalog'),
        api<{ channels: Channel[] }>('/api/channels'),
        api<Status>('/api/status'),
    ]);
    catalog = catRes;
    channels = chRes.channels;
    status = stRes;
    $('top-server-state').textContent = `Trực tuyến · ${stRes.webPlayers}/${stRes.maxPlayers} đang chơi`;

    populateSelects();
    renderProfile();
    startOnlineRewardTracker();
    renderChannels();
    await refreshRooms();
    renderStorage();
    renderShop();
    renderGacha();
    void preloader.attach(stRes.assets || undefined, catRes);
}

function populateSelects() {
    if (!catalog) return;
    const modeHtml = catalog.modes.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
    $<HTMLSelectElement>('cr-mode').innerHTML = modeHtml;
    $<HTMLSelectElement>('rw-mode').innerHTML = modeHtml;
    populateMapsForMode('cr-map', $<HTMLSelectElement>('cr-mode').value);
    populateMapsForMode('rw-map', $<HTMLSelectElement>('rw-mode').value);
    $<HTMLSelectElement>('rw-bag').innerHTML = [1, 2, 3, 4, 5, 6, 7].map(i => `<option value="${i}">Balo ${i}</option>`).join('');
    const crRuleWrap = document.getElementById('cr-td-rule-wrap');
    if (crRuleWrap) crRuleWrap.hidden = $<HTMLSelectElement>('cr-mode').value !== 'td';
}

$('cr-mode').addEventListener('change', () => {
    const m = $<HTMLSelectElement>('cr-mode').value;
    populateMapsForMode('cr-map', m);
    const crRuleWrap = document.getElementById('cr-td-rule-wrap');
    if (crRuleWrap) crRuleWrap.hidden = m !== 'td';
});

function formatSecMin(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

let onlineTickStarted = false;
function startOnlineRewardTracker() {
    if (onlineTickStarted) return;
    onlineTickStarted = true;

    const ping = async () => {
        if (!token || !user) return;
        try {
            const res = await api<{
                user: UserProfile;
                granted?: { gp: number; vcoin: number; exp: number; reason: string } | null;
            }>('/api/online/heartbeat', {});
            user = res.user;
            renderProfile();
            if (res.granted) {
                playUiSound('CORE/PICKUP.wav', 0.72);
                showToast(
                    `Quà Online (${res.granted.reason}): +${res.granted.gp.toLocaleString()} GP & +${res.granted.vcoin.toLocaleString()} Vcoin!`,
                    5500,
                );
            }
        } catch { /* ignore */ }
    };

    window.setInterval(() => {
        if (!user || !token) return;
        user.onlineSeconds = (user.onlineSeconds || 0) + 1;
        const tot = user.onlineSeconds;
        const tEl = document.getElementById('p-online-time');
        const nEl = document.getElementById('p-online-next');
        if (tEl) tEl.textContent = formatSecMin(tot);
        if (nEl) nEl.textContent = formatSecMin(180 - (tot % 180));
    }, 1000);

    window.setInterval(ping, 30000);
    void ping();
}

const RANK_ORDER = [
    'Học Viên', 'Binh Nhì', 'Binh Nhất', 'Hạ Sĩ', 'Trung Sĩ', 'Thượng Sĩ',
    'Thiếu Úy', 'Trung Úy', 'Đại Úy', 'Thiếu Tá', 'Đại Tá', 'Thiếu Tướng', 'Đại Tướng',
];

function renderProfile() {
    if (!user) return;
    $('p-name').textContent = user.displayName;
    $('p-rank').textContent = user.rank;
    const invName = document.getElementById('inv-p-name');
    if (invName) invName.textContent = user.displayName;
    const invRank = document.getElementById('inv-p-rank');
    if (invRank) invRank.textContent = user.rank;
    const kdEl = document.getElementById('p-kd');
    if (kdEl) kdEl.textContent = `${user.kills}K / ${user.deaths}D`;
    const bagLblEl = document.getElementById('p-active-bag-label');
    if (bagLblEl) bagLblEl.textContent = `Balo ${user.activeBag || 1}`;
    const charEl = document.getElementById('p-char-name');
    if (charEl) {
        const ch = (catalog?.characters || []).find(c => c.id === (user?.activeCharacter || 'SWAT'));
        charEl.textContent = ch?.name || user.activeCharacter || 'SWAT';
    }
    const rankIcon = document.getElementById('p-rank-icon') as HTMLImageElement | null;
    if (rankIcon) {
        const idx = Math.max(1, RANK_ORDER.indexOf(user.rank) + 1);
        rankIcon.src = `/rez-ui/class/BigClass_${idx}.PNG`;
    }
    const gpStr = user.gp.toLocaleString();
    const vcStr = user.vcoin.toLocaleString();
    $('p-gp').textContent = gpStr;
    $('p-vcoin').textContent = vcStr;
    document.querySelectorAll('[data-wallet-gp]').forEach((el) => { el.textContent = gpStr; });
    document.querySelectorAll('[data-wallet-vcoin]').forEach((el) => { el.textContent = vcStr; });
    const tot = user.onlineSeconds || 0;
    const tEl = document.getElementById('p-online-time');
    const nEl = document.getElementById('p-online-next');
    if (tEl) tEl.textContent = formatSecMin(tot);
    if (nEl) nEl.textContent = formatSecMin(180 - (tot % 180));
    $<HTMLSelectElement>('rw-bag').value = String(user.activeBag || 1);
    renderRoomBagPreview();
}

// Navigation Tabs
function switchPortalTab(nav: string) {
    activeNav = nav || 'rooms';
    document.querySelectorAll<HTMLElement>('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === activeNav));
    $('view-rooms').hidden = activeNav !== 'rooms';
    $('view-storage').hidden = activeNav !== 'storage';
    $('view-shop').hidden = activeNav !== 'shop';
    $('view-gacha').hidden = activeNav !== 'gacha';
    if (activeNav === 'rooms' && !$('room-browser').hidden && token && user) {
        void refreshRooms();
    }
}

document.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
        switchPortalTab(btn.dataset.nav || 'rooms');
    });
});

// ---- CHANNELS & ROOMS (Flow: Chọn Kênh -> Danh Sách Phòng) ----
async function enterChannel(channelId: string) {
    activeChannelId = channelId || 'ch1';
    const ch = channels.find(c => c.id === activeChannelId);
    if (ch) {
        $('active-channel-title').textContent = ch.name;
    }
    currentRoom = null;
    $('create-room-box').hidden = true;
    $('channel-browser').hidden = true;
    $('room-wait').hidden = true;
    setRoomSidebarMode(false);
    $('room-browser').hidden = false;
    renderChannels();
    await refreshRooms();
}

function renderChannels() {
    const activeCh = channels.find(c => c.id === activeChannelId) || channels[0];
    if (activeCh) {
        activeChannelId = activeCh.id;
        $('active-channel-title').textContent = activeCh.name;
    }
    $('channel-list').innerHTML = channels.map((ch, idx) => `
        <div class="ch-row ${ch.id === activeChannelId ? 'active' : ''}" data-ch="${esc(ch.id)}" role="button" tabindex="0">
            <div>
                <span class="ch-name">${esc(ch.name)}</span>
                <span class="ch-sub">Kênh #${idx + 1} · Đấu Đội, Zombie V4, Đặt Bom</span>
            </div>
            <span class="ch-badge ${ch.badge === 'ĐÔNG' || ch.badge === 'NHIỀU' ? 'busy' : ''}">${esc(ch.badge)}</span>
            <button type="button" class="ch-enter-btn" data-ch-enter="${esc(ch.id)}" aria-label="Vào kênh ${esc(ch.name)}">Vào kênh</button>
        </div>
    `).join('');
    document.querySelectorAll<HTMLElement>('[data-ch]').forEach((row) => {
        row.addEventListener('click', () => enterChannel(row.dataset.ch || 'ch1'));
        row.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                void enterChannel(row.dataset.ch || 'ch1');
            }
        });
    });
}

$('btn-back-channels').addEventListener('click', () => {
    currentRoom = null;
    $('create-room-box').hidden = true;
    $('room-wait').hidden = true;
    setRoomSidebarMode(false);
    $('room-browser').hidden = true;
    $('channel-browser').hidden = false;
});

function setRoomSidebarMode(inRoom: boolean) {
    $('sidebar-user-pane').hidden = inRoom;
    $('sidebar-room-pane').hidden = !inRoom;
}

function updateRoomSidebarInfo(room: Room) {
    const mapObj = catalog?.maps.find(m => m.id === room.map);
    const ruleText = room.mode === 'td' ? ` · ${tdRuleLabel(room.tdRule)}` : '';
    const isPlaying = room.state === 'playing';
    const blCount = room.members.filter(m => m.team === 1).length + (room.botList || []).filter(b => b.team === 1).length;
    const grCount = room.members.filter(m => m.team === 2).length + (room.botList || []).filter(b => b.team === 2).length;
    const thumb = document.getElementById('sb-room-thumb') as HTMLImageElement | null;
    if (thumb) {
        thumb.hidden = false;
        thumb.src = mapObj?.loadingImage || '/rez-ui/UI_Loading/default_tactical.png';
    }
    $('sb-room-badge').textContent = `PHÒNG #${room.num}`;
    const stEl = $('sb-room-status');
    stEl.textContent = isPlaying ? 'Đang bắn' : 'Đang chờ';
    stEl.className = `sb-room-status ${isPlaying ? 'playing' : 'waiting'}`;
    $('sb-room-name').textContent = room.name;
    $('sb-room-host').textContent = room.host;
    $('sb-room-mode').textContent = `${modeLabel(room.mode)}${ruleText}`;
    $('sb-room-map').textContent = mapObj?.label || room.map;
    $('sb-room-players').textContent = `${room.members.length} người · ${room.bots} Bot`;
    $('sb-room-teams').textContent = `BL ${blCount} vs ${grCount} GR`;
    $('sb-room-bag').textContent = `Balo ${user?.activeBag || 1}`;
}

let refreshingRooms = false;
let lastRoomsRenderKey = '';

async function refreshRooms() {
    if (refreshingRooms) return;
    refreshingRooms = true;
    try {
        const requestedChannelId = activeChannelId;
        const [rRes, stRes] = await Promise.all([
            api<{ rooms: Room[] }>(`/api/rooms?channel=${encodeURIComponent(requestedChannelId)}`),
            api<Status>('/api/status'),
        ]);
        status = stRes;
        $('top-server-state').textContent = `Trực tuyến · ${stRes.webPlayers}/${stRes.maxPlayers} đang chơi`;
        if (requestedChannelId !== activeChannelId) return;
        const tbody = $('room-list-body');
        const nextKey = `${requestedChannelId}:${JSON.stringify(rRes.rooms)}`;
        if (nextKey === lastRoomsRenderKey) return;
        lastRoomsRenderKey = nextKey;
        if (!rRes.rooms.length) {
            tbody.innerHTML = '<tr><td colspan="7" style="color:#8ea0ba;text-align:center">Chưa có phòng nào trong kênh này — Hãy bấm "+ Tạo Phòng"</td></tr>';
            return;
        }
        tbody.innerHTML = rRes.rooms.map(r => `
            <tr>
                <td>#${r.num}</td>
                <td><strong>${esc(r.name)}</strong></td>
                <td>${esc(modeLabel(r.mode))}${r.mode === 'td' ? ` · ${esc(tdRuleLabel(r.tdRule))}` : ''}</td>
                <td>${esc(mapLabel(r.map))}</td>
                <td>${r.playerCount ?? r.members.length}/${r.maxPlayers} (+${r.bots} Bot)</td>
                <td><span class="room-state">${r.state === 'playing' ? 'Đang bắn' : 'Đang chờ'}</span></td>
                <td><button type="button" class="btn-primary sm" data-join-room="${esc(r.id)}">Vào phòng</button></td>
            </tr>
        `).join('');
        document.querySelectorAll<HTMLButtonElement>('[data-join-room]').forEach((btn) => {
            btn.addEventListener('click', () => joinRoom(btn.dataset.joinRoom!));
        });
    } catch { /* ignore */ } finally {
        refreshingRooms = false;
    }
}

let roomListAutoRefreshStarted = false;
function startRoomListAutoRefresh() {
    if (roomListAutoRefreshStarted) return;
    roomListAutoRefreshStarted = true;
    window.setInterval(() => {
        if (
            !token || !user || document.hidden || launchingMatch
            || $('portal').hidden || activeNav !== 'rooms'
            || $('room-browser').hidden || !$('game').hidden
        ) {
            return;
        }
        void refreshRooms();
    }, 5000);
    document.addEventListener('visibilitychange', () => {
        if (
            !document.hidden && token && user && !launchingMatch
            && !$('portal').hidden && activeNav === 'rooms'
            && !$('room-browser').hidden && $('game').hidden
        ) {
            void refreshRooms();
        }
    });
}
startRoomListAutoRefresh();

function openCreateRoomModal() {
    const m = $<HTMLSelectElement>('cr-mode').value;
    const crRuleWrap = document.getElementById('cr-td-rule-wrap');
    if (crRuleWrap) crRuleWrap.hidden = m !== 'td';
    $('create-room-box').hidden = false;
    $<HTMLInputElement>('cr-name').focus();
}

function closeCreateRoomModal() {
    $('create-room-box').hidden = true;
}

$('btn-open-create-room').addEventListener('click', openCreateRoomModal);
$('btn-cancel-create').addEventListener('click', closeCreateRoomModal);
document.getElementById('btn-close-create')?.addEventListener('click', closeCreateRoomModal);
$('create-room-box').addEventListener('click', (e) => {
    if (e.target === $('create-room-box')) closeCreateRoomModal();
});
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('create-room-box').hidden) {
        closeCreateRoomModal();
    }
});
$('btn-confirm-create').addEventListener('click', async () => {
    try {
        const modeVal = $<HTMLSelectElement>('cr-mode').value;
        const botsRaw = $<HTMLInputElement>('cr-bots').value;
        const res = await api<{ room: Room }>('/api/rooms', {
            channelId: activeChannelId,
            name: $<HTMLInputElement>('cr-name').value.trim(),
            mode: modeVal,
            tdRule: modeVal === 'td' ? $<HTMLSelectElement>('cr-td-rule').value : 'kill_40',
            map: $<HTMLSelectElement>('cr-map').value,
            bots: botsRaw === '' ? 6 : Number(botsRaw),
        });
        closeCreateRoomModal();
        currentRoom = res.room;
        renderRoomWait();
    } catch (err) {
        showToast((err as Error).message);
    }
});

async function joinRoom(roomId: string) {
    try {
        const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(roomId)}/join`, {});
        currentRoom = res.room;
        renderRoomWait();
    } catch (err) {
        showToast((err as Error).message);
    }
}

$('btn-leave-room').addEventListener('click', async () => {
    if (currentRoom) {
        await api(`/api/rooms/${encodeURIComponent(currentRoom.id)}/leave`, {}).catch(() => undefined);
    }
    currentRoom = null;
    $('room-wait').hidden = true;
    setRoomSidebarMode(false);
    $('room-browser').hidden = false;
    await refreshRooms();
});

function renderRoomWait() {
    if (!currentRoom) return;
    $('room-browser').hidden = true;
    $('room-wait').hidden = false;
    setRoomSidebarMode(true);
    updateRoomSidebarInfo(currentRoom);
    const isHost = Boolean(user && currentRoom.host === user.displayName);
    const isPlaying = currentRoom.state === 'playing';
    const myMember = currentRoom.members.find(m => m.username === user?.displayName);
    const ruleText = currentRoom.mode === 'td' ? ` · ${tdRuleLabel(currentRoom.tdRule)}` : '';
    const stateLabel = isPlaying ? 'Đang bắn (Bấm Tham gia để vào game)' : 'Đang chờ';
    $('rw-title').textContent = `Phòng #${currentRoom.num}: ${currentRoom.name}`;
    $('rw-subtitle').textContent = `Trưởng phòng: ${currentRoom.host} · ${modeLabel(currentRoom.mode)}${ruleText} · ${mapLabel(currentRoom.map)} · ${stateLabel}`;
    const mapObj = catalog?.maps.find(m => m.id === currentRoom!.map);
    const rwThumb = document.getElementById('rw-map-thumb') as HTMLImageElement | null;
    if (rwThumb) {
        rwThumb.hidden = false;
        rwThumb.src = mapObj?.loadingImage || '/rez-ui/UI_Loading/default_tactical.png';
    }
    const rwMapName = document.getElementById('rw-map-name');
    if (rwMapName) rwMapName.textContent = mapObj?.label || currentRoom.map;
    const rwModeName = document.getElementById('rw-mode-name');
    if (rwModeName) rwModeName.textContent = `${modeLabel(currentRoom.mode)}${ruleText}`;
    $<HTMLSelectElement>('rw-mode').value = currentRoom.mode;
    const rwRuleWrap = document.getElementById('rw-td-rule-wrap');
    if (rwRuleWrap) rwRuleWrap.hidden = currentRoom.mode !== 'td';
    $<HTMLSelectElement>('rw-td-rule').value = currentRoom.tdRule || 'kill_40';
    populateMapsForMode('rw-map', currentRoom.mode, currentRoom.map);
    $<HTMLInputElement>('rw-bots').value = String(currentRoom.bots);

    $<HTMLSelectElement>('rw-mode').disabled = !isHost;
    $<HTMLSelectElement>('rw-td-rule').disabled = !isHost;
    $<HTMLSelectElement>('rw-map').disabled = !isHost;
    $<HTMLInputElement>('rw-bots').disabled = !isHost;

    const actionBtn = $<HTMLButtonElement>('btn-start-match');
    actionBtn.disabled = launchingMatch;
    actionBtn.classList.remove('mode-ready', 'mode-ready-cancel', 'mode-join');
    if (isPlaying) {
        actionBtn.dataset.action = 'join-game';
        actionBtn.classList.add('mode-join');
        actionBtn.setAttribute('aria-label', 'Vào game');
        actionBtn.title = 'Trận đấu đã bắt đầu — Bấm để vào game';
        actionBtn.textContent = 'THAM GIA';
    } else if (isHost) {
        actionBtn.dataset.action = 'start';
        actionBtn.setAttribute('aria-label', 'Bắt đầu game');
        actionBtn.title = 'Bắt đầu trận đấu';
        actionBtn.textContent = 'BẮT ĐẦU GAME';
    } else if (myMember?.ready) {
        actionBtn.dataset.action = 'unready';
        actionBtn.classList.add('mode-ready-cancel');
        actionBtn.setAttribute('aria-label', 'Bỏ sẵn sàng');
        actionBtn.title = 'Hủy trạng thái sẵn sàng';
        actionBtn.textContent = 'BỎ SẴN SÀNG';
    } else {
        actionBtn.dataset.action = 'ready';
        actionBtn.classList.add('mode-ready');
        actionBtn.setAttribute('aria-label', 'Sẵn sàng');
        actionBtn.title = 'Bấm Sẵn sàng để chuẩn bị vào trận';
        actionBtn.textContent = 'SẴN SÀNG';
    }

    const addBotBl = document.getElementById('btn-add-bot-bl') as HTMLButtonElement | null;
    const addBotGr = document.getElementById('btn-add-bot-gr') as HTMLButtonElement | null;
    if (addBotBl) addBotBl.hidden = !isHost;
    if (addBotGr) addBotGr.hidden = !isHost;

    const bl = currentRoom.members.filter(m => m.team === 1);
    const gr = currentRoom.members.filter(m => m.team === 2);
    const botsBl = (currentRoom.botList || []).filter(b => b.team === 1);
    const botsGr = (currentRoom.botList || []).filter(b => b.team === 2);

    const renderMember = (m: Room['members'][0]) => {
        const me = m.username === user?.displayName;
        const badge = m.isHost
            ? '<span class="role-tag host">Trưởng phòng</span>'
            : (m.ready
                ? '<span class="role-tag player">Sẵn sàng</span>'
                : '<span class="role-tag waiting">Đang chờ</span>');
        const hostActions = isHost && !m.isHost
            ? `<button type="button" class="btn-slot-host" data-transfer-host="${esc(m.username)}" title="Chuyển quyền trưởng phòng">Nhường</button>`
              + `<button type="button" class="btn-slot-kick" data-kick-player="${esc(m.username)}">Kick</button>`
            : '';
        return `<li class="${me ? 'me' : ''}">`
            + `<span class="slot-left"><strong>${esc(m.username)}</strong></span>`
            + `<span class="slot-right">${badge}${hostActions}</span>`
            + `</li>`;
    };
    const renderBot = (b: { id: string; name: string; team: number }) => {
        const kickBtn = isHost
            ? `<button type="button" class="btn-slot-kick" data-kick-bot="${esc(b.id)}">Kick</button>`
            : '';
        return `<li class="bot">`
            + `<span class="slot-left"><span class="role-tag bot">BOT</span><span>${esc(b.name)}</span></span>`
            + `<span class="slot-right">${kickBtn}</span>`
            + `</li>`;
    };

    const blHtml = bl.map(renderMember).join('') + botsBl.map(renderBot).join('');
    const grHtml = gr.map(renderMember).join('') + botsGr.map(renderBot).join('');
    $('rw-bl-list').innerHTML = blHtml || '<li style="color:#7e8fa8">Trống — Bấm "+ Thêm Bot" hoặc "Chọn phe BL"</li>';
    $('rw-gr-list').innerHTML = grHtml || '<li style="color:#7e8fa8">Trống — Bấm "+ Thêm Bot" hoặc "Chọn phe GR"</li>';

    document.querySelectorAll<HTMLButtonElement>('[data-kick-bot]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!currentRoom) return;
            try {
                const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/kick-bot`, {
                    botId: btn.dataset.kickBot,
                });
                currentRoom = res.room;
                playUiSound('CORE/UI_NOTIFY.wav', 0.45);
                renderRoomWait();
            } catch (err) { showToast((err as Error).message); }
        });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-kick-player]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!currentRoom) return;
            const target = btn.dataset.kickPlayer!;
            try {
                const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/kick-player`, {
                    username: target,
                });
                currentRoom = res.room;
                playUiSound('CORE/UI_NOTIFY.wav', 0.55);
                renderRoomWait();
                showToast(`Đã kick ${target} khỏi phòng!`);
            } catch (err) { showToast((err as Error).message); }
        });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-transfer-host]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!currentRoom) return;
            const target = btn.dataset.transferHost!;
            try {
                const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/transfer-host`, {
                    username: target,
                });
                currentRoom = res.room;
                renderRoomWait();
                showToast(`Đã chuyển quyền trưởng phòng cho ${target}!`);
            } catch (err) { showToast((err as Error).message); }
        });
    });

    renderRoomBagPreview();
}

function renderRoomBagPreview() {
    if (!user) return;
    const bag = user.bags[user.activeBag || 1] || {};
    const slots: [string, string | undefined][] = [
        ['Chính', bag.main],
        ['Phụ', bag.minor],
        ['Cận chiến', bag.near],
        ['Ném', bag.throw],
    ];
    $('rw-bag-preview').innerHTML = slots.map(([label, wid]) => {
        const w = wpnById(wid);
        return `<div class="bag-mini">${w ? `<img src="${esc(wpnThumb(w))}" alt="">` : ''}<div><small style="color:#8ea0ba;display:block">${label}</small><strong>${esc(w?.name || 'Trống')}</strong></div></div>`;
    }).join('');
}

$('btn-join-bl').addEventListener('click', async () => {
    if (!currentRoom) return;
    const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/team`, { team: 1 });
    currentRoom = res.room;
    renderRoomWait();
});
$('btn-join-gr').addEventListener('click', async () => {
    if (!currentRoom) return;
    const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/team`, { team: 2 });
    currentRoom = res.room;
    renderRoomWait();
});

for (const [btnId, teamNum] of [['btn-add-bot-bl', 1], ['btn-add-bot-gr', 2]] as const) {
    document.getElementById(btnId)?.addEventListener('click', async () => {
        if (!currentRoom) return;
        try {
            const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/add-bot`, { team: teamNum });
            currentRoom = res.room;
            playUiSound('CORE/UI_NOTIFY.wav', 0.45);
            renderRoomWait();
        } catch (err) { showToast((err as Error).message); }
    });
}

let launchingMatch = false;
let roomSyncStarted = false;
function startRoomSyncLoop() {
    if (roomSyncStarted) return;
    roomSyncStarted = true;
    window.setInterval(async () => {
        if (!token || !user || !currentRoom || launchingMatch || $('room-wait').hidden || !$('game').hidden) return;
        const prevState = currentRoom.state;
        const prevMe = currentRoom.members.find(m => m.username === user?.displayName);
        try {
            const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}`);
            const stillIn = res.room.members.some(m => m.username === user?.displayName);
            if (!stillIn) {
                currentRoom = null;
                $('room-wait').hidden = true;
                setRoomSidebarMode(false);
                $('room-browser').hidden = false;
                showToast('Bạn đã bị trưởng phòng mời khỏi phòng!', 4500);
                await refreshRooms();
                return;
            }
            currentRoom = res.room;
            renderRoomWait();
            const nextMe = res.room.members.find(m => m.username === user?.displayName);
            if (prevState !== 'playing' && res.room.state === 'playing' && nextMe && !nextMe.isHost && prevMe?.ready && !launchingMatch) {
                showToast('Trưởng phòng đã bắt đầu trận đấu — Đang vào game…');
                void enterMatchWithEndpoint('join-game');
            }
        } catch {
            currentRoom = null;
            $('room-wait').hidden = true;
            setRoomSidebarMode(false);
            $('room-browser').hidden = false;
            await refreshRooms();
        }
    }, 1500);
}
startRoomSyncLoop();

for (const id of ['rw-mode', 'rw-td-rule', 'rw-map', 'rw-bots']) {
    $(id).addEventListener('change', async () => {
        if (!currentRoom) return;
        const nextMode = $<HTMLSelectElement>('rw-mode').value;
        if (id === 'rw-mode') {
            populateMapsForMode('rw-map', nextMode, currentRoom.map);
        }
        const botsRaw = $<HTMLInputElement>('rw-bots').value;
        try {
            const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/settings`, {
                mode: nextMode,
                tdRule: $<HTMLSelectElement>('rw-td-rule').value,
                map: $<HTMLSelectElement>('rw-map').value,
                bots: botsRaw === '' ? 6 : Number(botsRaw),
            });
            currentRoom = res.room;
            renderRoomWait();
        } catch (err) {
            showToast((err as Error).message);
            renderRoomWait();
        }
    });
}

$<HTMLSelectElement>('rw-bag').addEventListener('change', async () => {
    const bagNum = Number($<HTMLSelectElement>('rw-bag').value);
    const res = await api<{ user: UserProfile }>('/api/bag/active', { bagNum });
    user = res.user;
    renderProfile();
    if (currentRoom) updateRoomSidebarInfo(currentRoom);
});

// ---- STORAGE & BAG 1-7 ----
function renderStorage() {
    if (!user || !catalog) return;
    $('bag-tabs').innerHTML = [1, 2, 3, 4, 5, 6, 7].map(i =>
        `<button type="button" class="bag-tab ${i === selectedBagEdit ? 'active' : ''}" data-bag-tab="${i}" title="Balo ${i}">${i}</button>`,
    ).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-bag-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedBagEdit = Number(btn.dataset.bagTab);
            renderStorage();
        });
    });

    const curBag = user.bags[selectedBagEdit] || {};
    const slotLabels: [keyof BagSlots, string][] = [
        ['main', 'Vũ Khí Chính'],
        ['minor', 'Vũ Khí Phụ'],
        ['near', 'Cận Chiến'],
        ['throw', 'Lựu Đạn'],
    ];
    const activeChar = (catalog.characters || []).find(c => c.id === (user?.activeCharacter || 'SWAT')) || catalog.characters?.[0];
    $('bag-slots-view').innerHTML = (activeChar
        ? `<div class="bag-slot-card" style="border-color:rgba(255,179,56,0.45)"><div class="bag-slot-thumb"><img src="${esc(activeChar.portrait)}" alt=""></div><div><small>Nhân Vật Xuất Trận</small><strong>${esc(activeChar.name)}</strong></div></div>`
        : '')
        + slotLabels.map(([k, lbl]) => {
            const w = wpnById(curBag[k]);
            return `<div class="bag-slot-card"><div class="bag-slot-thumb">${w ? `<img src="${esc(wpnThumb(w))}" alt="">` : '<span class="slot-empty">Trống</span>'}</div><div><small>${lbl}</small><strong>${esc(w?.name || 'Trống')}</strong></div></div>`;
        }).join('') + `<button id="btn-set-active-bag" type="button" class="btn-primary sm" style="margin-top:6px">Đặt Balo ${selectedBagEdit} làm Balo chính</button>`;

    $('btn-set-active-bag').addEventListener('click', async () => {
        const res = await api<{ user: UserProfile }>('/api/bag/active', { bagNum: selectedBagEdit });
        user = res.user;
        renderProfile();
        showToast(`Đã chọn Balo ${selectedBagEdit} làm Balo xuất trận!`);
    });

    if (storageFilter === 'role') {
        const ownedChars = new Set((user.ownedCharacters || ['SWAT', 'OMOH']).map(x => x.toLowerCase()));
        const chars = (catalog.characters || []).filter(c => ownedChars.has(c.id.toLowerCase()));
        $('storage-grid').innerHTML = chars.map((c) => {
            const isActive = (user!.activeCharacter || 'SWAT').toLowerCase() === c.id.toLowerCase();
            return `
                <div class="inv-card ${c.isRare ? 'vip' : ''}">
                    <div class="inv-card-media">
                        <span class="inv-type-tag">CHAR</span>
                        <img src="${esc(c.portrait)}" alt="${esc(c.name)}">
                        ${isActive ? '<span class="inv-bag-badge">Đang dùng</span>' : ''}
                    </div>
                    <div class="inv-card-meta">
                        <div class="inv-title">${esc(c.name)}</div>
                        <div class="inv-stats">${esc(c.sex)} · ${c.isRare ? 'VIP / Báu Vật' : 'Cơ bản'}</div>
                        <div class="inv-actions">
                            ${isActive
                                ? '<span class="owned-badge">✓ Đang xuất trận</span>'
                                : `<button type="button" class="equip" data-use-char="${esc(c.id)}">Chọn nhân vật</button>`}
                        </div>
                    </div>
                </div>
            `;
        }).join('') || '<p style="color:#8ea0ba">Chưa có nhân vật nào.</p>';

        document.querySelectorAll<HTMLButtonElement>('[data-use-char]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const res = await api<{ user: UserProfile }>('/api/character/active', { characterId: btn.dataset.useChar });
                user = res.user;
                playUiSound('CORE/UI_NOTIFY.wav', 0.6);
                renderProfile();
                renderStorage();
                showToast(`Đã chọn nhân vật: ${btn.dataset.useChar}!`);
            });
        });
        return;
    }

    const ownedSet = new Set(user.ownedWeapons.map(x => x.toLowerCase()));
    const treasureSet = new Set(user.treasureWeapons.map(x => x.toLowerCase()));
    const list = catalog.allWeapons.filter((w) => {
        if (!ownedSet.has(w.id.toLowerCase())) return false;
        if (storageFilter === 'treasure') return treasureSet.has(w.id.toLowerCase()) || w.isHero || w.isCapsule;
        if (storageFilter !== 'all') return String(w.slot) === storageFilter;
        return true;
    });

    $('storage-grid').innerHTML = list.map((w) => {
        const bags = findEquippedBags(w.id);
        const inSelected = bags.includes(selectedBagEdit);
        const prevBag = bags[0] || 0;
        const bagLabel = prevBag ? `Ba lô ${prevBag}` : '';
        const actionBtn = inSelected
            ? `<button type="button" data-unequip-slot="${w.slot}">Tháo khỏi Balo ${selectedBagEdit}</button>`
            : `<button type="button" class="equip" data-equip-id="${esc(w.id)}" data-equip-slot="${w.slot}" data-prev-bag="${prevBag}">${prevBag ? `Chuyển sang Balo ${selectedBagEdit}` : `Lắp Balo ${selectedBagEdit}`}</button>`;
        return `
            <div class="inv-card ${w.isHero || w.isCapsule ? 'vip' : ''}">
                <div class="inv-card-media">
                    <span class="inv-type-tag">${wpnTypeLabel(w)}</span>
                    <img src="${esc(wpnThumb(w))}" alt="${esc(w.name)}">
                    ${bagLabel ? `<span class="inv-bag-badge">${bagLabel}</span>` : ''}
                </div>
                <div class="inv-card-meta">
                    <div class="inv-title">${esc(w.name)}</div>
                    <div class="inv-stats">Đạn ${w.clip}/${w.reserve} · DMG x${w.dmgMult}</div>
                    <div class="inv-actions">${actionBtn}</div>
                </div>
            </div>
        `;
    }).join('') || '<p style="color:#8ea0ba">Chưa có vật phẩm nào trong mục này.</p>';

    document.querySelectorAll<HTMLButtonElement>('[data-equip-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const wid = btn.dataset.equipId!;
            const slotNum = Number(btn.dataset.equipSlot);
            const prevBag = Number(btn.dataset.prevBag || 0);
            const key = slotNum === 1 ? 'main' : slotNum === 2 ? 'minor' : slotNum === 3 ? 'near' : 'throw';
            const res = await api<{ user: UserProfile }>('/api/bag/save', {
                bagNum: selectedBagEdit,
                slots: { [key]: wid },
                activeBag: selectedBagEdit,
            });
            user = res.user;
            playUiSound('CORE/UI_NOTIFY.wav', 0.55);
            renderProfile();
            renderStorage();
            const wName = wpnById(wid)?.name || wid;
            showToast(prevBag && prevBag !== selectedBagEdit
                ? `Đã chuyển ${wName} từ Balo ${prevBag} sang Balo ${selectedBagEdit}!`
                : `Đã lắp ${wName} vào Balo ${selectedBagEdit}!`);
        });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-unequip-slot]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const slotNum = Number(btn.dataset.unequipSlot);
            const key = slotNum === 1 ? 'main' : slotNum === 2 ? 'minor' : slotNum === 3 ? 'near' : 'throw';
            const res = await api<{ user: UserProfile }>('/api/bag/save', {
                bagNum: selectedBagEdit,
                slots: { [key]: '' },
            });
            user = res.user;
            playUiSound('CORE/UI_NOTIFY.wav', 0.45);
            renderProfile();
            renderStorage();
            showToast(`Đã tháo trang bị khỏi Balo ${selectedBagEdit}!`);
        });
    });
}

document.querySelectorAll<HTMLButtonElement>('[data-st-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
        storageFilter = btn.dataset.stFilter || 'all';
        document.querySelectorAll('[data-st-filter]').forEach(b => b.classList.toggle('active', b === btn));
        renderStorage();
    });
});

// ---- SHOP ----
function renderShop() {
    if (!user || !catalog) return;
    if (shopFilter === 'role') {
        const ownedChars = new Set((user.ownedCharacters || ['SWAT', 'OMOH']).map(x => x.toLowerCase()));
        $('shop-grid').innerHTML = (catalog.characters || []).map((c) => {
            const owned = ownedChars.has(c.id.toLowerCase());
            const actions = owned
                ? '<div class="owned-badge">✓ Đã sở hữu</div>'
                : [
                    c.gpPrice > 0 ? `<button type="button" class="buy-gp" data-buy-char="${esc(c.id)}" data-cur="gp">${c.gpPrice.toLocaleString()} GP</button>` : '',
                    c.vcoinPrice > 0 ? `<button type="button" class="buy-vc" data-buy-char="${esc(c.id)}" data-cur="vcoin">${c.vcoinPrice} Vcoin</button>` : '',
                ].join('');
            return `
                <div class="wpn-card ${c.isRare ? 'vip' : ''}">
                    <div class="wpn-img-wrap"><img src="${esc(c.portrait)}" alt="${esc(c.name)}"></div>
                    <div class="wpn-title">${esc(c.name)}</div>
                    <div class="wpn-stats"><span>${esc(c.sex)}</span><span>${esc(c.desc.slice(0, 26))}…</span></div>
                    <div class="wpn-actions">${actions}</div>
                </div>
            `;
        }).join('');

        document.querySelectorAll<HTMLButtonElement>('[data-buy-char]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    const res = await api<{ user: UserProfile; character: CharacterItem }>('/api/shop/buy-character', {
                        characterId: btn.dataset.buyChar,
                        currency: btn.dataset.cur,
                    });
                    user = res.user;
                    playUiSound('CORE/PICKUP.wav', 0.7);
                    renderProfile();
                    renderShop();
                    renderStorage();
                    showToast(`Mua thành công nhân vật ${res.character.name}!`);
                } catch (err) {
                    showToast((err as Error).message);
                }
            });
        });
        return;
    }

    const ownedSet = new Set(user.ownedWeapons.map(x => x.toLowerCase()));
    const list = catalog.allWeapons.filter(w =>
        !w.isHero && !w.isCapsule && (shopFilter === 'all' || String(w.slot) === shopFilter),
    );

    $('shop-grid').innerHTML = list.map((w) => {
        const owned = ownedSet.has(w.id.toLowerCase());
        const actions = owned
            ? '<div class="owned-badge">✓ Đã sở hữu</div>'
            : `<button type="button" class="buy-gp" data-buy-id="${esc(w.id)}" data-cur="gp">${w.gpPrice.toLocaleString()} GP</button>`;

        return `
            <div class="wpn-card">
                <div class="wpn-img-wrap"><img src="${esc(wpnThumb(w))}" alt="${esc(w.name)}"></div>
                <div class="wpn-title">${esc(w.name)}</div>
                <div class="wpn-stats"><span>Đạn: ${w.clip}/${w.reserve}</span><span>DMG x${w.dmgMult}</span></div>
                <div class="wpn-actions">${actions}</div>
            </div>
        `;
    }).join('');

    document.querySelectorAll<HTMLButtonElement>('[data-buy-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            try {
                const res = await api<{ user: UserProfile; weapon: WeaponItem }>('/api/shop/buy', {
                    weaponId: btn.dataset.buyId,
                    currency: btn.dataset.cur,
                });
                user = res.user;
                playUiSound('CORE/PICKUP.wav', 0.7);
                renderProfile();
                renderShop();
                renderStorage();
                showToast(`Mua thành công: ${res.weapon.name}!`);
            } catch (err) {
                showToast((err as Error).message);
            }
        });
    });
}

document.querySelectorAll<HTMLButtonElement>('[data-sh-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
        shopFilter = btn.dataset.shFilter || 'all';
        document.querySelectorAll('[data-sh-filter]').forEach(b => b.classList.toggle('active', b === btn));
        renderShop();
    });
});

document.getElementById('btn-shop-to-gacha')?.addEventListener('click', () => {
    switchPortalTab('gacha');
});

// ---- GACHA / QUAY BÁU VẬT ----
const gachaController = new GachaController({
    getCatalog: () => catalog,
    getUser: () => user,
    wpnThumb: (w) => wpnThumb(w as WeaponItem),
    wpnById: (id) => wpnById(id),
    spinApi: (capsuleId, count) => api<{ user: UserProfile; rewards: GachaReward[]; pity?: number }>('/api/gacha/spin', { capsuleId, count }),
    onAfterSpin: (nextUser) => {
        user = nextUser as UserProfile;
        renderProfile();
        renderStorage();
        renderShop();
    },
});

function renderGacha() {
    gachaController.render();
}

// ---- START / READY / JOIN MATCH ----
async function enterMatchWithEndpoint(endpoint: 'start' | 'join-game') {
    if (!currentRoom || !user || launchingMatch) return;
    launchingMatch = true;
    const btn = $<HTMLButtonElement>('btn-start-match');
    btn.disabled = true;
    $('portal-error').hidden = true;
    if (fullscreenInput.checked && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => undefined);
    }
    try {
        const res = await api<{ room: Room; status: Status }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/${endpoint}`, {});
        currentRoom = res.room;
        const myMember = currentRoom.members.find(m => m.username === user!.displayName);
        const team = myMember?.team || 2;
        const bag = user.bags[user.activeBag || 1] || {};
        const tdRule = currentRoom.tdRule || res.status.tdRule || 'kill_40';
        await launchGame(res.status.map, team, bag, res.status.mode || currentRoom.mode, tdRule, currentRoom.id);
    } catch (err) {
        launchingMatch = false;
        $('loading').hidden = true;
        $('game').hidden = true;
        $('portal').hidden = false;
        $('portal-error').textContent = (err as Error).message;
        $('portal-error').hidden = false;
        renderRoomWait();
    }
}

$('btn-start-match').addEventListener('click', async () => {
    if (!currentRoom || !user || launchingMatch) return;
    const btn = $<HTMLButtonElement>('btn-start-match');
    const action = btn.dataset.action || 'start';
    if (action === 'ready' || action === 'unready') {
        btn.disabled = true;
        try {
            const res = await api<{ room: Room }>(`/api/rooms/${encodeURIComponent(currentRoom.id)}/ready`, {
                ready: action === 'ready',
            });
            currentRoom = res.room;
            playUiSound('CORE/UI_NOTIFY.wav', 0.5);
            renderRoomWait();
        } catch (err) {
            showToast((err as Error).message);
            renderRoomWait();
        }
        return;
    }
    await enterMatchWithEndpoint(action === 'join-game' ? 'join-game' : 'start');
});

async function launchGame(activeMap: string, team: number, bag: BagSlots, activeMode = 'td', activeTdRule = 'kill_40', roomId = '') {
    preloader.pauseForGame();
    if (!status?.assets) throw new Error('Thiếu gói tài nguyên valve.zip.');
    const assets = status.assets;
    const webid = crypto.randomUUID ? crypto.randomUUID().slice(0, 16) : String(Math.random()).slice(2, 14);
    const mapMeta = (catalog?.maps || []).find(m => m.id === activeMap);
    const mapTitle = mapMeta?.label || activeMap;
    const loadingBg = mapMeta?.loadingImage
        ? (mapMeta.loadingImage.startsWith('/') ? mapMeta.loadingImage : `/suic-ui/LOADING/${mapMeta.loadingImage}`)
        : '/suic-ui/LOADING/START.png';

    setLoading('Đang khởi tạo WebAssembly Engine…', `${mapTitle} (${activeMap})`, 0.03, mapTitle, loadingBg);
    const x = new Xash3DWebRTC(engineOptions(canvas));
    (window as unknown as { xash: Xash3DWebRTC }).xash = x;
    x.onTransportState = (state) => {
        if (state === 'lost') showToast('Mất kết nối máy chủ, đang kết nối lại…', 6000);
    };

    const [extras, mapBytes] = await Promise.all([
        fetchExtras(),
        loadMapBsp(activeMap),
        x.init(),
    ]);

    const FS = x.em!.FS;
    const { sink, stats } = createFsSink(FS);

    await loadAssets('/game/valve.zip', assets.version, assets.size, sink, (phase, done, total) => {
        const pct = done / total;
        const countStr = `${stats.files} / ${assets.files} files`;
        setLoading(phase === 'cache' ? 'Đang nạp dữ liệu từ cache…' : 'Đang tải dữ liệu game…', `${mb(done)} / ${mb(total)} · ${countStr}`, pct);
    });

    mountExtras(FS, extras);
    writeMapFile(FS, activeMap, mapBytes);

    const activeChar = (catalog?.characters || []).find(c => c.id === (user?.activeCharacter || 'SWAT'));
    const isFemale = /FATES|FOX|NGOCTRINH|SWITCHER|FURYGHOST_F|Nữ/i.test(`${activeChar?.id || ''} ${activeChar?.name || ''}`);
    if (activeChar?.armPrefix && activeChar?.handPrefix) {
        const tag = team === 1 ? 'BL' : 'GR';
        const fetchTex = async (url: string) => {
            try {
                const r = await fetch(url);
                return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
            } catch { return null; }
        };
        const [armBmp, handBmp] = await Promise.all([
            fetchTex(`/hand-tex/${encodeURIComponent(`${activeChar.armPrefix}_${tag}.bmp`)}`),
            fetchTex(`/hand-tex/${encodeURIComponent(`${activeChar.handPrefix}_${tag}.bmp`)}`),
        ]);
        for (const w of catalog?.allWeapons || []) {
            if (w.modelPath) patchMdlHands(FS, w.modelPath, armBmp, handBmp, isFemale, team);
        }
        patchMdlHands(FS, 'SUIC_MODELS/NEAR/DualKukri/PV-DualKukri.mdl', armBmp, handBmp, isFemale, team);
    }
    patchMdlHands(FS, 'SUIC_MODELS/NEAR/NANOKNIFE/PV-NANOKNIFE.mdl', null, null);
    patchMdlHands(FS, 'SUIC_MODELS/NEAR/Terminator/PV-Terminator.mdl', null, null);

    onEngineMapRequest(async (nextMap) => {
        try {
            const bsp = await loadMapBsp(nextMap);
            writeMapFile(FS, nextMap, bsp);
            queueCommands(x, ['retry']);
        } catch { /* */ }
    });

    const hud = new CrossFireHud(webid, x, {
        weapons: catalog?.allWeapons || [],
        maps: catalog?.maps || [],
        bags: user?.bags || {},
        activeBag: user?.activeBag || 1,
        playerName: user?.displayName || 'Chiến Binh',
        characterPortrait: activeChar?.portrait,
        characterId: activeChar?.id || 'SWAT',
        isFemale,
        map: activeMap,
        mode: activeMode,
        tdRule: activeTdRule,
        roomId,
        onMapSwitch: async (nextMap) => {
            try {
                const bsp = await loadMapBsp(nextMap);
                writeMapFile(FS, nextMap, bsp);
            } catch { /* */ }
        },
    });
    setLoading('Đang kết nối tới máy chủ trận đấu…');
    await x.connectTransport(15000, roomId);
    hud.connect();

    window.addEventListener('pagehide', () => {
        if (token) navigator.sendBeacon(`/api/rooms/leave-all?token=${encodeURIComponent(token)}`);
        try { queueCommands(x, ['disconnect']); } catch { /* */ }
        x.disconnectTransport();
    });

    setLoading('Đang vào trận đấu…');
    $('portal').hidden = true;
    $('game').hidden = false;
    await startEngine(x);
    enterGame(canvas);

    queueCommands(x, [
        ...playerCommands({
            name: user!.displayName,
            webid,
            team,
            bag,
            touch: touchInput.checked,
        }),
        `connect ${SERVER_ADDRESS}`,
    ]);

    // Send the selected bag & character after connecting (repeated a few times;
    // the server plugin only re-equips when the bag/role actually changes).
    const charId = activeChar?.id || 'SWAT';
    let bagSends = 0;
    const bagTimer = window.setInterval(() => {
        queueCommands(x, [bagCommand(bag), roleCommand(charId)]);
        if (++bagSends >= 15) clearInterval(bagTimer);
    }, 2000);
}

onEngineQuit(() => {
    allowUnload();
    location.reload();
});

onEngineAbort((reason) => {
    launchingMatch = false;
    const tail = engineLogTail().split('\n').slice(-15).join('\n');
    $('loading').hidden = true;
    $('game').hidden = true;
    $('portal').hidden = false;
    $('portal-error').textContent = `Engine dừng: ${reason}\n\n${tail}`;
    $('portal-error').hidden = false;
    renderRoomWait();
});

setupGameGuards(canvas, fullscreenInput);
touchInput.checked = defaultTouch();
syncMobileEnvironment();
window.addEventListener('resize', () => {
    syncMobileEnvironment();
    touchInput.checked = defaultTouch();
});
window.addEventListener('orientationchange', () => {
    window.setTimeout(() => syncMobileEnvironment(), 120);
});
document.getElementById('btn-mobile-fs')?.addEventListener('click', () => {
    void forceMobileFullscreenAndLandscape();
});
document.getElementById('btn-mobile-orient-go')?.addEventListener('click', () => {
    void forceMobileFullscreenAndLandscape();
});
document.getElementById('btn-mobile-orient-dismiss')?.addEventListener('click', () => {
    dismissMobileOrientPrompt();
});
document.getElementById('btn-mobile-layout-lobby')?.addEventListener('click', () => {
    openMobileLayoutEditor({
        onSave: async (layout: MobileLayoutConfig) => {
            if (token) {
                const res = await api<{ user: UserProfile }>('/api/mobile-layout', { layout }).catch(() => null);
                if (res?.user) user = res.user;
            }
            showToast('Đã lưu vị trí nút Mobile!');
        },
    });
});

// Auto restore login session
(async () => {
    if (token) {
        try {
            const res = await api<{ user: UserProfile }>('/api/auth/me');
            user = res.user;
            selectedBagEdit = user.activeBag || 1;
            await enterPortal();
            return;
        } catch {
            token = '';
            localStorage.removeItem(TOKEN_KEY);
        }
    }
})();
