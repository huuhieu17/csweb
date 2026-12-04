import { esc, allowUnload, showToast } from './ui';
import { bagCommand, queueCommands } from './engine';
import type { Xash3DWebRTC } from './net';
import { MobileControlsOverlay, openMobileLayoutEditor, type MobileLayoutConfig } from './mobile-controls';

export type PlayerRow = {
    uid: number;
    name: string;
    team: string;
    frags: number;
    deaths: number;
    bot: boolean;
};

export type BagSlots = {
    main?: string;
    minor?: string;
    near?: string;
    throw?: string;
};

export type HudCatalogWeapon = {
    id: string;
    name: string;
    selectIcon?: string;
    ammoIcon?: string;
    killIcon?: string;
};

export type MatchReward = {
    won: boolean;
    kills: number;
    deaths: number;
    gpGain: number;
    expGain: number;
    totalGp: number;
    totalExp: number;
    oldRank: string;
    newRank: string;
    leveledUp: boolean;
};

type HudEvent =
    | { type: 'init'; map: string; mode: string; tdRule?: string; teamScore: { BL: number; GR: number }; roundTime: number; roundTimeAt: number; players: PlayerRow[] }
    | { type: 'uid'; uid: number; name: string }
    | { type: 'map'; map: string; mode: string }
    | { type: 'newround' }
    | { type: 'hp'; hp: number }
    | { type: 'ap'; ap: number }
    | { type: 'weapon'; id: number; name: string; clip: number }
    | { type: 'cfweapon'; weaponId: string; name: string; slot: number }
    | { type: 'ammo'; ammoId: number; amount: number }
    | { type: 'teamScore'; BL: number; GR: number }
    | { type: 'roundTime'; seconds: number; at: number }
    | { type: 'players'; players: PlayerRow[] }
    | { type: 'bar'; duration: number }
    | { type: 'death'; killerId: number; killerName: string; killerTeam: number; victimId: number; victimName: string; victimTeam: number; headshot: boolean; weapon: string }
    | { type: 'cfmode'; mode: string; event: string; arg1: string; arg2: string }
    | { type: 'zstats'; total: number; zombies: number; humans: number; heroes: number; heroMax: number; infectPct: number; heroUnlocked: boolean }
    | { type: 'zsense'; pitch: number; yaw: number; eye: number[]; targets: { uid: number; isHero: boolean; x: number; y: number; z: number; name: string }[] }
    | { type: 'zskill'; state: string; seconds: number; kind: string }
    | { type: 'rolevoice'; kind: string; dmg: number }
    | { type: 'grethrow'; wId: number; team: number }
    | { type: 'respawn'; seconds: number }
    | { type: 'chat'; sender: string; team: string; scope: 'all' | 'team'; text: string; ts?: number }
    | { type: 'matchend'; mode: string; winTeam: string; score1: number; score2: number; players: PlayerRow[]; reward: MatchReward | null }
    | { type: 'radar'; x: number; y: number; yaw: number; items: { uid: number; alive: boolean; role: number; x: number; y: number; c4: boolean }[] }
    | { type: 'metahook'; uid: number; args: (string | number)[] };

type CfSettings = {
    xhStyle: 'classic' | 'tight' | 'dot';
    xhColor: string;
    xhSize: number;
    sens: number;
    vol: number;
    bright: number;
    fov: number;
};

const DEFAULT_SETTINGS: CfSettings = {
    xhStyle: 'classic',
    xhColor: '#2eff59',
    xhSize: 1.0,
    sens: 2.5,
    vol: 0.8,
    bright: 3.4,
    fov: 76,
};

function loadCfSettings(): CfSettings {
    try {
        const raw = localStorage.getItem('cfsteve:settings');
        if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return { ...DEFAULT_SETTINGS };
}

const FALLBACK_AMMO_ICONS: Record<string, string> = {
    'AK-47': '/suic-ui/AMMOICON/ICON/AK47_LINE.png',
    'M4A1': '/suic-ui/AMMOICON/ICON/M4A1_LINE.png',
    'AWP': '/suic-ui/AMMOICON/ICON/AWM_LINE.png',
    'DESERT EAGLE': '/suic-ui/AMMOICON/ICON/DEAGLE_LINE.png',
    'C4': '/suic-ui/AMMOICON/ICON/C4_LINE.png',
    'HE GRENADE': '/suic-ui/AMMOICON/ICON/HEGRENADE_LINE.png',
    'FLASHBANG': '/suic-ui/AMMOICON/ICON/FLASHBANG_GOLD_LINE.png',
    'SMOKE': '/suic-ui/AMMOICON/ICON/Smoke_GoldPhoenix_LINE.png',
    'KNIFE': '/suic-ui/AMMOICON/ICON/KNIFE_LINE.png',
    'M249': '/suic-ui/AMMOICON/ICON/M249SPW_LINE.png',
    'USP': '/suic-ui/AMMOICON/ICON/USP-THOR_LINE.png',
    'GLOCK-18': '/suic-ui/AMMOICON/ICON/Glock18C_GSpirit_LINE.png',
};

const KILLFEED_ICON_MAP: Record<string, string> = {
    ak47: 'SHOT_WEAPON_AK47.png',
    m4a1: 'SHOT_WEAPON_M4A1.png',
    awp: 'SHOT_WEAPON_AWM.png',
    deagle: 'SHOT_WEAPON_DEAGLE.png',
    knife: 'SHOT_WEAPON_KNIFE.png',
    hegrenade: 'SHOT_WEAPON_HEGRENADE.png',
    grenade: 'SHOT_WEAPON_HEGRENADE.png',
};

const uiAudioPool = new Map<string, HTMLAudioElement>();
const uiAudioLastAt = new Map<string, number>();

export function playUiSound(relPath: string, volume = 0.7) {
    try {
        const now = performance.now();
        if (now - (uiAudioLastAt.get(relPath) || 0) < 65) return;
        uiAudioLastAt.set(relPath, now);
        let audio = uiAudioPool.get(relPath);
        if (!audio) {
            if (uiAudioPool.size > 36) {
                const firstKey = uiAudioPool.keys().next().value;
                if (firstKey) uiAudioPool.delete(firstKey);
            }
            audio = new Audio(`/suic-sound/${relPath}`);
            audio.preload = 'auto';
            uiAudioPool.set(relPath, audio);
        }
        audio.volume = volume;
        try { audio.currentTime = 0; } catch { /* ignore */ }
        audio.play().catch(() => undefined);
    } catch { /* ignore */ }
}

export class CrossFireHud {
    private ws?: WebSocket;
    private myUid = 0;
    private myTeam = 0;
    private hp = 100;
    private ap = 0;
    private weaponName = 'KNIFE';
    private cfWeaponId = '';
    private cfWeaponName = '';
    private clip = 0;
    private reserveAmmo = 0;
    private roundKills = 0;
    private firstKillUsed = false;
    private teamScore = { BL: 0, GR: 0 };
    private roundSeconds = 0;
    private roundUpdatedAt = Date.now();
    private players: PlayerRow[] = [];
    private killmarkTimer = 0;
    private bannerTimer = 0;
    private modeBannerTimer = 0;
    private c4Timer = 0;
    private c4EndsAt = 0;
    private barTimer = 0;
    private currentMap = '';
    private currentMode = 'td';
    private myRole = 0; // 0=Human, 1=Zombie, 2=Terminator, 3=Hero
    private heroEligible = false;
    private zskillTimer = 0;
    private onMapSwitch?: (map: string) => void;
    private tabOpen = false;
    private drawerOpen = false;
    private weaponLookup = new Map<string, HudCatalogWeapon>();
    private mapOverviewLookup = new Map<string, string>();
    private bags: Record<number, BagSlots> = {};
    private activeBag = 1;
    private previewBag = 1;
    private playerName = 'Chiến Binh';
    private characterPortrait = '/suic-ui/PLAYMAIN/ICON/HP_FBG_SWAT.png';
    private characterId = 'SWAT';
    private isFemale = false;
    private ambiAudio: HTMLAudioElement | null = null;
    private wasDead = false;
    private matchEnded = false;
    private escMenuOpen = false;
    private chatOpen = false;
    private chatScope: 'all' | 'team' = 'all';
    private respawnTimer = 0;
    private autoJoinRetries = 0;
    private lastAutoJoinAt = 0;
    private tdRule = 'kill_40';
    private roomId = '';
    private settings: CfSettings = loadCfSettings();
    private mobileControls: MobileControlsOverlay;

    constructor(
        private webid: string,
        private engine: Xash3DWebRTC,
        opts?: {
            onMapSwitch?: (map: string) => void;
            weapons?: HudCatalogWeapon[];
            maps?: { id: string; overviewImage?: string }[];
            bags?: Record<number, BagSlots>;
            activeBag?: number;
            playerName?: string;
            characterPortrait?: string;
            characterId?: string;
            isFemale?: boolean;
            map?: string;
            mode?: string;
            tdRule?: string;
            roomId?: string;
        },
    ) {
        this.onMapSwitch = opts?.onMapSwitch;
        for (const w of opts?.weapons || []) {
            this.weaponLookup.set(w.id.toLowerCase(), w);
        }
        for (const m of opts?.maps || []) {
            if (m.overviewImage) this.mapOverviewLookup.set(m.id.toLowerCase(), m.overviewImage);
        }
        this.bags = opts?.bags || {};
        this.activeBag = opts?.activeBag || 1;
        this.previewBag = this.activeBag;
        this.playerName = opts?.playerName || 'Chiến Binh';
        if (opts?.characterPortrait) this.characterPortrait = opts.characterPortrait;
        if (opts?.characterId) this.characterId = opts.characterId;
        if (opts?.isFemale !== undefined) this.isFemale = opts.isFemale;
        if (opts?.map) this.currentMap = opts.map;
        if (opts?.mode) this.currentMode = opts.mode;
        if (opts?.tdRule) this.tdRule = opts.tdRule;
        if (opts?.roomId) this.roomId = opts.roomId;
        this.bindKeys();
        this.bindEscMenu();
        this.bindChat();
        this.mobileControls = new MobileControlsOverlay(
            (cmd) => {
                try {
                    if (this.engine.em) this.engine.Cmd_ExecuteString(cmd);
                    else queueCommands(this.engine, [cmd]);
                } catch { /* ignore */ }
            },
            {
                onMenu: () => this.toggleEscMenu(),
                onBag: () => this.toggleDrawer(),
                onScore: () => {
                    const sb = document.getElementById('cf-scoreboard');
                    if (sb) {
                        if (sb.hidden) this.renderScoreboard();
                        sb.hidden = !sb.hidden;
                    }
                },
                onChat: () => this.openChat('all'),
                onSlot: (slot) => queueCommands(this.engine, [`cf_slot ${slot}`]),
            },
        );
        this.applySettingsVisual();
        this.renderStaticIdentity();
        this.renderModeMeta();
        this.renderRadar();
        this.renderBagModal();
        this.renderWeaponStatus();
        this.startTimerLoop();
    }

    connect() {
        const proto = location.protocol === 'https:' ? 'wss' : 'ws';
        const roomParam = this.roomId ? `&roomId=${encodeURIComponent(this.roomId)}` : '';
        const ws = new WebSocket(`${proto}://${location.host}/hud?webid=${encodeURIComponent(this.webid)}&user=${encodeURIComponent(this.playerName)}${roomParam}`);
        this.ws = ws;
        ws.onmessage = (ev) => {
            try {
                this.handleEvent(JSON.parse(ev.data) as HudEvent);
            } catch { /* ignore */ }
        };
        ws.onclose = () => {
            setTimeout(() => {
                if (this.ws === ws) this.connect();
            }, 2500);
        };
    }

    private bindKeys() {
        window.addEventListener('keydown', (e) => {
            const gameEl = document.getElementById('game');
            if (!gameEl || gameEl.hidden) return;
            if (this.matchEnded) return;
            if (e.code === 'KeyB' || e.code === 'F2') {
                e.preventDefault();
                this.toggleDrawer();
            }
            if (e.code === 'KeyE' && this.heroEligible && this.myRole === 0) {
                queueCommands(this.engine, ['ck_become_hero']);
            }
            if (e.code === 'KeyG' && (this.myRole === 1 || this.myRole === 2)) {
                queueCommands(this.engine, ['ck_zskill']);
            }
            if (!this.drawerOpen && !this.escMenuOpen && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4' || e.code === 'Digit5')) {
                e.preventDefault();
                e.stopImmediatePropagation();
                queueCommands(this.engine, [`cf_slot ${e.code.slice(5)}`]);
            }
        }, true);

        document.getElementById('cf-hero-prompt')?.addEventListener('click', () => {
            if (this.heroEligible && this.myRole === 0) {
                queueCommands(this.engine, ['ck_become_hero']);
            }
        });
        document.getElementById('cf-zskill-prompt')?.addEventListener('click', () => {
            if (this.myRole === 1 || this.myRole === 2) {
                queueCommands(this.engine, ['ck_zskill']);
            }
        });

        document.getElementById('cf-menu-btn')?.addEventListener('click', () => this.toggleDrawer());
        document.getElementById('cf-bag-prompt')?.addEventListener('click', () => this.toggleDrawer());
        document.getElementById('cf-drawer-close')?.addEventListener('click', () => this.toggleDrawer(false));

        document.querySelectorAll<HTMLButtonElement>('[data-bag]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.previewBag = Number(btn.dataset.bag || 1);
                this.renderBagModal();
            });
            btn.addEventListener('dblclick', () => {
                this.previewBag = Number(btn.dataset.bag || 1);
                this.equipSelectedBag();
            });
        });

        document.getElementById('cf-bag-confirm')?.addEventListener('click', () => this.equipSelectedBag());

        document.querySelectorAll<HTMLButtonElement>('[data-team-cmd]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cmd = btn.dataset.teamCmd;
                if (cmd) {
                    queueCommands(this.engine, ['slot10', cmd, ...(cmd.includes('6') ? [] : ['joinclass 1'])]);
                    this.toggleDrawer(false);
                }
            });
        });

        window.addEventListener('cf-select-bag', (ev) => {
            const num = Number((ev as CustomEvent<number>).detail || 0);
            if (this.drawerOpen && num >= 1 && num <= 7) {
                this.previewBag = num;
                this.renderBagModal();
                this.equipSelectedBag();
            }
        });

        document.getElementById('cf-leave-room')?.addEventListener('click', () => this.leaveMatchToLobby());
        document.getElementById('cf-matchend-exit')?.addEventListener('click', () => this.leaveMatchToLobby());
        document.getElementById('cf-settings-btn')?.addEventListener('click', () => this.toggleEscMenu(true));

        // Embedded/non-pointer-locked right-click fallback so bayonet melee & scope work even without pointer lock
        const canvas = document.getElementById('canvas') as HTMLCanvasElement | null;
        canvas?.addEventListener('mousedown', (e) => {
            if (e.button !== 2 || this.escMenuOpen || this.drawerOpen || this.matchEnded) return;
            if (document.pointerLockElement === canvas) return;
            queueCommands(this.engine, ['+attack2']);
            window.setTimeout(() => queueCommands(this.engine, ['-attack2']), 110);
        });
    }

    private bindEscMenu() {
        window.addEventListener('cf-open-esc', (ev) => {
            if (this.matchEnded) return;
            const force = Boolean((ev as CustomEvent<{ force?: boolean }>).detail?.force);
            if (this.drawerOpen && !force) {
                this.toggleDrawer(false);
                return;
            }
            this.toggleEscMenu(force ? true : undefined);
        });

        document.getElementById('cf-esc-resume')?.addEventListener('click', () => this.toggleEscMenu(false));
        document.getElementById('cf-esc-bag')?.addEventListener('click', () => {
            this.toggleEscMenu(false);
            this.toggleDrawer(true);
        });
        document.getElementById('cf-esc-respawn')?.addEventListener('click', () => {
            this.toggleEscMenu(false);
            const bag = this.bags[this.activeBag];
            const cmds = ['-showscores', 'slot10', 'hud_draw 1', 'ck_force_join'];
            if (bag) cmds.push(bagCommand(bag));
            queueCommands(this.engine, cmds);
            showToast('Đang đồng bộ lại đội và vào trận…');
        });
        document.getElementById('cf-esc-mobile-layout')?.addEventListener('click', () => {
            const menu = document.getElementById('cf-esc-menu');
            if (menu) menu.hidden = true;
            openMobileLayoutEditor({
                onSave: async (layout: MobileLayoutConfig) => {
                    const tok = localStorage.getItem('ckoggy:token') || '';
                    if (tok) {
                        await fetch('/api/mobile-layout', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                            body: JSON.stringify({ layout }),
                        }).catch(() => undefined);
                    }
                    showToast('Đã lưu bố cục nút Mobile!');
                },
                onClose: () => {
                    if (this.escMenuOpen && menu) menu.hidden = false;
                },
            });
        });
        document.getElementById('cf-esc-leave')?.addEventListener('click', () => this.leaveMatchToLobby());

        document.querySelectorAll<HTMLButtonElement>('[data-xh-style]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const style = (btn.dataset.xhStyle || 'classic') as CfSettings['xhStyle'];
                this.updateSettings({ xhStyle: style });
            });
        });
        document.querySelectorAll<HTMLButtonElement>('[data-xh-color]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.updateSettings({ xhColor: btn.dataset.xhColor || '#2eff59' });
            });
        });
        document.querySelectorAll<HTMLButtonElement>('[data-fov]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.updateSettings({ fov: Number(btn.dataset.fov || 76) });
            });
        });

        document.getElementById('esc-xh-size')?.addEventListener('input', (e) => {
            this.updateSettings({ xhSize: Number((e.target as HTMLInputElement).value || 1) });
        });
        document.getElementById('esc-sens')?.addEventListener('input', (e) => {
            this.updateSettings({ sens: Number((e.target as HTMLInputElement).value || 2.5) });
        });
        document.getElementById('esc-vol')?.addEventListener('input', (e) => {
            this.updateSettings({ vol: Number((e.target as HTMLInputElement).value || 0.8) });
        });
        document.getElementById('esc-bright')?.addEventListener('input', (e) => {
            this.updateSettings({ bright: Number((e.target as HTMLInputElement).value || 3.4) });
        });
    }

    private bindChat() {
        const hint = document.getElementById('cf-chat-hint');
        const scopeBtn = document.getElementById('cf-chat-scope');
        const sendBtn = document.getElementById('cf-chat-send');
        hint?.addEventListener('click', () => this.openChat('all'));
        scopeBtn?.addEventListener('click', () => this.toggleChatScope());
        sendBtn?.addEventListener('click', () => this.submitChat());
        window.addEventListener('cf-chat-open', (ev) => {
            if (this.matchEnded || this.escMenuOpen || this.drawerOpen) return;
            const scope = (ev as CustomEvent<{ scope?: 'all' | 'team' }>).detail?.scope === 'team' ? 'team' : 'all';
            this.openChat(scope);
        });
        window.addEventListener('cf-chat-submit', () => this.submitChat());
        window.addEventListener('cf-chat-close', () => this.closeChat(true));
        window.addEventListener('cf-chat-toggle-scope', () => this.toggleChatScope());
    }

    private toggleChatScope() {
        this.chatScope = this.chatScope === 'all' ? 'team' : 'all';
        const btn = document.getElementById('cf-chat-scope');
        if (btn) {
            btn.textContent = this.chatScope === 'team' ? 'ĐỘI' : 'TẤT CẢ';
            btn.classList.toggle('team', this.chatScope === 'team');
        }
        (document.getElementById('cf-chat-input') as HTMLInputElement | null)?.focus();
    }

    private openChat(scope: 'all' | 'team' = 'all') {
        if (this.matchEnded) return;
        this.mobileControls.releaseAll();
        this.chatOpen = true;
        this.chatScope = scope;
        const wrap = document.getElementById('cf-chat-wrap');
        const bar = document.getElementById('cf-chat-bar');
        const hint = document.getElementById('cf-chat-hint');
        const scopeBtn = document.getElementById('cf-chat-scope');
        const inp = document.getElementById('cf-chat-input') as HTMLInputElement | null;
        if (wrap) wrap.classList.add('open');
        if (bar) bar.hidden = false;
        if (hint) hint.hidden = true;
        if (scopeBtn) {
            scopeBtn.textContent = scope === 'team' ? 'ĐỘI' : 'TẤT CẢ';
            scopeBtn.classList.toggle('team', scope === 'team');
        }
        window.dispatchEvent(new CustomEvent('cf-unlock-chat'));
        if (inp) {
            inp.focus();
            inp.select();
        }
    }

    private closeChat(reLock = true) {
        if (!this.chatOpen) return;
        this.chatOpen = false;
        const wrap = document.getElementById('cf-chat-wrap');
        const bar = document.getElementById('cf-chat-bar');
        const hint = document.getElementById('cf-chat-hint');
        const inp = document.getElementById('cf-chat-input') as HTMLInputElement | null;
        if (wrap) wrap.classList.remove('open');
        if (bar) bar.hidden = true;
        if (hint) hint.hidden = false;
        if (inp) inp.blur();
        document.body.classList.remove('cf-chat-open');
        if (reLock && !this.escMenuOpen && !this.drawerOpen && !this.matchEnded) {
            window.dispatchEvent(new CustomEvent('cf-lock-pointer'));
        }
    }

    private submitChat() {
        const inp = document.getElementById('cf-chat-input') as HTMLInputElement | null;
        const text = (inp?.value || '').trim();
        if (inp) inp.value = '';
        if (text) {
            if (this.ws?.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({ type: 'chat', scope: this.chatScope, text }));
            } else {
                const team = this.myTeam === 1 ? 'BL' : (this.myTeam === 2 ? 'GR' : 'SPEC');
                this.appendChatMessage({ sender: this.playerName, team, scope: this.chatScope, text });
            }
        }
        this.closeChat(true);
    }

    private appendChatMessage(ev: { sender: string; team: string; scope: 'all' | 'team'; text: string }) {
        const log = document.getElementById('cf-chat-log');
        if (!log) return;
        const row = document.createElement('div');
        row.className = 'cf-chat-row';
        const teamCls = ev.team === 'BL' ? 'bl' : (ev.team === 'GR' ? 'gr' : 'spec');
        const scopeTag = ev.scope === 'team' ? '<span class="c-scope">[Đội]</span>' : '';
        row.innerHTML = `${scopeTag}<span class="c-name ${teamCls}">${esc(ev.sender)}:</span><span class="c-text">${esc(ev.text)}</span>`;
        log.appendChild(row);
        while (log.children.length > 30) {
            log.firstElementChild?.remove();
        }
        log.scrollTop = log.scrollHeight;
        if (ev.sender !== this.playerName) {
            playUiSound('CORE/UI_NOTIFY.wav', 0.25);
        }
    }

    toggleEscMenu(force?: boolean) {
        if (this.matchEnded && force !== false) return;
        const next = force ?? !this.escMenuOpen;
        if (next === this.escMenuOpen) return;
        this.escMenuOpen = next;
        const menu = document.getElementById('cf-esc-menu');
        if (menu) menu.hidden = !this.escMenuOpen;
        if (this.escMenuOpen) {
            this.mobileControls.releaseAll();
            this.closeChat(false);
            this.toggleDrawer(false);
            this.syncEscControls();
            window.dispatchEvent(new CustomEvent('cf-unlock-pointer'));
        } else if (!this.matchEnded && !this.drawerOpen) {
            window.dispatchEvent(new CustomEvent('cf-lock-pointer'));
        }
    }

    private updateSettings(patch: Partial<CfSettings>) {
        this.settings = { ...this.settings, ...patch };
        try { localStorage.setItem('cfsteve:settings', JSON.stringify(this.settings)); } catch { /* ignore */ }
        this.applySettingsVisual();
        this.applySettingsToEngine();
        this.syncEscControls();
    }

    private applySettingsVisual() {
        const core = document.querySelector('#cf-crosshair .cf-xhair-core') as HTMLElement | null;
        if (core) {
            core.classList.remove('style-classic', 'style-tight', 'style-dot');
            core.classList.add(`style-${this.settings.xhStyle}`);
            core.style.setProperty('--xh-color', this.settings.xhColor);
            core.style.setProperty('--xh-scale', String(this.settings.xhSize));
        }
    }

    private applySettingsToEngine() {
        const b = this.settings.bright;
        const texG = Math.max(1.2, Math.min(2.2, b * 0.5)).toFixed(2);
        const cmds = [
            `sensitivity "${this.settings.sens.toFixed(1)}"`,
            `volume "${this.settings.vol.toFixed(2)}"`,
            `gamma "${b.toFixed(1)}"`,
            `brightness "${(b + 0.1).toFixed(1)}"`,
            `texgamma "${texG}"`,
            `lightgamma "${(Number(texG) - 0.1).toFixed(2)}"`,
            `default_fov "${this.settings.fov}"`,
        ];
        try { queueCommands(this.engine, cmds); } catch { /* ignore */ }
        this.mobileControls?.setSensitivity(this.settings.sens);
    }

    private syncEscControls() {
        document.querySelectorAll<HTMLButtonElement>('[data-xh-style]').forEach((b) => {
            b.classList.toggle('active', b.dataset.xhStyle === this.settings.xhStyle);
        });
        document.querySelectorAll<HTMLButtonElement>('[data-xh-color]').forEach((b) => {
            b.classList.toggle('active', b.dataset.xhColor === this.settings.xhColor);
        });
        document.querySelectorAll<HTMLButtonElement>('[data-fov]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.fov) === this.settings.fov);
        });
        const setInput = (id: string, val: number, lblId: string, lblText: string) => {
            const inp = document.getElementById(id) as HTMLInputElement | null;
            if (inp) inp.value = String(val);
            const lbl = document.getElementById(lblId);
            if (lbl) lbl.textContent = lblText;
        };
        setInput('esc-xh-size', this.settings.xhSize, 'esc-xh-size-val', `${this.settings.xhSize.toFixed(1)}x`);
        setInput('esc-sens', this.settings.sens, 'esc-sens-val', this.settings.sens.toFixed(1));
        setInput('esc-vol', this.settings.vol, 'esc-vol-val', `${Math.round(this.settings.vol * 100)}%`);
        setInput('esc-bright', this.settings.bright, 'esc-bright-val', this.settings.bright.toFixed(1));
    }

    private leaveMatchToLobby() {
        this.stopZombieAmbience();
        const tok = localStorage.getItem('ckoggy:token') || '';
        if (tok) navigator.sendBeacon(`/api/rooms/leave-all?token=${encodeURIComponent(tok)}`);
        try { queueCommands(this.engine, ['disconnect']); } catch { /* */ }
        this.engine.disconnectTransport();
        allowUnload();
        location.reload();
    }

    toggleDrawer(force?: boolean) {
        this.drawerOpen = force ?? !this.drawerOpen;
        const drawer = document.getElementById('cf-drawer');
        if (drawer) drawer.hidden = !this.drawerOpen;
        if (this.drawerOpen) {
            this.mobileControls.releaseAll();
            this.closeChat(false);
            window.dispatchEvent(new CustomEvent('cf-unlock-pointer'));
        } else if (!this.matchEnded && !this.escMenuOpen) {
            window.dispatchEvent(new CustomEvent('cf-lock-pointer'));
        }
    }

    private handleEvent(ev: HudEvent) {
        switch (ev.type) {
            case 'init':
                this.currentMap = ev.map;
                if (ev.mode) this.currentMode = ev.mode;
                if (ev.tdRule) this.tdRule = ev.tdRule;
                this.teamScore = ev.teamScore;
                this.roundSeconds = ev.roundTime;
                this.roundUpdatedAt = ev.roundTimeAt;
                this.players = ev.players;
                this.applySettingsToEngine();
                this.renderModeMeta();
                this.renderTimer();
                this.renderRadar();
                this.renderScoreTop();
                this.renderScoreboard();
                break;
            case 'uid':
                this.myUid = ev.uid;
                break;
            case 'map':
                if (ev.mode) {
                    this.currentMode = ev.mode;
                    this.renderModeMeta();
                }
                if (ev.map && ev.map !== this.currentMap) {
                    this.currentMap = ev.map;
                    this.renderRadar();
                    this.onMapSwitch?.(ev.map);
                }
                break;
            case 'newround':
                this.roundKills = 0;
                this.firstKillUsed = false;
                this.clearRespawnCountdown();
                break;
            case 'hp':
                this.hp = Math.max(0, ev.hp);
                if (this.hp <= 0) {
                    if (!this.wasDead) {
                        this.wasDead = true;
                        this.mobileControls?.releaseAll();
                        queueCommands(this.engine, ['-attack', '-attack2', '-jump', '-showscores', 'hud_draw 0']);
                    }
                    this.roundKills = 0;
                    this.clearZSense();
                    this.heroEligible = false;
                    const prompt = document.getElementById('cf-hero-prompt');
                    if (prompt) prompt.hidden = true;
                    const zsk = document.getElementById('cf-zskill-prompt');
                    if (zsk) zsk.hidden = true;
                } else if (this.wasDead) {
                    this.wasDead = false;
                    this.clearRespawnCountdown();
                    queueCommands(this.engine, ['-showscores', 'hud_draw 1']);
                }
                this.renderPlayerStatus();
                break;
            case 'ap':
                this.ap = Math.max(0, ev.ap);
                this.renderPlayerStatus();
                break;
            case 'weapon':
                this.weaponName = ev.name;
                this.clip = Math.max(0, ev.clip);
                this.renderWeaponStatus();
                break;
            case 'cfweapon':
                this.cfWeaponId = ev.weaponId;
                this.cfWeaponName = ev.name;
                this.renderWeaponStatus();
                break;
            case 'ammo':
                this.reserveAmmo = Math.max(0, ev.amount);
                this.renderWeaponStatus();
                break;
            case 'teamScore':
                this.teamScore = { BL: ev.BL, GR: ev.GR };
                this.renderScoreTop();
                break;
            case 'roundTime':
                if (this.currentMode !== 'td' || this.tdRule.startsWith('time_')) {
                    this.roundSeconds = ev.seconds;
                    this.roundUpdatedAt = ev.at;
                }
                this.renderTimer();
                break;
            case 'players':
                this.players = ev.players;
                if (this.myUid) {
                    const me = this.players.find(p => p.uid === this.myUid);
                    if (me) {
                        this.myTeam = me.team === 'TERRORIST' ? 1 : me.team === 'CT' ? 2 : 0;
                        if (this.myTeam === 0 && !this.matchEnded && this.autoJoinRetries < 5) {
                            const now = Date.now();
                            if (now - this.lastAutoJoinAt >= 1800) {
                                this.lastAutoJoinAt = now;
                                this.autoJoinRetries++;
                                queueCommands(this.engine, ['slot10', 'ck_force_join']);
                            }
                        } else if (this.myTeam === 1 || this.myTeam === 2) {
                            this.autoJoinRetries = 0;
                        }
                    }
                }
                this.renderScoreTop();
                this.renderScoreboard();
                this.renderPlayerStatus();
                break;
            case 'bar':
                this.showGauge(ev.duration);
                break;
            case 'death':
                this.onDeath(ev);
                break;
            case 'cfmode':
                this.onCfMode(ev);
                break;
            case 'zstats':
                this.onZStats(ev);
                break;
            case 'zsense':
                this.onZSense(ev);
                break;
            case 'zskill':
                this.onZSkill(ev);
                break;
            case 'rolevoice':
                this.onRoleVoice(ev.kind, ev.dmg);
                break;
            case 'grethrow':
                this.onGreThrow(ev.wId, ev.team);
                break;
            case 'respawn':
                this.startRespawnCountdown(ev.seconds || 3.5);
                break;
            case 'chat':
                this.appendChatMessage(ev);
                break;
            case 'matchend':
                this.onMatchEnd(ev);
                break;
            case 'radar':
                this.onRadar(ev);
                break;
            case 'metahook':
                this.onMetaHook(ev.args);
                break;
        }
    }

    private roleMsg(file: string): string {
        const up = this.characterId.toUpperCase();
        if (up === 'FATES') return `ROLE/FATES/MSG/${file}`;
        if (up === 'NGOCTRINH') return `ROLE/NGOCTRINH/MSG/${file}`;
        if (this.isFemale) return `ROLE/WOMAN/MSG/${file}`;
        return `ROLE/ENGLISH/MSG/${file}`;
    }

    private startZombieAmbience() {
        try {
            if (!this.ambiAudio) {
                this.ambiAudio = new Audio('/suic-sound/NANO/NanoAmbiSound.wav');
                this.ambiAudio.loop = true;
                this.ambiAudio.volume = 0.14;
            }
            if (this.ambiAudio.paused) this.ambiAudio.play().catch(() => undefined);
        } catch { /* ignore */ }
    }

    private stopZombieAmbience() {
        try {
            if (this.ambiAudio) {
                this.ambiAudio.pause();
                this.ambiAudio.currentTime = 0;
            }
        } catch { /* ignore */ }
    }

    private onRoleVoice(kind: string, dmg: number) {
        if (kind === 'hurt') {
            if (this.myRole === 1 || this.myRole === 2) {
                playUiSound(this.isFemale ? 'NANO/Nano2_HpRecover_Woman.wav' : 'NANO/Nano2_HpRecover.wav', 0.4);
            } else if (!this.isFemale) {
                // Female hurt scream already plays cleanly in 3D via on_emit_sound
                playUiSound('ROLE/PLAYER/PLAYER_GUNHIT_SCREAM.wav', dmg >= 35 ? 0.55 : 0.35);
            }
        } else if (kind === 'death') {
            // Engine plays 3D death scream cleanly via on_emit_sound; play character radio line softly for humans
            if (this.myRole === 0 || this.myRole === 3) {
                const teamTag = this.myTeam === 1 ? 'BL' : 'GR';
                playUiSound(this.roleMsg(`Die_HighDamage_${teamTag}.wav`), 0.55);
            }
        }
    }

    private onGreThrow(wId: number, team: number) {
        const teamTag = team === 1 ? 'BL' : 'GR';
        if (wId === 25) playUiSound(this.roleMsg(`Fireinthehole_Flashbang_${teamTag}.wav`), 0.75);
        else if (wId === 9) playUiSound(this.roleMsg(`Fireinthehole_Smoke_${teamTag}.wav`), 0.75);
        else playUiSound(this.roleMsg(`Fireinthehole_Grenade_${teamTag}.wav`), 0.75);
    }

    private onDeath(ev: Extract<HudEvent, { type: 'death' }>) {
        this.pushKillfeed(ev);
        const isFirst = !this.firstKillUsed;
        if (ev.killerId > 0) this.firstKillUsed = true;

        if (this.myUid && ev.killerId === this.myUid && ev.victimId !== this.myUid) {
            this.roundKills += 1;
            const teamTag = this.myTeam === 2 ? 'GR' : 'BL';
            const isKnife = /knife|axe|shovel|blade|kukri/i.test(ev.weapon);
            const isGren = /grenade|hegren/i.test(ev.weapon);
            const isZ = this.currentMode === 'TERMINATOR' || this.currentMode === 'nano_d';
            let badge = `MARK/badge_multi${Math.min(6, Math.max(1, this.roundKills))}.png`;
            let sound = 'CORE/UI_SPECIALKILL2.wav';
            let label = 'KILL';

            if (isKnife) {
                const kTier = Math.min(3, Math.max(1, this.roundKills));
                badge = `MARK/badge_knife_${kTier}.png`;
                sound = this.roleMsg(`knifekill_${teamTag}.wav`);
                label = isZ ? 'CHÉM HẠ ZOMBIE!' : 'CẬN CHIẾN!';
            } else if (isGren) {
                badge = 'MARK/badge_grenade.png';
                sound = this.roleMsg(`Grenadekill_${teamTag}.wav`);
                label = 'GRENADE KILL!';
            } else if (ev.headshot) {
                badge = this.roundKills >= 2 ? 'MARK/badge_headshot_gold.png' : 'MARK/badge_headshot.png';
                sound = this.roleMsg(`Headshot_${teamTag}.wav`);
                label = this.roundKills >= 2 ? 'GOLD HEADSHOT!' : 'HEADSHOT!';
            } else if (isFirst) {
                badge = 'MARK/FIRSTKILL.png';
                sound = this.roleMsg(`Headshot_${teamTag}.wav`).replace(`Headshot_${teamTag}.wav`, `MultiKill_2_${teamTag}.wav`);
                label = 'CHIẾN CÔNG ĐẦU!';
            } else if (this.roundKills >= 2) {
                const n = Math.min(6, this.roundKills);
                const sndN = Math.min(8, this.roundKills);
                const labels = ['', 'KILL', 'DOUBLE KILL!', 'TRIPLE KILL!', 'MULTI KILL!', 'ULTRA KILL!', 'FANTASTIC!', 'UNSTOPPABLE!'];
                badge = `MARK/badge_multi${n}.png`;
                sound = this.roleMsg(`MultiKill_${sndN}_${teamTag}.wav`);
                label = labels[Math.min(7, this.roundKills)] || 'UNSTOPPABLE!';
            }

            this.showKillmark(badge, this.roundKills, ev.headshot, isKnife, label);
            playUiSound(sound, 0.78);
        } else if (this.myUid && ev.victimId === this.myUid) {
            this.roundKills = 0;
        }
    }

    private onMetaHook(args: (string | number)[]) {
        for (const a of args) {
            if (typeof a !== 'string') continue;
            const lower = a.toLowerCase();
            if (lower.includes('help/')) {
                const name = a.replace(/^.*help\//i, '').replace(/\.tif$/i, '');
                this.showBanner(`/suic-ui/HELP/${name}.png`);
            } else if (lower.includes('killmsg/')) {
                const name = a.replace(/^.*killmsg\//i, '').replace(/\.tif$/i, '');
                this.showKillmark(`KILLMSG/${name}.png`, Math.max(1, this.roundKills), lower.includes('head'), lower.includes('knife'));
            } else if (lower.includes('crosshair/')) {
                const name = a.replace(/^.*crosshair\//i, '').replace(/\.tif$/i, '');
                const scope = document.getElementById('cf-scope') as HTMLImageElement | null;
                if (scope) {
                    scope.src = `/suic-ui/CROSSHAIR/${name}.png`;
                    scope.hidden = false;
                }
            }
        }
    }

    private showKillmark(relPng: string, streak: number, hs: boolean, knife: boolean, labelText = '') {
        const wrap = document.getElementById('cf-killmark');
        const img = document.getElementById('cf-killmark-img') as HTMLImageElement | null;
        const lbl = document.getElementById('cf-killmark-label');
        const under = document.getElementById('cf-killmark-under');
        if (!wrap || !img || !under) return;

        img.src = `/suic-ui/${relPng}`;
        img.onerror = () => { img.src = '/suic-ui/MARK/badge_multi1.png'; };
        if (lbl) {
            lbl.textContent = labelText || (hs ? 'HEADSHOT!' : knife ? 'CẬN CHIẾN!' : streak >= 2 ? `${streak} KILL STREAK` : 'KILL');
        }
        wrap.classList.toggle('hs', hs);

        const dotImg = knife
            ? '/suic-ui/CORE/KILLMARKUNDER_KNIFE.png'
            : hs
                ? '/suic-ui/CORE/KILLMARKUNDER_HEADSHOT_GOLD.png'
                : '/suic-ui/CORE/KILLMARKUNDER_KILL.png';
        const count = Math.min(8, Math.max(1, streak));
        under.innerHTML = Array.from({ length: count }, () => `<img src="${dotImg}" alt="">`).join('');

        wrap.hidden = false;
        wrap.classList.remove('pop');
        void wrap.offsetWidth;
        wrap.classList.add('pop');
        clearTimeout(this.killmarkTimer);
        this.killmarkTimer = window.setTimeout(() => { wrap.hidden = true; }, 2600);
    }

    private startRespawnCountdown(seconds: number) {
        this.clearRespawnCountdown();
        const box = document.getElementById('cf-respawn-box');
        const secEl = document.getElementById('cf-respawn-sec');
        if (!box || !secEl) return;
        const endAt = performance.now() + Math.max(0.5, seconds) * 1000;
        const tick = () => {
            const left = Math.max(0, (endAt - performance.now()) / 1000);
            secEl.textContent = `${left.toFixed(1)}s`;
            if (left <= 0) {
                this.clearRespawnCountdown();
            }
        };
        box.hidden = false;
        tick();
        this.respawnTimer = window.setInterval(tick, 100);
    }

    private clearRespawnCountdown() {
        clearInterval(this.respawnTimer);
        this.respawnTimer = 0;
        const box = document.getElementById('cf-respawn-box');
        if (box) box.hidden = true;
    }

    private showBanner(src: string) {
        const el = document.getElementById('cf-banner') as HTMLImageElement | null;
        if (!el) return;
        el.src = src;
        el.hidden = false;
        clearTimeout(this.bannerTimer);
        this.bannerTimer = window.setTimeout(() => { el.hidden = true; }, 3500);
    }

    private showGauge(seconds: number) {
        const box = document.getElementById('cf-gauge');
        const fill = document.getElementById('cf-gauge-fill');
        if (!box || !fill) return;
        clearInterval(this.barTimer);
        if (seconds <= 0) { box.hidden = true; return; }
        box.hidden = false;
        const start = performance.now();
        const total = seconds * 1000;
        this.barTimer = window.setInterval(() => {
            const p = Math.min(1, (performance.now() - start) / total);
            fill.style.width = `${Math.round(p * 100)}%`;
            if (p >= 1) { clearInterval(this.barTimer); box.hidden = true; }
        }, 40);
    }

    private pushKillfeed(ev: Extract<HudEvent, { type: 'death' }>) {
        const list = document.getElementById('cf-killfeed');
        if (!list) return;
        const row = document.createElement('div');
        row.className = 'kf-row';
        const kCls = ev.killerTeam === 1 ? 'bl' : ev.killerTeam === 2 ? 'gr' : 'spec';
        const vCls = ev.victimTeam === 1 ? 'bl' : ev.victimTeam === 2 ? 'gr' : 'spec';
        const iconFile = KILLFEED_ICON_MAP[ev.weapon.toLowerCase()];
        const wpnHtml = iconFile
            ? `<img class="kf-wpn" src="/suic-ui/KILLMSG/WEAPON/${iconFile}" alt="${esc(ev.weapon)}">`
            : `<span class="kf-wpn-txt">[${esc(ev.weapon.toUpperCase())}]</span>`;
        const hsHtml = ev.headshot ? `<img class="kf-hs" src="/suic-ui/SPECTATEUI/KILLHEAD.png" alt="HS">` : '';
        row.innerHTML = `<span class="kf-name ${kCls}">${esc(ev.killerName || 'World')}</span>${wpnHtml}${hsHtml}<span class="kf-name ${vCls}">${esc(ev.victimName)}</span>`;
        list.prepend(row);
        while (list.children.length > 5) list.lastElementChild?.remove();
        setTimeout(() => row.remove(), 5500);
    }

    private renderPlayerStatus() {
        const hpEl = document.getElementById('cf-hp-val');
        const apEl = document.getElementById('cf-ap-val');
        const hpBar = document.getElementById('cf-hp-fill');
        const apBar = document.getElementById('cf-ap-fill');
        if (hpEl) hpEl.textContent = String(this.hp);
        if (apEl) apEl.textContent = String(this.ap);
        const maxHp = this.myRole === 2
            ? (this.currentMode === 'nano_d' ? 7000 : 6000)
            : this.myRole === 1
                ? 2500
                : this.myRole === 3
                    ? (this.currentMode === 'TERMINATOR' ? 7000 : 4500)
                    : 100;
        const maxAp = this.myRole === 2 ? 500 : this.myRole === 1 ? 300 : this.myRole === 3 ? 250 : 100;
        if (hpBar) hpBar.style.width = `${Math.min(100, Math.round((this.hp / maxHp) * 100))}%`;
        if (apBar) apBar.style.width = `${Math.min(100, Math.round((this.ap / maxAp) * 100))}%`;

        const ace = document.getElementById('cf-ace-icon');
        if (ace && this.myUid) {
            const top = [...this.players].sort((a, b) => b.frags - a.frags)[0];
            ace.hidden = !(top && top.uid === this.myUid && top.frags > 0);
            const me = this.players.find(p => p.uid === this.myUid);
            const kEl = document.getElementById('cf-my-kills');
            const dEl = document.getElementById('cf-my-deaths');
            if (me && kEl) kEl.textContent = String(me.frags);
            if (me && dEl) dEl.textContent = String(me.deaths);
        }
    }

    private setPortraitSrc(src: string) {
        const portraitEl = document.querySelector<HTMLImageElement>('.cf-portrait-bg');
        const lineEl = document.querySelector<HTMLImageElement>('.cf-portrait-line');
        if (!portraitEl || !src) return;
        if (src.includes('HP_FLINE_')) {
            const bgCandidate = src.replace('HP_FLINE_', 'HP_FBG_');
            if (src.includes('HP_FLINE_NANO') || src.includes('HP_FLINE_TERMINATOR')) {
                portraitEl.hidden = false;
                portraitEl.src = '/suic-ui/PLAYMAIN/ICON/HP_FBG_NANO.png';
            } else {
                portraitEl.hidden = true;
            }
            if (lineEl) {
                lineEl.hidden = false;
                lineEl.src = src;
            }
            void bgCandidate;
        } else {
            portraitEl.hidden = false;
            portraitEl.src = src;
            if (lineEl) {
                lineEl.hidden = false;
                lineEl.src = src.replace('HP_FBG_', 'HP_FLINE_');
            }
        }
    }

    private renderStaticIdentity() {
        const n1 = document.getElementById('cf-hud-name');
        const n2 = document.getElementById('cf-player-name');
        const bagNumEl = document.getElementById('cf-active-bag-num');
        if (n1) n1.textContent = this.playerName;
        if (n2) n2.textContent = this.playerName;
        if (bagNumEl) bagNumEl.textContent = String(this.activeBag);
        if (this.characterPortrait) {
            this.setPortraitSrc(this.characterPortrait);
        }
    }

    private renderRadar() {
        const img = document.getElementById('cf-radar-map') as HTMLImageElement | null;
        if (!img) return;
        const mapKey = this.currentMap.toLowerCase();
        const url = this.mapOverviewLookup.get(mapKey) || '/suic-ui/OVERVIEW/OVERVIEW_BG.png';
        img.onerror = () => { img.src = '/suic-ui/OVERVIEW/OVERVIEW_BG.png'; };
        img.src = url;
        img.hidden = false;
    }

    private onRadar(ev: Extract<HudEvent, { type: 'radar' }>) {
        const compass = document.getElementById('cf-radar-n');
        const dots = document.getElementById('cf-radar-dots');
        const yawR = (ev.yaw * Math.PI) / 180;
        const sy = Math.sin(yawR);
        const cy = Math.cos(yawR);

        if (compass) {
            const nx = 50 + sy * 42;
            const ny = 50 - cy * 42;
            compass.style.left = `${nx.toFixed(1)}%`;
            compass.style.top = `${ny.toFixed(1)}%`;
        }
        if (!dots) return;

        const rScale = 42 / 1400;
        const teamCls = this.myTeam === 1 ? ' bl' : '';
        const html: string[] = [];
        for (const p of ev.items) {
            const dx = p.x - ev.x;
            const dy = p.y - ev.y;
            const rx = (dx * sy - dy * cy) * rScale;
            const ry = -(dx * cy + dy * sy) * rScale;
            const dist = Math.hypot(rx, ry);
            const clampR = dist > 42 ? 42 / dist : 1;
            const px = 50 + rx * clampR;
            const py = 50 + ry * clampR;
            if (!p.alive) {
                html.push(`<div class="cf-radar-dead" style="left:${px.toFixed(1)}%;top:${py.toFixed(1)}%">×</div>`);
            } else if (p.c4) {
                html.push(`<div class="cf-radar-c4" style="left:${px.toFixed(1)}%;top:${py.toFixed(1)}%"></div>`);
            } else {
                const zmCls = p.role === 1 ? ' zombie' : teamCls;
                html.push(`<div class="cf-radar-ally${zmCls}" style="left:${px.toFixed(1)}%;top:${py.toFixed(1)}%"></div>`);
            }
        }
        dots.innerHTML = html.join('');
    }

    private equipSelectedBag() {
        const bag = this.bags[this.previewBag];
        if (bag) {
            this.activeBag = this.previewBag;
            const bagNumEl = document.getElementById('cf-active-bag-num');
            if (bagNumEl) bagNumEl.textContent = String(this.activeBag);
            queueCommands(this.engine, [bagCommand(bag)]);
            playUiSound('CORE/UI_NOTIFY.wav', 0.6);
            this.renderWeaponStatus();
        }
        this.toggleDrawer(false);
    }

    private renderBagModal() {
        document.querySelectorAll<HTMLButtonElement>('[data-bag]').forEach((btn) => {
            btn.classList.toggle('active', Number(btn.dataset.bag) === this.previewBag);
        });
        const bag = this.bags[this.previewBag] || {};
        const slots: [keyof BagSlots, string, string][] = [
            ['main', 'bag-slot-main-img', 'bag-slot-main-name'],
            ['minor', 'bag-slot-minor-img', 'bag-slot-minor-name'],
            ['near', 'bag-slot-near-img', 'bag-slot-near-name'],
            ['throw', 'bag-slot-throw-img', 'bag-slot-throw-name'],
        ];
        for (const [key, imgId, nameId] of slots) {
            const wid = bag[key];
            const w = wid ? this.weaponLookup.get(wid.toLowerCase()) : undefined;
            const img = document.getElementById(imgId) as HTMLImageElement | null;
            const nm = document.getElementById(nameId);
            if (nm) nm.textContent = w?.name || wid || 'Trống';
            if (img) {
                const src = w?.selectIcon || w?.ammoIcon || '';
                if (src) {
                    img.src = src;
                    img.hidden = false;
                } else {
                    img.hidden = true;
                }
            }
        }
    }

    private renderWeaponStatus() {
        const nameEl = document.getElementById('cf-wpn-name');
        const clipEl = document.getElementById('cf-ammo-clip');
        const resEl = document.getElementById('cf-ammo-res');
        const iconEl = document.getElementById('cf-wpn-icon') as HTMLImageElement | null;

        const displayName = this.cfWeaponName || this.weaponName;
        const isMelee = this.weaponName === 'KNIFE' || /knife|axe|shovel|kukri|claws/i.test(displayName);
        if (nameEl) nameEl.textContent = displayName;
        if (clipEl) clipEl.textContent = isMelee ? '--' : String(this.clip);
        if (resEl) resEl.textContent = isMelee ? '--' : String(this.reserveAmmo);

        if (iconEl) {
            const cw = this.cfWeaponId ? this.weaponLookup.get(this.cfWeaponId.toLowerCase()) : undefined;
            const clawIcon = /claws/i.test(displayName) ? '/suic-ui/AMMOICON/ICON/NANOKNIFE_LINE.png' : '';
            const iconUrl = cw?.ammoIcon || clawIcon || FALLBACK_AMMO_ICONS[this.weaponName] || '';
            if (iconUrl) {
                iconEl.src = iconUrl;
                iconEl.hidden = false;
                iconEl.onerror = () => { iconEl.hidden = true; };
            } else {
                iconEl.hidden = true;
            }
        }

        const curBag = this.bags[this.activeBag] || {};
        const slotKeys: [number, keyof BagSlots, string][] = [
            [1, 'main', 'M4A1'],
            [2, 'minor', 'DEAGLE'],
            [3, 'near', 'KNIFE'],
            [4, 'throw', 'HEGRENADE'],
        ];
        const isThrow = /hegrenade|flashbang|smokegrenade|grenade/i.test(`${displayName} ${this.weaponName}`);
        const activeSlot = isMelee ? 3 : (isThrow ? 4 : (/deagle|glock|usp|p228|elite|fiveseven|pistol|revolver|anaconda/i.test(`${this.weaponName} ${displayName}`) ? 2 : 1));
        this.mobileControls?.updateWeaponCards(slotKeys.map(([slot, key, defId]) => {
            const wid = curBag[key] || defId;
            const w = wid ? this.weaponLookup.get(wid.toLowerCase()) : undefined;
            const active = slot === activeSlot;
            return {
                slot,
                name: active ? displayName : (w?.name || wid),
                icon: w?.ammoIcon || w?.selectIcon || FALLBACK_AMMO_ICONS[wid.toUpperCase()] || '',
                active,
                clip: active ? (isMelee ? null : this.clip) : null,
                res: active ? (isMelee ? null : this.reserveAmmo) : null,
            };
        }));
    }

    private onZStats(ev: Extract<HudEvent, { type: 'zstats' }>) {
        const panel = document.getElementById('cf-zombie-panel');
        if (panel) panel.hidden = false;
        const zEl = document.getElementById('zp-zom-cnt');
        const hEl = document.getElementById('zp-hum-cnt');
        const heroEl = document.getElementById('zp-hero-cnt');
        const ratioLbl = document.getElementById('zp-ratio-label');
        const barFill = document.getElementById('zp-bar-fill');
        const ratioRow = ratioLbl?.parentElement;

        if (zEl) zEl.textContent = String(ev.zombies);
        if (hEl) hEl.textContent = String(ev.humans);
        if (heroEl) heroEl.textContent = `${ev.heroes}/${ev.heroMax}`;

        const unlockTarget = this.currentMode === 'nano_d' ? 40 : 55;
        const progress = ev.heroUnlocked ? 100 : Math.min(99, Math.round((ev.infectPct / unlockTarget) * 100));
        if (barFill) barFill.style.width = `${progress}%`;

        if (ratioLbl) {
            if (ev.heroUnlocked && ev.heroes < ev.heroMax) {
                ratioLbl.textContent = `Tỉ lệ lây nhiễm: ${ev.infectPct}% — ĐỦ ĐIỀU KIỆN HÓA HERO!`;
                ratioRow?.classList.add('near');
            } else if (!ev.heroUnlocked && progress >= 65) {
                ratioLbl.textContent = `Tỉ lệ lây nhiễm: ${ev.infectPct}% — GẦN HÓA HERO (${progress}%)!`;
                ratioRow?.classList.add('near');
            } else {
                ratioLbl.textContent = `Tỉ lệ lây nhiễm: ${ev.infectPct}% (Mở Hero: ${unlockTarget}%)`;
                ratioRow?.classList.remove('near');
            }
        }

        this.heroEligible = ev.heroUnlocked && ev.heroes < ev.heroMax && this.myRole === 0 && this.hp > 0;
        const prompt = document.getElementById('cf-hero-prompt');
        if (prompt) prompt.hidden = !this.heroEligible;
    }

    private clearZSense() {
        const layer = document.getElementById('cf-sense-layer');
        const dots = document.getElementById('cf-radar-sense');
        if (layer) { layer.innerHTML = ''; layer.hidden = true; }
        if (dots) dots.innerHTML = '';
    }

    private onZSense(ev: Extract<HudEvent, { type: 'zsense' }>) {
        if (this.myRole !== 2 || this.hp <= 0) {
            this.clearZSense();
            return;
        }
        const layer = document.getElementById('cf-sense-layer');
        const dots = document.getElementById('cf-radar-sense');
        if (!layer || !dots) return;
        layer.hidden = false;

        const rad = (d: number) => (d * Math.PI) / 180;
        const pitchR = rad(ev.pitch);
        const yawR = rad(ev.yaw);
        const sp = Math.sin(pitchR), cp = Math.cos(pitchR);
        const sy = Math.sin(yawR), cy = Math.cos(yawR);
        const fwd = [cp * cy, cp * sy, -sp];
        const right = [sy, -cy, 0];
        const up = [sp * cy, sp * sy, cp];

        const [ex, ey, ez] = ev.eye;
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 720;
        const hw = w / 2;
        const hh = h / 2;

        const boxHtml: string[] = [];
        const dotHtml: string[] = [];

        for (const t of ev.targets) {
            const dx = t.x - ex;
            const dy = t.y - ey;
            const dz = (t.z + 36) - ez;
            const distM = Math.max(1, Math.round(Math.hypot(dx, dy, dz) / 38));

            const zCam = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
            const xCam = dx * right[0] + dy * right[1] + dz * right[2];
            const yCam = dx * up[0] + dy * up[1] + dz * up[2];

            let sx: number;
            let syPx: number;
            if (zCam > 8) {
                sx = hw + (xCam / zCam) * hw;
                syPx = hh - (yCam / zCam) * hw;
            } else {
                sx = xCam >= 0 ? w - 42 : 42;
                syPx = hh - Math.max(-0.6, Math.min(0.6, yCam / Math.max(40, Math.abs(xCam)))) * hh;
            }
            sx = Math.max(36, Math.min(w - 36, sx));
            syPx = Math.max(70, Math.min(h - 60, syPx));

            const cls = t.isHero ? 'cf-sense-target hero' : 'cf-sense-target';
            // Triangle marker only (no box frame, no player name)
            boxHtml.push(`<div class="${cls}" style="left:${sx.toFixed(0)}px;top:${syPx.toFixed(0)}px"><div class="cf-sense-tri"></div></div>`);

            // Radar blip rotated by Terminator yaw (50% = center)
            const rScale = 44 / 1600;
            const rx = (dx * sy - dy * cy) * rScale;
            const ry = -(dx * cy + dy * sy) * rScale;
            const clampR = Math.min(1, 44 / Math.max(1, Math.hypot(rx, ry)));
            const px = 50 + (rx * clampR) * (50 / 50);
            const py = 50 + (ry * clampR) * (50 / 50);
            dotHtml.push(`<div class="cf-radar-enemy${t.isHero ? ' hero' : ''}" style="left:${px.toFixed(1)}%;top:${py.toFixed(1)}%"></div>`);
        }

        layer.innerHTML = boxHtml.join('');
        dots.innerHTML = dotHtml.join('');
    }

    private onZSkill(ev: Extract<HudEvent, { type: 'zskill' }>) {
        const el = document.getElementById('cf-zskill-prompt');
        if (!el) return;
        if (this.myRole !== 1 && this.myRole !== 2) {
            el.hidden = true;
            return;
        }
        el.hidden = false;
        clearInterval(this.zskillTimer);
        const isXenoShield = ev.kind === 'XENO_SHIELD' || (this.myRole === 2 && this.currentMode === 'TERMINATOR');
        const readyHtml = isXenoShield
            ? '🛡 NHẤN <span>[G]</span> BULLETPROOF SHIELD (+1500 HP)'
            : '🔥 NHẤN <span>[G]</span> CUỒNG NỘ (-400 HP)';

        if (ev.state === 'active') {
            let left = Math.max(1, ev.seconds || 3);
            el.className = 'cf-zskill-prompt active';
            el.innerHTML = isXenoShield
                ? `🛡 BULLETPROOF SHIELD ĐANG BẬT (<span>${left}s</span>)`
                : `🔥 ĐANG CUỒNG NỘ (<span>${left}s</span>)`;
            playUiSound(isXenoShield || ev.kind === 'TERM' ? 'NANO/Terminator_Skill.wav' : 'NANO/Nano2_SpeedUP_Scream.wav', 0.8);
            this.zskillTimer = window.setInterval(() => {
                left -= 1;
                if (left <= 0) clearInterval(this.zskillTimer);
                else {
                    el.innerHTML = isXenoShield
                        ? `🛡 BULLETPROOF SHIELD ĐANG BẬT (<span>${left}s</span>)`
                        : `🔥 ĐANG CUỒNG NỘ (<span>${left}s</span>)`;
                }
            }, 1000);
        } else if (ev.state === 'cooldown') {
            let left = Math.max(1, ev.seconds || (isXenoShield ? 12 : 10));
            el.className = 'cf-zskill-prompt cooldown';
            el.textContent = isXenoShield
                ? `⏳ HỒI CHIÊU SHIELD (${left}s)`
                : `⏳ HỒI CHIÊU KỸ NĂNG (${left}s)`;
            this.zskillTimer = window.setInterval(() => {
                left -= 1;
                if (left <= 0) {
                    clearInterval(this.zskillTimer);
                    el.className = 'cf-zskill-prompt';
                    el.innerHTML = readyHtml;
                } else {
                    el.textContent = isXenoShield
                        ? `⏳ HỒI CHIÊU SHIELD (${left}s)`
                        : `⏳ HỒI CHIÊU KỸ NĂNG (${left}s)`;
                }
            }, 1000);
        } else if (ev.state === 'lowhp') {
            el.className = 'cf-zskill-prompt cooldown';
            el.textContent = '⚠ KHÔNG ĐỦ MÁU DÙNG KỸ NĂNG (>600 HP)';
            setTimeout(() => {
                if (this.myRole === 1 || this.myRole === 2) {
                    el.className = 'cf-zskill-prompt';
                    el.innerHTML = readyHtml;
                }
            }, 1800);
        } else {
            el.className = 'cf-zskill-prompt';
            el.innerHTML = readyHtml;
        }
    }

    private renderModeMeta() {
        const goalEl = document.getElementById('cf-mode-goal');
        const zPanel = document.getElementById('cf-zombie-panel');
        if (zPanel) {
            const isZ = this.currentMode === 'TERMINATOR' || this.currentMode === 'nano_d';
            if (!isZ) zPanel.hidden = true;
        }
        if (!goalEl) return;
        if (this.currentMode === 'td') {
            const tdLabels: Record<string, string> = {
                kill_40: '40',
                kill_80: '80',
                kill_120: '120',
                time_5: '∞',
                time_10: '∞',
            };
            goalEl.textContent = tdLabels[this.tdRule] || '40';
            return;
        }
        const labels: Record<string, string> = {
            bp: 'C4',
            ghost: 'GHOST',
            TERMINATOR: 'Z4',
            nano_d: 'HERO',
        };
        goalEl.textContent = labels[this.currentMode] || '40';
    }

    private showModeBanner(text: string, variant: '' | 'danger' | 'hero' = '', durationMs = 3500, big = false) {
        const el = document.getElementById('cf-mode-banner');
        if (!el) return;
        el.textContent = text;
        el.className = `cf-mode-banner${variant ? ` ${variant}` : ''}${big ? ' win-big' : ''}`;
        el.hidden = false;
        clearTimeout(this.modeBannerTimer);
        if (durationMs > 0) {
            this.modeBannerTimer = window.setTimeout(() => { el.hidden = true; }, durationMs);
        }
    }

    private clearC4Countdown() {
        clearInterval(this.c4Timer);
        this.c4Timer = 0;
        this.c4EndsAt = 0;
    }

    private onCfMode(ev: Extract<HudEvent, { type: 'cfmode' }>) {
        if (ev.mode) {
            this.currentMode = ev.mode;
            this.renderModeMeta();
            this.renderScoreTop();
        }
        switch (ev.event) {
            case 'newround': {
                this.clearC4Countdown();
                this.stopZombieAmbience();
                clearInterval(this.zskillTimer);
                this.myRole = 0;
                this.heroEligible = false;
                this.clearZSense();
                const prompt = document.getElementById('cf-hero-prompt');
                if (prompt) prompt.hidden = true;
                const zsk = document.getElementById('cf-zskill-prompt');
                if (zsk) zsk.hidden = true;
                if (this.characterPortrait) this.setPortraitSrc(this.characterPortrait);
                break;
            }
            case 'start': {
                this.clearC4Countdown();
                const teamTag = this.myTeam === 1 ? 'BL' : 'GR';
                if (ev.mode === 'td') {
                    const arg = String(ev.arg1 || '40');
                    if (arg.startsWith('T')) {
                        const sec = Math.max(60, Number(arg.slice(1) || 300));
                        const mins = Math.max(1, Math.round(sec / 60));
                        this.tdRule = mins >= 10 ? 'time_10' : 'time_5';
                        this.roundSeconds = sec;
                        this.roundUpdatedAt = Date.now();
                        this.renderModeMeta();
                        this.renderTimer();
                        this.showModeBanner(`ĐẤU ĐỘI · THỜI GIAN ${mins} PHÚT (∞ MẠNG)`, '', 3200);
                    } else {
                        const goal = Math.max(5, Number(arg || 40));
                        this.tdRule = goal >= 120 ? 'kill_120' : goal >= 80 ? 'kill_80' : 'kill_40';
                        this.renderModeMeta();
                        this.renderTimer();
                        this.showModeBanner(`ĐẤU ĐỘI · MỤC TIÊU ${goal} MẠNG (∞ THỜI GIAN)`, '', 3200);
                    }
                    playUiSound(this.roleMsg(`Round_Start_${teamTag}_1.wav`), 0.65);
                } else if (ev.mode === 'bp') {
                    this.showModeBanner('ĐẶT BOM C4 · TIÊU DIỆT HOẶC GỠ BOM', '', 3200);
                    playUiSound(this.roleMsg(`Round_Start_${teamTag}_1.wav`), 0.65);
                } else if (ev.mode === 'ghost') {
                    this.showModeBanner('CHẾ ĐỘ GHOST · BL TÀNG HÌNH CHỈ DÙNG DAO', 'hero', 3800);
                    playUiSound(this.roleMsg(`Round_start_${teamTag}_GM.wav`), 0.65);
                }
                break;
            }
            case 'time': {
                if (ev.mode === 'td') {
                    const sec = Math.max(0, Number(ev.arg1 || 0));
                    this.roundSeconds = sec;
                    this.roundUpdatedAt = Date.now();
                    this.renderTimer();
                }
                break;
            }
            case 'c4_planted': {
                const sec = Math.max(10, Number(ev.arg1 || 40));
                this.c4EndsAt = Date.now() + sec * 1000;
                this.showModeBanner(`C4 ĐÃ ĐƯỢC ĐẶT! NỔ SAU ${sec}s`, 'danger', 0);
                playUiSound(this.roleMsg('Bomb_Plant_GR.wav'), 0.8);
                clearInterval(this.c4Timer);
                this.c4Timer = window.setInterval(() => {
                    const left = Math.max(0, Math.ceil((this.c4EndsAt - Date.now()) / 1000));
                    this.showModeBanner(`C4 ĐÃ ĐƯỢC ĐẶT! NỔ SAU ${left}s`, 'danger', 0);
                    if (left <= 0) this.clearC4Countdown();
                }, 500);
                break;
            }
            case 'c4_defused':
                this.clearC4Countdown();
                this.showModeBanner('GỠ BOM THÀNH CÔNG! GLOBAL RISK THẮNG!', 'hero', 4000, true);
                playUiSound(this.roleMsg('Round_End_Defuse_GR.wav'), 0.8);
                break;
            case 'c4_exploded':
                this.clearC4Countdown();
                this.showModeBanner('C4 ĐÃ PHÁT NỔ! BLACK LIST THẮNG!', 'danger', 4000, true);
                playUiSound(this.roleMsg('Round_End_Win_BL.wav'), 0.8);
                break;
            case 'countdown': {
                const sec = Number(ev.arg1 || 0);
                this.showModeBanner(`ZOMBIE XUẤT HIỆN SAU ${sec}s — HÃY TÌM CHỖ THỦ!`, 'danger', 1800);
                if (sec >= 1 && sec <= 10) {
                    playUiSound(`NANO/Nano_Count_${sec}.wav`, 0.75);
                }
                break;
            }
            case 'outbreak':
                this.startZombieAmbience();
                if (this.myRole !== 2) {
                    this.showModeBanner(
                        ev.mode === 'TERMINATOR'
                            ? 'BÙNG PHÁT DỊCH BỆNH! XENO (TERMINATOR) ĐÃ XUẤT HIỆN!'
                            : 'BÙNG PHÁT DỊCH BỆNH! TERMINATOR ĐÃ XUẤT HIỆN!',
                        'danger',
                        4000,
                    );
                }
                playUiSound('NANO/TerminatorAppearSnd.wav', 0.8);
                break;
            case 'mother': {
                const isMe = (this.myUid > 0 && Number(ev.arg2) === this.myUid) || ev.arg1 === this.playerName;
                if (isMe) {
                    this.myRole = 2;
                    this.heroEligible = false;
                    this.setPortraitSrc('/suic-ui/PLAYMAIN/ICON/HP_FLINE_NANO.png');
                    const prompt = document.getElementById('cf-hero-prompt');
                    if (prompt) prompt.hidden = true;
                    this.showModeBanner(
                        ev.mode === 'TERMINATOR'
                            ? 'BẠN LÀ XENO (TERMINATOR)! NHÌN XUYÊN TƯỜNG & [G] BULLETPROOF SHIELD!'
                            : 'BẠN LÀ ZOMBIE CHÚA (TERMINATOR)! ĐỊNH VỊ MỤC TIÊU ĐANG BẬT!',
                        'danger',
                        5000,
                    );
                }
                break;
            }
            case 'xeno_shield':
                this.showModeBanner(`🛡 XENO ${ev.arg1} BẬT BULLETPROOF SHIELD (+1.500 HP ĐỒNG ĐỘI)!`, 'danger', 2800);
                playUiSound('NANO/Nano2_HpRecover.wav', 0.55);
                break;
            case 'zevo':
                this.showModeBanner(`🧬 ${ev.arg1} TIẾN HÓA ZOMBIE CẤP ${ev.arg2}!`, 'danger', 2600);
                playUiSound('NANO/NanoAppearSnd2.wav', 0.65);
                break;
            case 'infect': {
                this.showModeBanner(`${ev.arg1} ĐÃ LÂY NHIỄM ${ev.arg2}!`, 'danger', 3000);
                const isMe = ev.arg2 === this.playerName;
                if (isMe) {
                    this.myRole = 1;
                    this.heroEligible = false;
                    this.clearZSense();
                    const prompt = document.getElementById('cf-hero-prompt');
                    if (prompt) prompt.hidden = true;
                    this.setPortraitSrc('/suic-ui/PLAYMAIN/ICON/HP_FLINE_NANO.png');
                    playUiSound(this.isFemale ? 'NANO/WomanNanoAppearSnd.wav' : 'NANO/NanoAppearSnd.wav', 0.78);
                } else {
                    playUiSound('NANO/NanoAppearSnd.wav', 0.65);
                }
                break;
            }
            case 'hero_ready': {
                if (this.myRole === 0) {
                    const label = ev.mode === 'TERMINATOR' ? 'COMMANDO (HERO)' : 'HERO';
                    this.showModeBanner(`TỈ LỆ LÂY NHIỄM ${ev.arg1}% — NHẤN [E] ĐỂ HÓA ${label}!`, 'hero', 4500);
                    playUiSound('NANO/HUMANBOSSREADY.wav', 0.75);
                }
                break;
            }
            case 'hero': {
                const label = ev.mode === 'TERMINATOR' ? `COMMANDO ${ev.arg1} (7.000 HP)` : `HERO ${ev.arg1}`;
                this.showModeBanner(`⚔ CHIẾN BINH HUYỀN THOẠI ${label} XUẤT HIỆN!`, 'hero', 4200);
                if (ev.arg1 === this.playerName) {
                    this.myRole = 3;
                    this.heroEligible = false;
                    const prompt = document.getElementById('cf-hero-prompt');
                    if (prompt) prompt.hidden = true;
                    this.setPortraitSrc('/suic-ui/PLAYMAIN/ICON/HP_FLINE_HERO.png');
                    playUiSound(this.isFemale ? 'NANO/WomanHeroAppear.wav' : 'NANO/HumanBossAppear.wav', 0.85);
                } else {
                    playUiSound('CORE/UI_SPECIALKILL2.wav', 0.8);
                }
                break;
            }
            case 'permkill':
                this.showModeBanner(`${ev.arg1} ĐÃ BỊ TIÊU DIỆT VĨNH VIỄN!`, 'hero', 2800);
                playUiSound('NANO/JIANGSHINANO_DIE.wav', 0.75);
                break;
            case 'zrespawn':
                this.showModeBanner(`${ev.arg1} ĐANG HỒI SINH SAU 4s! (DÙNG DAO ĐỂ KẾT LIỄU)`, 'danger', 2400);
                if (ev.arg1 && ev.arg1.toLowerCase() === this.playerName.toLowerCase()) {
                    this.startRespawnCountdown(4.0);
                }
                break;
            case 'supply_drop':
                this.showModeBanner('📦 HÒM TIẾP TẾ ĐÃ RƠI XUỐNG BẢN ĐỒ!', 'hero', 3600);
                playUiSound('NANO/Nano2_Supply_Helicopter.wav', 0.8);
                break;
            case 'supply_pick':
                this.showModeBanner(`📦 ${ev.arg1} ĐÃ NHẶT HÒM TIẾP TẾ (+ĐẠN & GIÁP AC)!`, 'hero', 3000);
                playUiSound('CORE/UI_NOTIFY.wav', 0.75);
                break;
            case 'win':
                this.clearC4Countdown();
                this.stopZombieAmbience();
                if (ev.mode === 'td') {
                    if (ev.arg1 === 'DRAW') {
                        this.showModeBanner('HẾT GIỜ · HAI ĐỘI HÒA NHAU!', '', 4000, true);
                        playUiSound('CORE/UI_NOTIFY.wav', 0.8);
                    } else {
                        const isBl = ev.arg1 === 'BL';
                        this.showModeBanner(isBl ? 'BLACK LIST CHIẾN THẮNG ĐẤU ĐỘI!' : 'GLOBAL RISK CHIẾN THẮNG ĐẤU ĐỘI!', isBl ? 'danger' : 'hero', 4000, true);
                        playUiSound(this.roleMsg(isBl ? 'Round_End_DM_BL.wav' : 'Round_End_DM_GR.wav'), 0.8);
                    }
                } else {
                    const isZ = ev.arg1 === 'ZOMBIE';
                    this.showModeBanner(isZ ? 'PHE ZOMBIE CHIẾN THẮNG!' : 'PHE CHIẾN BINH CHIẾN THẮNG!', isZ ? 'danger' : 'hero', 4000, true);
                    playUiSound(isZ ? 'NANO/NANOGHOSTWIN.wav' : 'NANO/SodierWin.wav', 0.8);
                }
                break;
        }
    }

    private renderScoreTop() {
        const blEl = document.getElementById('cf-score-bl');
        const grEl = document.getElementById('cf-score-gr');
        const blCnt = document.getElementById('cf-cnt-bl');
        const grCnt = document.getElementById('cf-cnt-gr');
        if (blEl) blEl.textContent = String(this.teamScore.BL);
        if (grEl) grEl.textContent = String(this.teamScore.GR);
        const blTotal = this.players.filter(p => p.team === 'TERRORIST').length;
        const grTotal = this.players.filter(p => p.team === 'CT').length;
        const isZombie = this.currentMode === 'TERMINATOR' || this.currentMode === 'nano_d';
        const isGhost = this.currentMode === 'ghost';
        const blTag = isZombie ? 'ZOMBIE' : isGhost ? 'GHOST' : 'BL';
        const grTag = isZombie ? 'CHIẾN BINH' : isGhost ? 'ĐẶC NHIỆM' : 'GR';
        if (blCnt) blCnt.textContent = `${blTotal} ${blTag}`;
        if (grCnt) grCnt.textContent = `${grTotal} ${grTag}`;
    }

    private startTimerLoop() {
        window.setInterval(() => this.renderTimer(), 500);
    }

    private renderTimer() {
        const el = document.getElementById('cf-timer');
        if (!el) return;
        if (this.currentMode === 'td' && !this.tdRule.startsWith('time_')) {
            el.textContent = '∞';
            return;
        }
        const elapsed = Math.floor((Date.now() - this.roundUpdatedAt) / 1000);
        const rem = Math.max(0, this.roundSeconds - elapsed);
        const mm = Math.floor(rem / 60);
        const ss = String(rem % 60).padStart(2, '0');
        el.textContent = `${mm}:${ss}`;
    }

    private renderScoreboard() {
        const blBody = document.getElementById('sb-bl-body');
        const grBody = document.getElementById('sb-gr-body');
        if (!blBody || !grBody) return;
        const renderTeam = (team: string) =>
            this.players
                .filter(p => p.team === team)
                .sort((a, b) => b.frags - a.frags || a.deaths - b.deaths)
                .map(p => `<tr class="${p.uid === this.myUid ? 'me' : ''}"><td>${esc(p.name)}${p.bot ? ' <span class="bot-tag">BOT</span>' : ''}</td><td>${p.frags}</td><td>${p.deaths}</td></tr>`)
                .join('');
        blBody.innerHTML = renderTeam('TERRORIST') || '<tr><td colspan="3" class="empty">Chưa có người chơi</td></tr>';
        grBody.innerHTML = renderTeam('CT') || '<tr><td colspan="3" class="empty">Chưa có người chơi</td></tr>';
    }

    private onMatchEnd(ev: Extract<HudEvent, { type: 'matchend' }>) {
        this.matchEnded = true;
        this.mobileControls.releaseAll();
        this.stopZombieAmbience();
        this.clearC4Countdown();
        this.clearRespawnCountdown();
        this.toggleEscMenu(false);
        this.toggleDrawer(false);
        this.closeChat(false);
        const sb = document.getElementById('cf-scoreboard');
        if (sb) sb.hidden = true;

        const modal = document.getElementById('cf-matchend');
        if (!modal) return;
        modal.hidden = false;
        window.dispatchEvent(new CustomEvent('cf-unlock-pointer'));
        const won = ev.reward?.won ?? (ev.winTeam === 'GR' || ev.winTeam === 'HUMAN');
        const titleEl = document.getElementById('me-result-title');
        const scoreEl = document.getElementById('me-score-line');
        const gpEl = document.getElementById('me-gp-gain');
        const gpTotEl = document.getElementById('me-gp-total');
        const expEl = document.getElementById('me-exp-gain');
        const rankEl = document.getElementById('me-rank-info');
        const kdEl = document.getElementById('me-kd-val');
        const tbody = document.getElementById('me-players-body');

        if (titleEl) {
            const isDraw = ev.winTeam === 'DRAW';
            titleEl.textContent = isDraw ? 'HÒA NHAU!' : (won ? 'CHIẾN THẮNG!' : 'THẤT BẠI!');
            titleEl.classList.toggle('lose', !won && !isDraw);
        }
        const teamLabel1 = (ev.mode === 'TERMINATOR' || ev.mode === 'nano_d') ? 'ZOMBIE' : 'BL';
        const teamLabel2 = (ev.mode === 'TERMINATOR' || ev.mode === 'nano_d') ? 'CHIẾN BINH' : 'GR';
        if (scoreEl) {
            scoreEl.textContent = `${teamLabel1} ${ev.score1} - ${ev.score2} ${teamLabel2} · Đội thắng: ${ev.winTeam}`;
        }
        if (ev.reward) {
            if (gpEl) gpEl.textContent = `+${ev.reward.gpGain.toLocaleString()} GP`;
            if (gpTotEl) gpTotEl.textContent = `Tổng GP: ${ev.reward.totalGp.toLocaleString()}`;
            if (expEl) expEl.textContent = `+${ev.reward.expGain.toLocaleString()} EXP`;
            if (rankEl) {
                rankEl.textContent = ev.reward.leveledUp
                    ? `THĂNG CẤP: ${ev.reward.newRank}!`
                    : `Quân hàm: ${ev.reward.newRank}`;
            }
            if (kdEl) kdEl.textContent = `${ev.reward.kills} / ${ev.reward.deaths}`;
        }
        if (tbody) {
            const rows = (ev.players && ev.players.length > 0 ? ev.players : this.players)
                .slice()
                .sort((a, b) => (b.frags - a.frags) || (a.deaths - b.deaths));
            tbody.innerHTML = rows.map((p, idx) => {
                const kd = p.deaths > 0 ? (p.frags / p.deaths).toFixed(2) : `${p.frags}.00`;
                const isMe = (this.myUid && p.uid === this.myUid) || p.name === this.playerName;
                const pTeam = p.team === 'TERRORIST' ? teamLabel1 : teamLabel2;
                return `<tr class="${isMe ? 'me-self' : ''}"><td>${idx + 1}</td><td>${esc(p.name)}${p.bot ? ' <span class="bot-tag">BOT</span>' : ''}</td><td>${pTeam}</td><td>${p.frags}</td><td>${p.deaths}</td><td>${kd}</td></tr>`;
            }).join('');
        }
        playUiSound(won ? 'CORE/UI_Ace_Inform.wav' : 'CORE/UI_NOTIFY.wav', 0.8);
        modal.hidden = false;
    }
}
