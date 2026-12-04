export type MobileControlId =
    | 'joystick'
    | 'fire'
    | 'fireLeft'
    | 'jump'
    | 'crouch'
    | 'reload'
    | 'alt'
    | 'weapons'
    | 'bag'
    | 'score'
    | 'chat'
    | 'settings';

export interface MobileControlItem {
    x: number;
    y: number;
    scale: number;
    opacity: number;
    visible: boolean;
}

export type MobileLayoutConfig = Record<MobileControlId, MobileControlItem>;

export const MOBILE_CONTROL_META: Record<MobileControlId, { label: string; kind: 'joy' | 'btn' | 'weapons' }> = {
    joystick: { label: 'Cụm Di Chuyển', kind: 'joy' },
    crouch: { label: 'Ngồi (Crouch)', kind: 'btn' },
    fire: { label: 'Nút Bắn Phải', kind: 'btn' },
    fireLeft: { label: 'Nút Bắn Trái', kind: 'btn' },
    jump: { label: 'Nhảy', kind: 'btn' },
    reload: { label: 'Nạp Đạn', kind: 'btn' },
    alt: { label: 'Ngắm / Chém Phải', kind: 'btn' },
    weapons: { label: 'Khung Đổi Súng', kind: 'weapons' },
    bag: { label: 'Balo [B]', kind: 'btn' },
    score: { label: 'Bảng Điểm', kind: 'btn' },
    chat: { label: 'Mở Chat', kind: 'btn' },
    settings: { label: 'Cài Đặt', kind: 'btn' },
};

export const DEFAULT_MOBILE_LAYOUT: MobileLayoutConfig = {
    settings: { x: 1.5, y: 2.5, scale: 0.95, opacity: 0.92, visible: true },
    score: { x: 1.5, y: 14.5, scale: 0.92, opacity: 0.88, visible: true },
    bag: { x: 1.5, y: 23.5, scale: 0.92, opacity: 0.88, visible: true },
    chat: { x: 1.5, y: 32.5, scale: 0.9, opacity: 0.88, visible: true },
    joystick: { x: 7.5, y: 46, scale: 0.98, opacity: 0.88, visible: true },
    fireLeft: { x: 22.5, y: 55, scale: 0.95, opacity: 0.9, visible: true },
    crouch: { x: 2.5, y: 78, scale: 0.98, opacity: 0.9, visible: true },
    weapons: { x: 70, y: 2.5, scale: 1.0, opacity: 0.94, visible: true },
    jump: { x: 88, y: 34, scale: 1.0, opacity: 0.9, visible: true },
    fire: { x: 77, y: 52, scale: 1.15, opacity: 0.92, visible: true },
    reload: { x: 67, y: 78, scale: 0.95, opacity: 0.9, visible: true },
    alt: { x: 88, y: 75, scale: 0.95, opacity: 0.9, visible: true },
};

const STORAGE_KEY = 'cfsteve:mobileLayout_v2';

function cloneDefaults(): MobileLayoutConfig {
    const out = {} as MobileLayoutConfig;
    (Object.keys(DEFAULT_MOBILE_LAYOUT) as MobileControlId[]).forEach((k) => {
        out[k] = { ...DEFAULT_MOBILE_LAYOUT[k] };
    });
    return out;
}

export function normalizeMobileLayout(raw?: Partial<Record<string, Partial<MobileControlItem>>> | null): MobileLayoutConfig {
    const base = cloneDefaults();
    if (!raw || typeof raw !== 'object') return base;
    const hasV2 = Boolean(raw.fireLeft);
    const clamp = (n: unknown, min: number, max: number, fallback: number) => {
        const v = Number(n);
        return Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v * 100) / 100)) : fallback;
    };
    (Object.keys(base) as MobileControlId[]).forEach((k) => {
        if (!hasV2 && (k === 'bag' || k === 'score' || k === 'chat' || k === 'fireLeft')) return;
        const src = raw[k];
        if (!src || typeof src !== 'object') return;
        base[k] = {
            x: clamp(src.x, 0, 94, base[k].x),
            y: clamp(src.y, 0, 92, base[k].y),
            scale: clamp(src.scale, 0.65, 1.6, base[k].scale),
            opacity: clamp(src.opacity, 0.3, 1, base[k].opacity),
            visible: src.visible !== false,
        };
    });
    return base;
}

export function loadMobileLayout(): MobileLayoutConfig {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return normalizeMobileLayout(JSON.parse(raw));
    } catch { /* ignore */ }
    return cloneDefaults();
}

export function storeMobileLayoutLocal(layout: MobileLayoutConfig | null) {
    try {
        if (!layout) {
            localStorage.removeItem(STORAGE_KEY);
        } else {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeMobileLayout(layout)));
        }
    } catch { /* ignore */ }
}

function controlVisualHtml(id: MobileControlId): string {
    switch (id) {
        case 'joystick':
            return `<div class="cf-joy-ring"><div class="cf-joy-thumb"></div></div>`;
        case 'fire':
            return `<div class="cf-mob-circle big fire"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M21 8c0-2 3-5 3-5s3 3 3 5v9h-6V8zm-1 11h8v16h-8V19zm-1 18h10v4H19v-4z"/></svg></div>`;
        case 'fireLeft':
            return `<div class="cf-mob-circle fire-left"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M21 8c0-2 3-5 3-5s3 3 3 5v9h-6V8zm-1 11h8v16h-8V19zm-1 18h10v4H19v-4z"/></svg></div>`;
        case 'jump':
            return `<div class="cf-mob-circle"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="21" cy="7" r="3.2" fill="currentColor"/><path fill="currentColor" d="M13 15l5-4 6 3 4-3 2 2.4-5.5 4.2-3.5-1.5-2.5 4.5 4.5 5-1.6 6.4-2.8-.7 1.2-4.8-4.5-4.3-3.2 4.3-4.6-.5.5-2.8 3.6.3 3.4-5.2-4-1.8-.9-2.1z"/></svg></div>`;
        case 'crouch':
            return `<div class="cf-mob-circle"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="19" cy="9" r="3" fill="currentColor"/><path fill="currentColor" d="M11 17l6-3.5 6.5 2.5 3.5-2.5 1.5 2.2-4.5 3.5-3.8-1.4-2 3.2 4.8 3.5v6h-3v-4.5l-4.6-3.2-3.4 4.2-2.2-1.8 3.6-4.7-2.4-4z"/></svg></div>`;
        case 'reload':
            return `<div class="cf-mob-circle"><svg viewBox="0 0 36 36" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M25.5 13A8.5 8.5 0 0 0 10.5 14M10.5 23A8.5 8.5 0 0 0 25.5 22"/><path fill="currentColor" d="M27 8l.5 6.5L21 13zM9 28l-.5-6.5L15 23z"/></svg></div>`;
        case 'alt':
            return `<div class="cf-mob-circle"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" d="M18 6v5M18 25v5M6 18h5M25 18h5"/><circle cx="18" cy="18" r="2" fill="currentColor"/></svg></div>`;
        case 'bag':
            return `<div class="cf-mob-pill"><span>Balo</span></div>`;
        case 'score':
            return `<div class="cf-mob-pill"><span>Điểm</span></div>`;
        case 'chat':
            return `<div class="cf-mob-circle sm"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M5 7h22v14H13l-5 4v-4H5V7z"/></svg></div>`;
        case 'settings':
            return `<div class="cf-mob-circle sm"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M19.4 4l.8 2.8c.7.2 1.3.6 1.9 1l2.7-1 2.2 3.8-2 2c.1.5.1.9.1 1.4s0 .9-.1 1.4l2 2-2.2 3.8-2.7-1c-.6.4-1.2.8-1.9 1l-.8 2.8h-4.8l-.8-2.8c-.7-.2-1.3-.6-1.9-1l-2.7 1L6.6 17.4l2-2c-.1-.5-.1-.9-.1-1.4s0-.9.1-1.4l-2-2 2.2-3.8 2.7 1c.6-.4 1.2-.8 1.9-1L14.2 4h5.2zM17 11.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg></div>`;
        case 'weapons':
            return `
                <div class="cf-mob-wpn-dock">
                    <div class="cf-mw-col-main">
                        <button type="button" class="cf-mw-card active" data-mob-slot="1">
                            <img id="mob-wpn-1-img" src="" alt="" hidden>
                            <div class="cf-mw-meta"><span id="mob-wpn-1-name">Chính</span><strong id="mob-wpn-1-ammo">--/--</strong></div>
                        </button>
                        <button type="button" class="cf-mw-card" data-mob-slot="2">
                            <img id="mob-wpn-2-img" src="" alt="" hidden>
                            <div class="cf-mw-meta"><span id="mob-wpn-2-name">Phụ</span><strong id="mob-wpn-2-ammo">--/--</strong></div>
                        </button>
                    </div>
                    <div class="cf-mw-col-side">
                        <button type="button" class="cf-mw-mini" data-mob-slot="3"><img id="mob-wpn-3-img" src="" alt="" hidden><span>Dao</span></button>
                        <button type="button" class="cf-mw-mini" data-mob-slot="4"><img id="mob-wpn-4-img" src="" alt="" hidden><span>Bom</span></button>
                    </div>
                </div>`;
    }
}

export function applyControlLayoutStyle(el: HTMLElement, cfg: MobileControlItem, isEditor = false) {
    el.style.left = `${cfg.x}%`;
    el.style.top = `${cfg.y}%`;
    el.style.transform = `scale(${cfg.scale})`;
    el.style.transformOrigin = 'top left';
    if (isEditor) {
        el.hidden = false;
        el.style.opacity = cfg.visible ? String(cfg.opacity) : '0.26';
        el.classList.toggle('is-hidden-ctrl', !cfg.visible);
    } else {
        el.hidden = !cfg.visible;
        el.style.opacity = String(cfg.opacity);
    }
}

export class MobileControlsOverlay {
    private root: HTMLElement | null;
    private layout: MobileLayoutConfig;
    private crouched = false;
    private move = { f: false, b: false, l: false, r: false };
    private joyTouchId: number | null = null;

    // Smooth FPS empty-space touch/drag camera aim state
    private aimSens = 2.5;
    private aimTouchId: number | null = null;
    private aimSource: 'bg' | 'fire' | 'mouse' | null = null;
    private aimMouseDown = false;
    private aimLastX = 0;
    private aimLastY = 0;
    private aimLastMoveAt = 0;
    private aimRemX = 0;
    private aimRemY = 0;
    private aimPendingX = 0;
    private aimPendingY = 0;
    private aimRaf = 0;
    private fireTouchId: number | null = null;
    private fireLeftTouchId: number | null = null;
    private activeFireSources = new Set<'fire' | 'fireLeft'>();

    constructor(
        private exec: (cmd: string) => void,
        private actions: {
            onMenu: () => void;
            onBag: () => void;
            onScore: () => void;
            onChat: () => void;
            onSlot: (slot: number) => void;
        },
    ) {
        this.root = document.getElementById('cf-mobile-controls');
        this.layout = loadMobileLayout();
        this.mount();
        this.bindGlobalAimMove();
        window.addEventListener('cf-mobile-layout-updated', () => {
            this.layout = loadMobileLayout();
            this.applyLayout();
        });
    }

    setSensitivity(sens: number) {
        const v = Number(sens);
        if (Number.isFinite(v)) {
            this.aimSens = Math.max(0.5, Math.min(8, v));
        }
    }

    private mount() {
        if (!this.root) return;
        this.root.innerHTML = '';
        const aimBg = document.createElement('div');
        aimBg.id = 'cf-aim-bg';
        aimBg.className = 'cf-aim-bg';
        this.root.appendChild(aimBg);
        this.bindAimSurface(aimBg);

        (Object.keys(MOBILE_CONTROL_META) as MobileControlId[]).forEach((id) => {
            const wrap = document.createElement('div');
            wrap.className = `cf-mob-ctrl cf-mob-${id}`;
            wrap.dataset.ctrlId = id;
            wrap.innerHTML = controlVisualHtml(id);
            this.root!.appendChild(wrap);
            this.bindControl(id, wrap);
        });
        this.applyLayout();
    }

    applyLayout() {
        if (!this.root) return;
        (Object.keys(this.layout) as MobileControlId[]).forEach((id) => {
            const el = this.root!.querySelector<HTMLElement>(`[data-ctrl-id="${id}"]`);
            if (el) applyControlLayoutStyle(el, this.layout[id], false);
        });
    }

    releaseAll() {
        if (this.move.f) this.exec('-forward');
        if (this.move.b) this.exec('-back');
        if (this.move.l) this.exec('-moveleft');
        if (this.move.r) this.exec('-moveright');
        this.move = { f: false, b: false, l: false, r: false };
        this.joyTouchId = null;
        const thumb = this.root?.querySelector<HTMLElement>('.cf-joy-thumb');
        if (thumb) thumb.style.transform = 'translate3d(0px, 0px, 0)';
        this.activeFireSources.clear();
        this.fireTouchId = null;
        this.fireLeftTouchId = null;
        this.exec('-attack');
        this.exec('-attack2');
        this.exec('-jump');
        this.exec('-reload');
        this.stopAim();
        if (this.crouchHeld()) {
            this.crouched = false;
            this.exec('-duck');
            this.root?.querySelector('[data-ctrl-id="crouch"]')?.classList.remove('is-toggled');
        }
    }

    private stopAim() {
        this.aimTouchId = null;
        this.aimSource = null;
        this.aimMouseDown = false;
        this.aimRemX = 0;
        this.aimRemY = 0;
        this.aimPendingX = 0;
        this.aimPendingY = 0;
        if (this.aimRaf) {
            cancelAnimationFrame(this.aimRaf);
            this.aimRaf = 0;
        }
    }

    private emitLookDelta(mx: number, my: number) {
        const canvas = document.getElementById('canvas') as HTMLCanvasElement | null;
        if (!canvas) return;
        if (document.pointerLockElement !== canvas) {
            window.dispatchEvent(new Event('cf-lock-pointer'));
        }
        const ev = new MouseEvent('mousemove', {
            bubbles: true,
            cancelable: true,
            movementX: mx,
            movementY: my,
        });
        if (ev.movementX !== mx || ev.movementY !== my) {
            try {
                Object.defineProperty(ev, 'movementX', { value: mx });
                Object.defineProperty(ev, 'movementY', { value: my });
            } catch { /* ignore */ }
        }
        canvas.dispatchEvent(ev);
    }

    private queueLookDelta(mx: number, my: number) {
        this.aimPendingX += mx;
        this.aimPendingY += my;
        if (this.aimRaf) return;
        this.aimRaf = requestAnimationFrame(() => {
            this.aimRaf = 0;
            const px = this.aimPendingX;
            const py = this.aimPendingY;
            this.aimPendingX = 0;
            this.aimPendingY = 0;
            if (px !== 0 || py !== 0) this.emitLookDelta(px, py);
        });
    }

    private startAim(clientX: number, clientY: number, source: 'bg' | 'fire' | 'mouse', touchId: number | null) {
        this.aimTouchId = touchId;
        this.aimSource = source;
        this.aimMouseDown = touchId === null;
        this.aimLastX = clientX;
        this.aimLastY = clientY;
        this.aimLastMoveAt = performance.now();
        this.aimRemX = 0;
        this.aimRemY = 0;
        const canvas = document.getElementById('canvas');
        if (canvas && document.pointerLockElement !== canvas) {
            window.dispatchEvent(new Event('cf-lock-pointer'));
        }
    }

    private moveAim(clientX: number, clientY: number) {
        const now = performance.now();
        const dx = clientX - this.aimLastX;
        const dy = clientY - this.aimLastY;
        const dtMs = Math.max(4, Math.min(40, now - this.aimLastMoveAt));
        this.aimLastX = clientX;
        this.aimLastY = clientY;
        this.aimLastMoveAt = now;

        const dist = Math.hypot(dx, dy);
        if (dist < 0.01 || dist > 220) return;

        // Responsive FPS touch aim curve: precise at slow drags, fast 180/360 flicks at speed
        const speed = dist / dtMs;
        const accel = 1 + Math.min(1.75, speed * 0.95);
        const sensScale = this.aimSens / 2.5;
        const gainX = 3.5 * accel * sensScale;
        const gainY = 2.55 * accel * sensScale;

        this.aimRemX += dx * gainX;
        this.aimRemY += dy * gainY;
        const mx = Math.trunc(this.aimRemX);
        const my = Math.trunc(this.aimRemY);
        this.aimRemX -= mx;
        this.aimRemY -= my;
        if (mx !== 0 || my !== 0) {
            this.queueLookDelta(mx, my);
        }
    }

    private bindGlobalAimMove() {
        window.addEventListener('touchmove', (e) => {
            if (this.aimTouchId === null) return;
            for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                if (t.identifier === this.aimTouchId) {
                    this.moveAim(t.clientX, t.clientY);
                    break;
                }
            }
        }, { passive: true });
        const onTouchEndOrCancel = (e: TouchEvent) => {
            if (this.aimTouchId === null) return;
            for (let i = 0; i < e.changedTouches.length; i++) {
                if (e.changedTouches[i].identifier === this.aimTouchId) {
                    this.stopAim();
                    break;
                }
            }
        };
        window.addEventListener('touchend', onTouchEndOrCancel);
        window.addEventListener('touchcancel', onTouchEndOrCancel);
        window.addEventListener('mousemove', (e) => {
            if (this.aimMouseDown) this.moveAim(e.clientX, e.clientY);
        });
        window.addEventListener('mouseup', () => {
            if (this.aimMouseDown) this.stopAim();
        });
    }

    private bindAimSurface(el: HTMLElement) {
        el.addEventListener('touchstart', (e) => {
            if (!document.body.classList.contains('cf-mobile')) return;
            e.preventDefault();
            e.stopPropagation();
            if (this.aimTouchId !== null) {
                const stillActive = Array.from(e.touches).some(t => t.identifier === this.aimTouchId);
                if (!stillActive) this.stopAim();
            }
            if (this.aimTouchId === null && e.changedTouches[0]) {
                const t = e.changedTouches[0];
                this.startAim(t.clientX, t.clientY, 'bg', t.identifier);
            }
        }, { passive: false });
        el.addEventListener('mousedown', (e) => {
            if (!document.body.classList.contains('cf-mobile') || e.button !== 0) return;
            e.stopPropagation();
            if (!this.aimMouseDown) {
                this.startAim(e.clientX, e.clientY, 'mouse', null);
            }
        });
    }

    private crouchHeld() {
        return this.crouched;
    }

    private updateJoystick(dx: number, dy: number, maxR: number) {
        const dist = Math.hypot(dx, dy);
        const clamped = dist > maxR ? maxR / dist : 1;
        const cx = dx * clamped;
        const cy = dy * clamped;
        const thumb = this.root?.querySelector<HTMLElement>('.cf-joy-thumb');
        if (thumb) thumb.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;

        const nx = cx / maxR;
        const ny = cy / maxR;
        const dead = 0.24;
        const next = {
            f: ny < -dead,
            b: ny > dead,
            l: nx < -dead,
            r: nx > dead,
        };
        if (next.f !== this.move.f) this.exec(next.f ? '+forward' : '-forward');
        if (next.b !== this.move.b) this.exec(next.b ? '+back' : '-back');
        if (next.l !== this.move.l) this.exec(next.l ? '+moveleft' : '-moveleft');
        if (next.r !== this.move.r) this.exec(next.r ? '+moveright' : '-moveright');
        this.move = next;
    }

    private bindControl(id: MobileControlId, el: HTMLElement) {
        const stop = (e: Event) => e.stopPropagation();

        if (id === 'joystick') {
            const onMovePoint = (clientX: number, clientY: number) => {
                const ring = el.querySelector<HTMLElement>('.cf-joy-ring');
                if (!ring) return;
                const r = ring.getBoundingClientRect();
                const cx = r.left + r.width / 2;
                const cy = r.top + r.height / 2;
                this.updateJoystick(clientX - cx, clientY - cy, Math.max(24, r.width * 0.36));
            };
            const resetJoy = () => {
                this.joyTouchId = null;
                this.updateJoystick(0, 0, 40);
            };
            el.addEventListener('touchstart', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (this.joyTouchId === null && e.changedTouches[0]) {
                    this.joyTouchId = e.changedTouches[0].identifier;
                    onMovePoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
                }
            }, { passive: false });
            el.addEventListener('touchmove', (e) => {
                e.preventDefault();
                e.stopPropagation();
                for (let i = 0; i < e.changedTouches.length; i++) {
                    const t = e.changedTouches[i];
                    if (t.identifier === this.joyTouchId) {
                        onMovePoint(t.clientX, t.clientY);
                        break;
                    }
                }
            }, { passive: false });
            el.addEventListener('touchend', (e) => {
                e.stopPropagation();
                for (let i = 0; i < e.changedTouches.length; i++) {
                    if (e.changedTouches[i].identifier === this.joyTouchId) {
                        resetJoy();
                        break;
                    }
                }
            });
            el.addEventListener('touchcancel', (e) => {
                e.stopPropagation();
                resetJoy();
            });
            // Mouse fallback for PC preview testing (?mobile=1)
            let mouseDown = false;
            el.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                mouseDown = true;
                onMovePoint(e.clientX, e.clientY);
            });
            window.addEventListener('mousemove', (e) => { if (mouseDown) onMovePoint(e.clientX, e.clientY); });
            window.addEventListener('mouseup', () => {
                if (mouseDown) {
                    mouseDown = false;
                    resetJoy();
                }
            });
            return;
        }

        if (id === 'weapons') {
            el.addEventListener('touchstart', stop, { passive: true });
            el.querySelectorAll<HTMLButtonElement>('[data-mob-slot]').forEach((btn) => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const slot = Number(btn.dataset.mobSlot || 1);
                    this.actions.onSlot(slot);
                });
            });
            return;
        }

        if (id === 'settings' || id === 'bag' || id === 'score' || id === 'chat') {
            el.addEventListener('touchstart', stop, { passive: true });
            el.addEventListener('mousedown', stop);
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                if (id === 'settings') this.actions.onMenu();
                else if (id === 'bag') this.actions.onBag();
                else if (id === 'score') this.actions.onScore();
                else if (id === 'chat') this.actions.onChat();
            });
            return;
        }

        if (id === 'crouch') {
            const toggle = (e: Event) => {
                e.preventDefault();
                e.stopPropagation();
                this.crouched = !this.crouched;
                this.exec(this.crouched ? '+duck' : '-duck');
                el.classList.toggle('is-toggled', this.crouched);
            };
            el.addEventListener('touchstart', toggle, { passive: false });
            el.addEventListener('mousedown', toggle);
            return;
        }

        const cmdMap: Record<'fire' | 'fireLeft' | 'jump' | 'reload' | 'alt', string> = {
            fire: 'attack',
            fireLeft: 'attack',
            jump: 'jump',
            reload: 'reload',
            alt: 'attack2',
        };
        const cmd = cmdMap[id];
        const isFireBtn = id === 'fire' || id === 'fireLeft';
        const down = (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
            el.classList.add('is-pressed');
            if (isFireBtn) {
                const wasEmpty = this.activeFireSources.size === 0;
                this.activeFireSources.add(id);
                if (wasEmpty) this.exec('+attack');
            } else {
                this.exec(`+${cmd}`);
            }
            if (id === 'fire' && document.body.classList.contains('cf-mobile')) {
                const te = e as TouchEvent;
                const me = e as MouseEvent;
                if (te.changedTouches?.[0]) {
                    const t = te.changedTouches[0];
                    this.fireTouchId = t.identifier;
                    if (this.aimTouchId === null) {
                        this.startAim(t.clientX, t.clientY, 'fire', t.identifier);
                    }
                } else if (typeof me.clientX === 'number' && !te.changedTouches && !this.aimMouseDown && this.aimTouchId === null) {
                    this.startAim(me.clientX, me.clientY, 'mouse', null);
                }
            } else if (id === 'fireLeft') {
                const te = e as TouchEvent;
                if (te.changedTouches?.[0]) {
                    this.fireLeftTouchId = te.changedTouches[0].identifier;
                }
            }
        };
        const up = (e: Event) => {
            e.stopPropagation();
            if (id === 'fire') {
                const te = e as TouchEvent;
                if (te.changedTouches) {
                    let releasedFire = false;
                    for (let i = 0; i < te.changedTouches.length; i++) {
                        const tid = te.changedTouches[i].identifier;
                        if (tid === this.fireTouchId) {
                            this.fireTouchId = null;
                            releasedFire = true;
                        }
                        if (this.aimSource === 'fire' && tid === this.aimTouchId) {
                            this.stopAim();
                        }
                    }
                    if (!releasedFire) return;
                } else {
                    this.fireTouchId = null;
                    if (this.aimSource === 'fire' || this.aimSource === 'mouse') this.stopAim();
                }
            } else if (id === 'fireLeft') {
                const te = e as TouchEvent;
                if (te.changedTouches) {
                    let released = false;
                    for (let i = 0; i < te.changedTouches.length; i++) {
                        if (te.changedTouches[i].identifier === this.fireLeftTouchId) {
                            this.fireLeftTouchId = null;
                            released = true;
                        }
                    }
                    if (!released) return;
                } else {
                    this.fireLeftTouchId = null;
                }
            }
            el.classList.remove('is-pressed');
            if (isFireBtn) {
                this.activeFireSources.delete(id);
                if (this.activeFireSources.size === 0) this.exec('-attack');
            } else {
                this.exec(`-${cmd}`);
            }
        };
        el.addEventListener('touchstart', down, { passive: false });
        el.addEventListener('touchend', up);
        el.addEventListener('touchcancel', up);
        el.addEventListener('mousedown', down);
        if (isFireBtn) {
            window.addEventListener('mouseup', (e) => {
                if (el.classList.contains('is-pressed')) up(e);
            });
        } else {
            el.addEventListener('mouseup', up);
            el.addEventListener('mouseleave', up);
        }
    }

    updateWeaponCards(slots: { slot: number; name: string; icon?: string; active: boolean; clip: number | null; res: number | null }[]) {
        if (!this.root) return;
        for (const s of slots) {
            const btn = this.root.querySelector<HTMLButtonElement>(`[data-mob-slot="${s.slot}"]`);
            if (btn) btn.classList.toggle('active', s.active);
            const img = document.getElementById(`mob-wpn-${s.slot}-img`) as HTMLImageElement | null;
            if (img) {
                if (s.icon) {
                    img.src = s.icon;
                    img.hidden = false;
                } else {
                    img.hidden = true;
                }
            }
            const nameEl = document.getElementById(`mob-wpn-${s.slot}-name`);
            if (nameEl) nameEl.textContent = s.name;
            const ammoEl = document.getElementById(`mob-wpn-${s.slot}-ammo`);
            if (ammoEl && s.active) {
                ammoEl.textContent = s.clip === null ? '--/--' : `${s.clip}/${s.res ?? '--'}`;
            } else if (ammoEl && !s.active && ammoEl.textContent === '--/--') {
                ammoEl.textContent = s.slot <= 2 ? 'Sẵn' : '';
            }
        }
    }
}

export function openMobileLayoutEditor(opts: {
    onSave: (layout: MobileLayoutConfig) => Promise<void> | void;
    onClose?: () => void;
}) {
    const modal = document.getElementById('cf-touch-editor');
    const stage = document.getElementById('cf-editor-stage');
    if (!modal || !stage) return;

    let draft = loadMobileLayout();
    let selected: MobileControlId = 'fire';

    const nameEl = document.getElementById('mob-ed-name');
    const posEl = document.getElementById('mob-ed-pos');
    const scaleInput = document.getElementById('mob-ed-scale') as HTMLInputElement | null;
    const scaleVal = document.getElementById('mob-ed-scale-val');
    const alphaInput = document.getElementById('mob-ed-alpha') as HTMLInputElement | null;
    const alphaVal = document.getElementById('mob-ed-alpha-val');
    const visBtn = document.getElementById('mob-ed-toggle-vis') as HTMLButtonElement | null;

    const syncInspector = () => {
        const cur = draft[selected];
        if (nameEl) nameEl.textContent = MOBILE_CONTROL_META[selected].label;
        if (posEl) posEl.textContent = `X:${Math.round(cur.x)}% · Y:${Math.round(cur.y)}%`;
        if (scaleInput) scaleInput.value = String(cur.scale);
        if (scaleVal) scaleVal.textContent = `${Math.round(cur.scale * 100)}%`;
        if (alphaInput) alphaInput.value = String(cur.opacity);
        if (alphaVal) alphaVal.textContent = `${Math.round(cur.opacity * 100)}%`;
        if (visBtn) visBtn.textContent = cur.visible ? 'Đang hiện' : 'Đang ẩn';
        stage.querySelectorAll<HTMLElement>('[data-ed-id]').forEach((node) => {
            node.classList.toggle('is-selected', node.dataset.edId === selected);
        });
    };

    const renderStage = () => {
        stage.innerHTML = '';
        (Object.keys(MOBILE_CONTROL_META) as MobileControlId[]).forEach((id) => {
            const node = document.createElement('div');
            node.className = `cf-mob-ctrl cf-mob-${id} editor-item`;
            node.dataset.edId = id;
            node.innerHTML = `${controlVisualHtml(id)}<span class="ed-tag">${MOBILE_CONTROL_META[id].label}</span>`;
            applyControlLayoutStyle(node, draft[id], true);
            stage.appendChild(node);

            let dragging = false;
            let startX = 0;
            let startY = 0;
            let origPctX = 0;
            let origPctY = 0;

            node.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                selected = id;
                syncInspector();
                dragging = true;
                startX = e.clientX;
                startY = e.clientY;
                origPctX = draft[id].x;
                origPctY = draft[id].y;
                node.setPointerCapture(e.pointerId);
            });
            node.addEventListener('pointermove', (e) => {
                if (!dragging) return;
                const rect = stage.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const dxPct = ((e.clientX - startX) / rect.width) * 100;
                const dyPct = ((e.clientY - startY) / rect.height) * 100;
                draft[id].x = Math.max(0, Math.min(92, Math.round((origPctX + dxPct) * 10) / 10));
                draft[id].y = Math.max(0, Math.min(90, Math.round((origPctY + dyPct) * 10) / 10));
                applyControlLayoutStyle(node, draft[id], true);
                if (posEl) posEl.textContent = `X:${Math.round(draft[id].x)}% · Y:${Math.round(draft[id].y)}%`;
            });
            const endDrag = () => { dragging = false; };
            node.addEventListener('pointerup', endDrag);
            node.addEventListener('pointercancel', endDrag);
        });
        syncInspector();
    };

    const onScale = () => {
        if (!scaleInput) return;
        draft[selected].scale = Number(scaleInput.value || 1);
        const node = stage.querySelector<HTMLElement>(`[data-ed-id="${selected}"]`);
        if (node) applyControlLayoutStyle(node, draft[selected], true);
        syncInspector();
    };
    const onAlpha = () => {
        if (!alphaInput) return;
        draft[selected].opacity = Number(alphaInput.value || 0.9);
        const node = stage.querySelector<HTMLElement>(`[data-ed-id="${selected}"]`);
        if (node) applyControlLayoutStyle(node, draft[selected], true);
        syncInspector();
    };
    const onToggleVis = () => {
        draft[selected].visible = !draft[selected].visible;
        const node = stage.querySelector<HTMLElement>(`[data-ed-id="${selected}"]`);
        if (node) applyControlLayoutStyle(node, draft[selected], true);
        syncInspector();
    };
    const onReset = () => {
        draft = cloneDefaults();
        renderStage();
    };

    const cleanup = () => {
        scaleInput?.removeEventListener('input', onScale);
        alphaInput?.removeEventListener('input', onAlpha);
        visBtn?.removeEventListener('click', onToggleVis);
        document.getElementById('mob-ed-reset')?.removeEventListener('click', onReset);
        document.getElementById('mob-ed-cancel')?.removeEventListener('click', onCancel);
        document.getElementById('mob-ed-save')?.removeEventListener('click', onSaveClick);
        modal.hidden = true;
        opts.onClose?.();
    };
    const onCancel = () => cleanup();
    const onSaveClick = async () => {
        const clean = normalizeMobileLayout(draft);
        storeMobileLayoutLocal(clean);
        await opts.onSave(clean);
        window.dispatchEvent(new CustomEvent('cf-mobile-layout-updated'));
        cleanup();
    };

    scaleInput?.addEventListener('input', onScale);
    alphaInput?.addEventListener('input', onAlpha);
    visBtn?.addEventListener('click', onToggleVis);
    document.getElementById('mob-ed-reset')?.addEventListener('click', onReset);
    document.getElementById('mob-ed-cancel')?.addEventListener('click', onCancel);
    document.getElementById('mob-ed-save')?.addEventListener('click', onSaveClick);

    modal.hidden = false;
    renderStage();
}
