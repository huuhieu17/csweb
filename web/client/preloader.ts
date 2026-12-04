import {
    clearAssetsCache,
    getAssetsCacheStatus,
    prefetchAssets,
    prefetchMaps,
} from './assets';
import { PRECACHE_ENGINE_URLS } from './engine';
import { $, mb, showToast } from './ui';

type PreloadCatalog = {
    maps: { id: string; label: string; loadingImage?: string }[];
    allWeapons: { itemIcon?: string; selectIcon?: string; buyIcon?: string; ammoIcon?: string; killIcon?: string }[];
    characters: { portrait: string }[];
};

type AssetsMeta = {
    version: string;
    size: number;
    files: number;
    unpacked: number;
};

const AUTO_KEY = 'cfsteve:preload_auto';
const POPULAR_MAPS = ['#TD_yunshuchuan-b', '#cf_blacktown', '#cf_satellite', '#NanoBar', '#NanoResort'];

type BeforeInstallPromptEvent = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export class GamePreloader {
    private assetsMeta?: AssetsMeta;
    private catalog?: PreloadCatalog;
    private ctrl: AbortController | null = null;
    private taskMode: 'idle' | 'pwa' | 'core' | 'maps' = 'idle';
    private coreDone = 0;
    private coreTotal = 0;
    private coreComplete = false;
    private cachedMapCount = 0;
    private totalMapCount = 0;
    private pwaDone = 0;
    private pwaTotal = 0;
    private pwaReady = false;
    private installEvt: BeforeInstallPromptEvent | null = null;
    private swReg: ServiceWorkerRegistration | null = null;

    constructor() {
        this.bindModalEvents();
        this.initPwa();
    }

    private isAutoEnabled(): boolean {
        return localStorage.getItem(AUTO_KEY) !== '0';
    }

    private setAutoEnabled(v: boolean) {
        localStorage.setItem(AUTO_KEY, v ? '1' : '0');
    }

    private initPwa() {
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.installEvt = e as BeforeInstallPromptEvent;
            this.renderInstallButton();
        });
        window.addEventListener('appinstalled', () => {
            this.installEvt = null;
            this.renderInstallButton();
            showToast('Đã cài đặt CF Steve (PWA) thành công!');
        });

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js', { scope: '/' })
                .then((reg) => {
                    this.swReg = reg;
                })
                .catch(() => undefined);
        }
    }

    private renderInstallButton() {
        const btn = document.getElementById('btn-pwa-install');
        if (btn) btn.hidden = !this.installEvt;
    }

    private bindModalEvents() {
        document.getElementById('btn-preload-status')?.addEventListener('click', () => {
            void this.openModal();
        });
        document.getElementById('btn-preload-close')?.addEventListener('click', () => {
            $('preload-modal').hidden = true;
        });
        document.getElementById('preload-modal')?.addEventListener('click', (e) => {
            if (e.target === $('preload-modal')) $('preload-modal').hidden = true;
        });
        document.getElementById('btn-preload-toggle')?.addEventListener('click', () => {
            if (this.taskMode !== 'idle') {
                this.pause();
            } else {
                void this.startBackgroundSequence(true);
            }
        });
        document.getElementById('btn-preload-pwa')?.addEventListener('click', () => {
            void this.runPwaPrecache(true);
        });
        document.getElementById('btn-preload-maps-popular')?.addEventListener('click', () => {
            void this.downloadMaps(false);
        });
        document.getElementById('btn-preload-maps-all')?.addEventListener('click', () => {
            void this.downloadMaps(true);
        });
        document.getElementById('btn-preload-clear')?.addEventListener('click', async () => {
            this.pause();
            await clearAssetsCache();
            if ('caches' in window) {
                const keys = await caches.keys().catch(() => [] as string[]);
                await Promise.all(keys.map(k => caches.delete(k).catch(() => false)));
            }
            this.pwaReady = false;
            this.pwaDone = 0;
            this.pwaTotal = 0;
            await this.refreshStatus();
            showToast('Đã xóa bộ nhớ đệm dữ liệu game & PWA!');
        });
        document.getElementById('btn-pwa-install')?.addEventListener('click', async () => {
            if (!this.installEvt) return;
            await this.installEvt.prompt();
            await this.installEvt.userChoice.catch(() => undefined);
            this.installEvt = null;
            this.renderInstallButton();
        });
        const autoChk = document.getElementById('chk-preload-auto') as HTMLInputElement | null;
        if (autoChk) {
            autoChk.checked = this.isAutoEnabled();
            autoChk.addEventListener('change', () => {
                this.setAutoEnabled(autoChk.checked);
                if (autoChk.checked && this.taskMode === 'idle' && !this.coreComplete) {
                    void this.startBackgroundSequence(false);
                }
            });
        }
    }

    async attach(assetsMeta: AssetsMeta | undefined, catalog: PreloadCatalog) {
        this.assetsMeta = assetsMeta;
        this.catalog = catalog;
        this.totalMapCount = catalog.maps.length;
        await this.refreshStatus();

        if (this.isAutoEnabled() && (!this.coreComplete || !this.pwaReady)) {
            window.setTimeout(() => {
                if (this.taskMode === 'idle') {
                    void this.startBackgroundSequence(false);
                }
            }, 1400);
        }
    }

    async openModal() {
        $('preload-modal').hidden = false;
        this.renderInstallButton();
        await this.refreshStatus();
    }

    pause() {
        if (this.ctrl) {
            this.ctrl.abort();
            this.ctrl = null;
        }
        if (this.taskMode !== 'idle') {
            this.taskMode = 'idle';
            this.renderUi();
        }
    }

    pauseForGame() {
        this.pause();
        const modal = document.getElementById('preload-modal');
        if (modal) modal.hidden = true;
    }

    async refreshStatus() {
        if (this.assetsMeta) {
            const st = await getAssetsCacheStatus(this.assetsMeta.version, this.assetsMeta.size);
            this.coreComplete = st.complete;
            this.coreDone = st.cachedBytes;
            this.coreTotal = st.totalBytes;
            this.cachedMapCount = st.cachedMaps.length;
        }
        if ('caches' in window && !this.pwaTotal) {
            const urls = this.collectPwaUrls();
            this.pwaTotal = urls.length;
            try {
                let hits = 0;
                for (const u of urls.slice(0, 12)) {
                    if (await caches.match(u)) hits++;
                }
                if (hits >= Math.min(8, urls.length)) {
                    const appCache = await caches.open('cf-steve-app-v1');
                    const appKeys = await appCache.keys();
                    const mediaCache = await caches.open('cf-steve-media-v1');
                    const mediaKeys = await mediaCache.keys();
                    this.pwaDone = Math.min(this.pwaTotal, appKeys.length + mediaKeys.length);
                    this.pwaReady = this.pwaDone >= Math.min(this.pwaTotal, 10);
                }
            } catch { /* ignore */ }
        }
        this.renderUi();
        await this.updateStorageQuota();
    }

    private async updateStorageQuota() {
        const el = document.getElementById('preload-storage-info');
        if (!el) return;
        try {
            if (navigator.storage?.estimate) {
                const est = await navigator.storage.estimate();
                const used = est.usage || 0;
                const quota = est.quota || 0;
                el.textContent = quota > 0
                    ? `Bộ nhớ trình duyệt đang dùng: ${mb(used)} / ${mb(quota)}`
                    : `Bộ nhớ trình duyệt đang dùng: ${mb(used)}`;
                return;
            }
        } catch { /* ignore */ }
        el.textContent = 'Hỗ trợ lưu trữ IndexedDB & CacheStorage PWA';
    }

    private collectPwaUrls(): string[] {
        const set = new Set<string>([
            '/',
            '/manifest.webmanifest',
            '/icon-192.png',
            '/icon-512.png',
            '/rez-ui/UI_GNB/CFMark.PNG',
            '/suic-ui/LOADING/START.png',
            ...PRECACHE_ENGINE_URLS,
        ]);

        document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
            try {
                const u = new URL(el.src, location.origin);
                if (u.origin === location.origin && u.pathname.startsWith('/assets/')) set.add(u.pathname);
            } catch { /* ignore */ }
        });
        document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]').forEach((el) => {
            try {
                const u = new URL(el.href, location.origin);
                if (u.origin === location.origin && u.pathname.startsWith('/assets/')) set.add(u.pathname);
            } catch { /* ignore */ }
        });

        if (this.catalog) {
            for (const c of this.catalog.characters) {
                if (c.portrait) set.add(c.portrait);
            }
            for (const w of this.catalog.allWeapons) {
                const thumb = w.itemIcon || w.selectIcon || w.buyIcon || w.ammoIcon;
                if (thumb) set.add(thumb);
                if (w.killIcon) set.add(w.killIcon);
            }
            for (const m of this.catalog.maps) {
                if (m.loadingImage) set.add(m.loadingImage);
            }
        }
        return [...set].filter(u => u.startsWith('/'));
    }

    async runPwaPrecache(showNotice = false): Promise<void> {
        const urls = this.collectPwaUrls();
        this.pwaTotal = urls.length;
        if (!urls.length) return;

        this.taskMode = 'pwa';
        this.renderUi();

        const sw = this.swReg?.active || navigator.serviceWorker?.controller;
        if (sw) {
            await new Promise<void>((resolve) => {
                const ch = new MessageChannel();
                const timeout = window.setTimeout(() => resolve(), 45000);
                ch.port1.onmessage = (ev) => {
                    const msg = ev.data;
                    if (!msg) return;
                    if (msg.type === 'PRECACHE_PROGRESS') {
                        this.pwaDone = msg.done;
                        this.pwaTotal = msg.total;
                        this.renderUi();
                    } else if (msg.type === 'PRECACHE_DONE') {
                        clearTimeout(timeout);
                        this.pwaDone = msg.done;
                        this.pwaTotal = msg.total;
                        this.pwaReady = true;
                        resolve();
                    }
                };
                sw.postMessage({ type: 'PRECACHE_URLS', urls }, [ch.port2]);
            });
        } else if ('caches' in window) {
            const cache = await caches.open('cf-steve-app-v1');
            let done = 0;
            for (let i = 0; i < urls.length; i += 4) {
                const batch = urls.slice(i, i + 4);
                await Promise.all(batch.map(async (u) => {
                    try {
                        if (!(await cache.match(u))) {
                            const r = await fetch(u);
                            if (r.ok) await cache.put(u, r);
                        }
                    } catch { /* ignore */ }
                    done++;
                }));
                this.pwaDone = done;
                this.renderUi();
            }
            this.pwaReady = true;
        }

        if (this.taskMode === 'pwa') this.taskMode = 'idle';
        this.renderUi();
        await this.updateStorageQuota();
        if (showNotice) showToast('Đã lưu cache PWA tài nguyên & WASM!');
    }

    async startBackgroundSequence(manual = false) {
        if (this.taskMode !== 'idle') return;
        this.ctrl = new AbortController();
        const signal = this.ctrl.signal;

        try {
            if (!this.pwaReady) {
                await this.runPwaPrecache(false);
            }
            if (signal.aborted) return;

            if (this.assetsMeta && !this.coreComplete) {
                this.taskMode = 'core';
                this.renderUi();
                const ok = await prefetchAssets(
                    '/game/valve.zip',
                    this.assetsMeta.version,
                    this.assetsMeta.size,
                    (done, total) => {
                        this.coreDone = done;
                        this.coreTotal = total;
                        this.renderUi();
                    },
                    signal,
                );
                if (ok) {
                    this.coreComplete = true;
                    if (manual) showToast('Đã tải xong gói dữ liệu game!');
                }
            }
            if (signal.aborted) return;

            if (this.catalog && this.cachedMapCount === 0) {
                const picks = POPULAR_MAPS.filter(id => this.catalog!.maps.some(m => m.id.toLowerCase() === id.toLowerCase()));
                const list = picks.length ? picks : this.catalog.maps.slice(0, 5).map(m => m.id);
                if (list.length) {
                    this.taskMode = 'maps';
                    this.renderUi();
                    await prefetchMaps(list, () => {
                        void this.refreshStatus();
                    }, signal);
                }
            }
        } catch (err) {
            if ((err as { name?: string })?.name !== 'AbortError' && manual) {
                showToast(`Lỗi tải nền: ${(err as Error).message}`);
            }
        } finally {
            this.taskMode = 'idle';
            this.ctrl = null;
            await this.refreshStatus();
        }
    }

    async downloadMaps(all: boolean) {
        if (!this.catalog?.maps.length) return;
        this.pause();
        this.ctrl = new AbortController();
        this.taskMode = 'maps';
        this.renderUi();

        const targetIds = all
            ? this.catalog.maps.map(m => m.id)
            : POPULAR_MAPS.filter(id => this.catalog!.maps.some(m => m.id.toLowerCase() === id.toLowerCase()));

        try {
            await prefetchMaps(
                targetIds.length ? targetIds : this.catalog.maps.slice(0, 6).map(m => m.id),
                (done, total, cur) => {
                    const st = document.getElementById('preload-maps-detail');
                    if (st) st.textContent = `Đang tải bản đồ ${done}/${total}: ${cur}`;
                },
                this.ctrl.signal,
            );
            showToast(all ? 'Đã tải xong toàn bộ bản đồ!' : 'Đã tải xong các bản đồ phổ biến!');
        } catch { /* ignore */ }
        this.taskMode = 'idle';
        this.ctrl = null;
        await this.refreshStatus();
    }

    private renderUi() {
        const pill = document.getElementById('btn-preload-status');
        const corePct = this.coreTotal > 0 ? Math.min(100, Math.round((this.coreDone / this.coreTotal) * 100)) : 0;
        const pwaPct = this.pwaTotal > 0 ? Math.min(100, Math.round((this.pwaDone / this.pwaTotal) * 100)) : 0;

        if (pill) {
            pill.classList.toggle('downloading', this.taskMode !== 'idle');
            pill.classList.toggle('ready', this.taskMode === 'idle' && this.coreComplete);
            if (this.taskMode === 'pwa') {
                pill.textContent = `⬇ Cache PWA ${pwaPct}%`;
            } else if (this.taskMode === 'core') {
                pill.textContent = `⬇ Tải nền ${corePct}%`;
            } else if (this.taskMode === 'maps') {
                pill.textContent = `⬇ Tải Map (${this.cachedMapCount}/${this.totalMapCount})`;
            } else if (this.coreComplete) {
                pill.textContent = '✓ Dữ liệu sẵn sàng';
            } else if (this.coreDone > 0) {
                pill.textContent = `⏸ Đã tải ${corePct}%`;
            } else {
                pill.textContent = '⬇ Tải trước game';
            }
        }

        const coreBar = document.getElementById('preload-core-bar');
        const coreDetail = document.getElementById('preload-core-detail');
        if (coreBar) coreBar.style.width = `${corePct}%`;
        if (coreDetail) {
            coreDetail.textContent = this.coreTotal > 0
                ? `${mb(this.coreDone)} / ${mb(this.coreTotal)} (${corePct}%)${this.coreComplete ? ' · Đã hoàn tất' : ''}`
                : 'Đang kiểm tra gói tài nguyên…';
        }

        const pwaBar = document.getElementById('preload-pwa-bar');
        const pwaDetail = document.getElementById('preload-pwa-detail');
        if (pwaBar) pwaBar.style.width = `${pwaPct}%`;
        if (pwaDetail) {
            pwaDetail.textContent = this.pwaTotal > 0
                ? `${this.pwaDone} / ${this.pwaTotal} tài nguyên (${pwaPct}%)${this.pwaReady ? ' · Đã lưu PWA' : ''}`
                : 'Chưa lưu cache PWA';
        }

        const mapsBar = document.getElementById('preload-maps-bar');
        const mapsDetail = document.getElementById('preload-maps-detail');
        const mapPct = this.totalMapCount > 0 ? Math.min(100, Math.round((this.cachedMapCount / this.totalMapCount) * 100)) : 0;
        if (mapsBar) mapsBar.style.width = `${mapPct}%`;
        if (mapsDetail && this.taskMode !== 'maps') {
            mapsDetail.textContent = `Đã lưu ${this.cachedMapCount} / ${this.totalMapCount} bản đồ vào trình duyệt`;
        }

        const toggleBtn = document.getElementById('btn-preload-toggle');
        if (toggleBtn) {
            toggleBtn.textContent = this.taskMode !== 'idle'
                ? '⏸ Tạm dừng tải nền'
                : (this.coreComplete ? '✓ Đã tải xong gói chính' : (this.coreDone > 0 ? '▶ Tiếp tục tải nền' : '▶ Bắt đầu tải nền'));
            (toggleBtn as HTMLButtonElement).disabled = this.taskMode === 'idle' && this.coreComplete;
        }
    }
}
