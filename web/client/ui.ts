export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

export const esc = (s: string) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const NAME_KEY = 'ckoggy:name';

export function savedName(): string {
    try {
        return localStorage.getItem(NAME_KEY) || 'Steve';
    } catch {
        return 'Steve';
    }
}

export function saveName(name: string) {
    try { localStorage.setItem(NAME_KEY, name); } catch { /* */ }
}

export function isSafariBrowser(): boolean {
    const ua = navigator.userAgent || '';
    return (/safari/i.test(ua) && !/chrome|chromium|crios|fxios|edgios|edg|opr|opera|android/i.test(ua))
        || (/iPhone|iPad|iPod/i.test(ua) && /AppleWebKit/i.test(ua));
}

export function isStandalonePwa(): boolean {
    const nav = navigator as Navigator & { standalone?: boolean };
    return Boolean(nav.standalone || window.matchMedia?.('(display-mode: standalone)').matches);
}

export function isMobileDevice(): boolean {
    if (new URLSearchParams(window.location.search).get('mobile') === '1') return true;
    const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches) && (navigator.maxTouchPoints || 0) > 0;
    const smallTouch = (navigator.maxTouchPoints || 0) > 0 && Math.min(window.innerWidth, window.innerHeight) <= 900;
    return Boolean(uaMobile || coarse || smallTouch);
}

export function defaultTouch(): boolean {
    return isMobileDevice();
}

let orientDismissed = false;

export function resetMobileOrientDismiss() {
    orientDismissed = false;
    syncMobileEnvironment();
}

export function dismissMobileOrientPrompt() {
    orientDismissed = true;
    try { window.scrollTo(0, 1); } catch { /* ignore */ }
    syncMobileEnvironment();
}

function getFullscreenEl(): Element | null {
    const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        mozFullScreenElement?: Element | null;
        msFullscreenElement?: Element | null;
    };
    return document.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement || doc.msFullscreenElement || null;
}

export function syncMobileEnvironment(): boolean {
    const mobile = isMobileDevice();
    const safari = isSafariBrowser();
    const standalone = isStandalonePwa();
    const portrait = window.innerHeight > window.innerWidth;
    if (!portrait) orientDismissed = false;

    document.body.classList.toggle('cf-mobile', mobile);
    document.body.classList.toggle('cf-safari', safari);
    document.body.classList.toggle('cf-pwa', standalone);
    document.body.classList.toggle('cf-portrait', mobile && portrait);
    document.body.classList.toggle('cf-landscape', mobile && !portrait);

    const mobBar = document.getElementById('cf-mobile-controls');
    if (mobBar) mobBar.hidden = !mobile;

    const fsBtn = document.getElementById('btn-mobile-fs');
    if (fsBtn) {
        fsBtn.textContent = getFullscreenEl() ? '⛶ Đang Full' : (standalone ? '⛶ PWA Full' : '⛶ Toàn màn');
    }

    const orientBar = document.getElementById('mobile-orient-bar');
    if (orientBar) {
        orientBar.hidden = !mobile || !portrait || orientDismissed;
        const msg = document.getElementById('mobile-orient-msg');
        if (msg) {
            msg.textContent = 'Xoay ngang điện thoại để tiếp tục sử dụng & chiến đấu trên CF Mobile';
        }
    }
    return mobile;
}

type FsCapableEl = HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    mozRequestFullScreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
};

async function raceTimeout<T>(p: Promise<T>, ms = 400): Promise<T | undefined> {
    let timer = 0;
    try {
        return await Promise.race([
            p,
            new Promise<undefined>((resolve) => {
                timer = window.setTimeout(() => resolve(undefined), ms);
            }),
        ]);
    } catch {
        return undefined;
    } finally {
        clearTimeout(timer);
    }
}

async function tryRequestFullscreenEl(el: FsCapableEl): Promise<boolean> {
    if (getFullscreenEl()) return true;
    if (el.requestFullscreen) {
        await raceTimeout(el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions));
        if (getFullscreenEl()) return true;
        await raceTimeout(el.requestFullscreen());
        if (getFullscreenEl()) return true;
    }
    const vendor = el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if (vendor) {
        try {
            await raceTimeout(Promise.resolve(vendor.call(el)));
            if (getFullscreenEl()) return true;
        } catch { /* continue */ }
    }
    return Boolean(getFullscreenEl());
}

export async function forceMobileFullscreenAndLandscape(): Promise<{ fullscreen: boolean; landscape: boolean }> {
    const root = document.documentElement as FsCapableEl;
    const body = document.body as FsCapableEl | null;
    let fullscreen = Boolean(getFullscreenEl());
    if (!fullscreen) {
        fullscreen = await tryRequestFullscreenEl(root);
        if (!fullscreen && body) {
            fullscreen = await tryRequestFullscreenEl(body);
        }
    }
    if (!fullscreen) {
        try { window.scrollTo(0, 1); } catch { /* ignore */ }
    }

    let landscape = window.innerWidth >= window.innerHeight;
    const orientation = screen.orientation as (ScreenOrientation & { lock?: (mode: string) => Promise<void> }) | undefined;
    if (orientation?.lock) {
        await raceTimeout(orientation.lock('landscape'));
        landscape = window.innerWidth >= window.innerHeight;
    }

    const statusEl = document.getElementById('mobile-orient-status');
    if (!fullscreen && !landscape) {
        const msg = (isSafariBrowser() && !isStandalonePwa())
            ? "iPhone Safari chặn API Toàn màn hình trên tab web: hãy bấm Chia sẻ (↑) → 'Thêm vào Màn hình chính', hoặc xoay ngang máy thủ công."
            : 'Trình duyệt chưa cấp phép Toàn màn hình / Xoay ngang tự động. Hãy xoay ngang điện thoại hoặc bấm "Tiếp tục ở màn hình dọc".';
        if (statusEl) { statusEl.textContent = msg; statusEl.hidden = false; }
        showToast(msg, 5500);
    } else if (fullscreen && window.innerHeight > window.innerWidth) {
        const msg = '✅ Đã bật Toàn màn hình! Hãy xoay ngang máy (tắt Khóa xoay) hoặc bấm "Tiếp tục ở màn hình dọc" để vào ngay.';
        if (statusEl) { statusEl.textContent = msg; statusEl.hidden = false; }
        showToast('✅ Đã bật Toàn màn hình!', 3200);
    } else if (statusEl) {
        statusEl.hidden = true;
    }

    syncMobileEnvironment();
    window.dispatchEvent(new Event('resize'));
    return { fullscreen, landscape };
}

export function isPlaying(): boolean {
    return !$('game').hidden;
}

let unloadAllowed = false;
export function allowUnload() {
    unloadAllowed = true;
}

let toastTimer = 0;
export function showToast(msg: string, ms = 3200) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { el.hidden = true; }, ms);
}

export function setLoading(title: string, detail = '', pct?: number, mapLabel?: string, bgUrl?: string) {
    const auth = document.getElementById('auth-screen');
    if (auth) auth.hidden = true;
    const portal = document.getElementById('portal');
    if (portal) portal.hidden = true;
    $('loading').hidden = false;
    $('loading-title').textContent = title;
    $('loading-detail').textContent = detail;
    if (mapLabel !== undefined) {
        const lbl = document.getElementById('loading-map-label');
        if (lbl) lbl.textContent = mapLabel;
    }
    if (bgUrl !== undefined) {
        const bg = document.getElementById('loading-bg') as HTMLImageElement | null;
        if (bg) {
            if (bgUrl) {
                bg.hidden = false;
                bg.onerror = () => { bg.hidden = true; };
                bg.src = bgUrl;
            } else {
                bg.hidden = true;
            }
        }
    }
    const pctEl = document.getElementById('loading-pct');
    const bar = $('loading-bar');
    if (pct === undefined) {
        bar.style.width = '30%';
        bar.classList.add('indeterminate');
        if (pctEl) pctEl.textContent = '…';
    } else {
        const p = Math.max(2, Math.min(100, Math.round(pct * 100)));
        bar.classList.remove('indeterminate');
        bar.style.width = `${p}%`;
        if (pctEl) pctEl.textContent = `${p}%`;
    }
}

export function enterGame(canvas: HTMLCanvasElement) {
    document.body.classList.remove('cf-modal-open', 'cf-chat-open');
    canvas.style.cursor = 'none';
    $('loading').hidden = true;
    const portal = document.getElementById('portal');
    if (portal) portal.hidden = true;
    $('game').hidden = false;
    canvas.focus();
    if (isMobileDevice()) {
        syncMobileEnvironment();
        try { window.scrollTo(0, 1); } catch { /* ignore */ }
        window.dispatchEvent(new Event('cf-lock-pointer'));
    }
}

export function setupGameGuards(canvas: HTMLCanvasElement, fullscreenInput: HTMLInputElement) {
    const nav = navigator as Navigator & { keyboard?: { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void } };

    const tryKeyLock = async () => {
        if (fullscreenInput.checked && document.fullscreenElement && nav.keyboard?.lock) {
            try { await nav.keyboard.lock(['Escape', 'KeyW', 'KeyR', 'Tab']); } catch { /* */ }
        }
    };

    const modalOpen = () => {
        const drawer = document.getElementById('cf-drawer');
        const escMenu = document.getElementById('cf-esc-menu');
        const matchEnd = document.getElementById('cf-matchend');
        const chatBar = document.getElementById('cf-chat-bar');
        const touchEditor = document.getElementById('cf-touch-editor');
        return Boolean(
            (drawer && !drawer.hidden)
            || (escMenu && !escMenu.hidden)
            || (matchEnd && !matchEnd.hidden)
            || (chatBar && !chatBar.hidden)
            || (touchEditor && !touchEditor.hidden),
        );
    };

    const plDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement')
        || Object.getOwnPropertyDescriptor(document, 'pointerLockElement');
    let mobileVirtualLocked = false;
    if (isMobileDevice()) {
        try {
            if (document.body && !document.body.requestPointerLock) {
                (document.body as HTMLElement & { requestPointerLock?: () => Promise<void> }).requestPointerLock = () => Promise.resolve();
            }
            Object.defineProperty(document, 'pointerLockElement', {
                configurable: true,
                get: () => {
                    if (isMobileDevice() && mobileVirtualLocked && isPlaying() && !modalOpen()) {
                        return canvas;
                    }
                    return plDesc?.get ? plDesc.get.call(document) : null;
                },
            });
        } catch { /* ignore if platform disallows override */ }
    }

    const syncMobileVirtualLock = (want: boolean) => {
        if (!isMobileDevice()) return;
        const next = want && isPlaying() && !modalOpen();
        if (next === mobileVirtualLocked) return;
        mobileVirtualLocked = next;
        canvas.classList.toggle('pl-locked', next);
        document.dispatchEvent(new Event('pointerlockchange'));
    };

    const rawExitPointerLock = document.exitPointerLock?.bind(document);
    document.exitPointerLock = () => {
        if (isPlaying() && !modalOpen()) return;
        if (isMobileDevice()) {
            syncMobileVirtualLock(false);
            return;
        }
        if (rawExitPointerLock) rawExitPointerLock();
    };

    const rawRequestPointerLock = canvas.requestPointerLock?.bind(canvas);
    canvas.requestPointerLock = (options?: PointerLockOptions) => {
        if (!isPlaying() || modalOpen()) return Promise.resolve();
        if (isMobileDevice()) {
            syncMobileVirtualLock(true);
            return Promise.resolve();
        }
        if (!rawRequestPointerLock) return Promise.resolve();
        try {
            return Promise.resolve(rawRequestPointerLock(options)).catch(() => undefined);
        } catch {
            return Promise.resolve();
        }
    };

    let warnedLockBlocked = false;
    let pendingLock = false;
    let lockRetryTimer = 0;

    const unlockForModal = () => {
        pendingLock = false;
        if (lockRetryTimer) {
            window.clearTimeout(lockRetryTimer);
            lockRetryTimer = 0;
        }
        document.body.classList.add('cf-modal-open');
        canvas.classList.remove('pl-locked');
        canvas.style.cursor = 'auto';
        if (isMobileDevice()) {
            syncMobileVirtualLock(false);
            return;
        }
        if (document.pointerLockElement && rawExitPointerLock) {
            try { rawExitPointerLock(); } catch { /* */ }
        }
    };

    const lockPointer = (retryOnCooldown = true) => {
        if (!isPlaying() || modalOpen()) return;
        if (isMobileDevice()) {
            document.body.classList.remove('cf-modal-open');
            syncMobileVirtualLock(true);
            return;
        }
        document.body.classList.remove('cf-modal-open');
        canvas.style.cursor = 'none';
        if (document.pointerLockElement === canvas || !rawRequestPointerLock) {
            pendingLock = false;
            return;
        }
        try {
            Promise.resolve(rawRequestPointerLock()).then(() => {
                pendingLock = false;
            }).catch((err: unknown) => {
                const name = (err as { name?: string })?.name || '';
                pendingLock = true;
                if (retryOnCooldown && (name === 'SecurityError' || name === 'NotAllowedError')) {
                    if (lockRetryTimer) window.clearTimeout(lockRetryTimer);
                    lockRetryTimer = window.setTimeout(() => {
                        if (pendingLock && isPlaying() && !modalOpen()) lockPointer(false);
                    }, 1300);
                }
                if (!warnedLockBlocked && name === 'WrongDocumentError') {
                    warnedLockBlocked = true;
                    showToast('Trình duyệt nhúng chặn khóa chuột! Hãy mở http://localhost:27016 bằng Chrome hoặc Edge để khóa chuột & bắn bình thường.', 9000);
                }
            });
        } catch {
            pendingLock = true;
        }
    };

    window.addEventListener('cf-unlock-pointer', () => unlockForModal());
    window.addEventListener('cf-unlock-chat', () => {
        pendingLock = false;
        if (lockRetryTimer) {
            window.clearTimeout(lockRetryTimer);
            lockRetryTimer = 0;
        }
        document.body.classList.add('cf-chat-open');
        canvas.classList.remove('pl-locked');
        canvas.style.cursor = 'auto';
        if (isMobileDevice()) {
            syncMobileVirtualLock(false);
            return;
        }
        if (document.pointerLockElement && rawExitPointerLock) {
            try { rawExitPointerLock(); } catch { /* */ }
        }
    });
    window.addEventListener('cf-lock-pointer', () => {
        if (!isPlaying() || modalOpen()) return;
        document.body.classList.remove('cf-chat-open');
        canvas.focus();
        lockPointer(true);
    });

    let wasLocked = false;
    document.addEventListener('pointerlockchange', () => {
        const locked = document.pointerLockElement === canvas;
        canvas.classList.toggle('pl-locked', locked);
        if (locked) {
            pendingLock = false;
            document.body.classList.remove('cf-modal-open');
            canvas.style.cursor = 'none';
        } else if (isPlaying() && modalOpen()) {
            document.body.classList.add('cf-modal-open');
            canvas.style.cursor = 'auto';
        }
        if (wasLocked && !locked && isPlaying() && !modalOpen() && !isMobileDevice()) {
            unlockForModal();
            window.dispatchEvent(new CustomEvent('cf-open-esc', { detail: { force: true } }));
        }
        wasLocked = locked;
    });
    document.addEventListener('pointerlockerror', (e) => {
        if (isPlaying() && !modalOpen()) pendingLock = true;
        console.warn('[web] pointerlockerror', e);
    });

    let wasFullscreen = Boolean(document.fullscreenElement);
    document.addEventListener('fullscreenchange', () => {
        syncMobileEnvironment();
        const isFs = Boolean(document.fullscreenElement);
        if (isFs) {
            tryKeyLock();
            if (isPlaying() && !modalOpen()) canvas.focus();
        } else {
            if (nav.keyboard?.unlock) {
                try { nav.keyboard.unlock(); } catch { /* */ }
            }
            if (wasFullscreen && isPlaying() && !modalOpen()) {
                unlockForModal();
                window.dispatchEvent(new CustomEvent('cf-open-esc', { detail: { force: true } }));
            }
        }
        wasFullscreen = isFs;
    });

    // Synchronous pointer lock on click/mousedown (or pending re-lock after ESC close)
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const reacquireOnInput = () => {
        if (!isPlaying() || modalOpen()) return;
        canvas.focus();
        lockPointer(false);
    };
    canvas.addEventListener('mousedown', reacquireOnInput);
    canvas.addEventListener('click', reacquireOnInput);
    window.addEventListener('pointerdown', (e) => {
        if (!pendingLock || !isPlaying() || modalOpen()) return;
        if ((e.target as HTMLElement | null)?.closest('#cf-esc-menu, #cf-drawer, #cf-matchend')) return;
        reacquireOnInput();
    }, true);

    window.addEventListener('beforeunload', (e) => {
        if (!isPlaying() || unloadAllowed) return;
        e.preventDefault();
        e.returnValue = '';
    });
}
