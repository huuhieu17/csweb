import { playUiSound } from './hud';
import { $, esc, showToast } from './ui';

export type GachaWeapon = {
    id: string;
    name: string;
    slot: number;
    isHero?: boolean;
    isCapsule?: boolean;
    clip: number;
    reserve: number;
    dmgMult: number;
    itemIcon?: string;
    selectIcon?: string;
    buyIcon?: string;
    ammoIcon?: string;
};

export type GachaCharacter = {
    id: string;
    name: string;
    sex: string;
    desc: string;
    portrait: string;
    isRare?: boolean;
};

export type GachaCapsule = {
    id: string;
    name: string;
    badge?: string;
    theme?: string;
    desc: string;
    vcoinCost?: number;
    gpCost?: number;
    gpBonus: number;
    pool: string[];
};

export type GachaReward = {
    kind: string;
    rare: boolean;
    isNew?: boolean;
    pityHit?: boolean;
    gp?: number;
    vcoin?: number;
    label: string;
    weapon?: GachaWeapon;
    character?: GachaCharacter;
};

type PoolEntry = {
    pid: string;
    kind: 'weapon' | 'char';
    id: string;
    name: string;
    img: string;
    owned: boolean;
    meta: string;
};

type HistoryItem = {
    label: string;
    img: string;
    rare: boolean;
};

export type GachaDeps = {
    getCatalog: () => { allWeapons: GachaWeapon[]; characters: GachaCharacter[]; capsules: GachaCapsule[] } | null;
    getUser: () => { ownedWeapons: string[]; ownedCharacters?: string[]; gachaPity?: number } | null;
    wpnThumb: (w: GachaWeapon) => string;
    wpnById: (id: string) => GachaWeapon | undefined;
    spinApi: (capsuleId: string, count: number) => Promise<{ user: unknown; rewards: GachaReward[]; pity?: number }>;
    onAfterSpin: (nextUser: unknown) => void;
};

function playTickBeep(freq = 760) {
    try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const win = window as unknown as { __cfGachaAudio?: AudioContext };
        const ctx = win.__cfGachaAudio || (win.__cfGachaAudio = new AudioCtx());
        if (ctx.state === 'suspended') void ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.055, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.038);
    } catch { /* ignore */ }
}

function machineImgFor(cap: GachaCapsule): string {
    if (cap.theme === 'vvip' || cap.theme === 'cyber') return '/rez-ui/UI_GachaShop/GachaMachineMassiveCash.PNG';
    return cap.vcoinCost ? '/rez-ui/UI_GachaShop/GachaMachineCash.PNG' : '/rez-ui/UI_GachaShop/GachaMachineGP.PNG';
}

export class GachaController {
    private deps: GachaDeps;
    private selectedCapId = '';
    private spinning = false;
    private skipResolve: (() => void) | null = null;
    private history: HistoryItem[] = [];

    constructor(deps: GachaDeps) {
        this.deps = deps;
        document.getElementById('btn-gacha-skip')?.addEventListener('click', () => {
            this.skipResolve?.();
        });
    }

    private resolvePoolEntries(cap: GachaCapsule): PoolEntry[] {
        const cat = this.deps.getCatalog();
        const u = this.deps.getUser();
        if (!cat) return [];
        const ownedW = new Set((u?.ownedWeapons || []).map(x => x.toLowerCase()));
        const ownedC = new Set((u?.ownedCharacters || ['SWAT', 'OMOH']).map(x => x.toLowerCase()));
        return cap.pool.map((pid): PoolEntry | null => {
            if (pid.startsWith('char:')) {
                const cid = pid.slice(5);
                const ch = cat.characters.find(c => c.id.toLowerCase() === cid.toLowerCase());
                if (!ch) return null;
                return {
                    pid,
                    kind: 'char',
                    id: ch.id,
                    name: ch.name,
                    img: ch.portrait,
                    owned: ownedC.has(ch.id.toLowerCase()),
                    meta: `Nhân vật · ${ch.sex}`,
                };
            }
            const w = this.deps.wpnById(pid);
            if (!w) return null;
            return {
                pid,
                kind: 'weapon',
                id: w.id,
                name: w.name,
                img: this.deps.wpnThumb(w),
                owned: ownedW.has(w.id.toLowerCase()),
                meta: `Đạn ${w.clip}/${w.reserve} · DMG x${w.dmgMult}`,
            };
        }).filter((x): x is PoolEntry => Boolean(x));
    }

    private rewardVisual(r: GachaReward): { img: string; title: string } {
        if (r.weapon) return { img: this.deps.wpnThumb(r.weapon), title: r.weapon.name };
        if (r.character) return { img: r.character.portrait, title: r.character.name };
        return {
            img: r.vcoin ? '/rez-ui/UI_GachaShop/VCOINGACHAITEM.PNG' : '/rez-ui/UI_GachaShop/GPGachaItem.PNG',
            title: r.label,
        };
    }

    private updatePityBar() {
        const pity = Math.max(0, Math.min(10, Number(this.deps.getUser()?.gachaPity || 0)));
        const txt = document.getElementById('gacha-pity-text');
        const fill = document.getElementById('gacha-pity-fill');
        if (txt) txt.textContent = `${pity} / 10`;
        if (fill) fill.style.width = `${Math.min(100, pity * 10)}%`;
    }

    private renderHistory() {
        const wrap = document.getElementById('gacha-history-wrap');
        const list = document.getElementById('gacha-history-list');
        if (!wrap || !list) return;
        if (!this.history.length) {
            wrap.hidden = true;
            return;
        }
        wrap.hidden = false;
        list.innerHTML = this.history.slice(0, 10).map(h => `
            <div class="history-chip ${h.rare ? 'rare' : ''}">
                ${h.img ? `<img src="${esc(h.img)}" alt="">` : ''}
                <span>${esc(h.label)}</span>
            </div>
        `).join('');
    }

    render() {
        const cat = this.deps.getCatalog();
        if (!cat || !cat.capsules.length) return;
        if (!this.selectedCapId || !cat.capsules.some(c => c.id === this.selectedCapId)) {
            this.selectedCapId = cat.capsules[0].id;
        }
        const activeCap = cat.capsules.find(c => c.id === this.selectedCapId) || cat.capsules[0];
        this.updatePityBar();

        $('capsule-list').innerHTML = cat.capsules.map((cap) => {
            const theme = cap.theme || (cap.vcoinCost ? 'vvip' : 'gp');
            const badge = cap.badge || (cap.vcoinCost ? 'VIP' : 'GP');
            const price = cap.vcoinCost ? `${cap.vcoinCost} Vcoin` : `${(cap.gpCost || 0).toLocaleString()} GP`;
            return `
                <button type="button" class="cap-tab ${cap.id === activeCap.id ? 'active' : ''}" data-select-cap="${esc(cap.id)}">
                    <img class="cap-tab-img" src="${esc(machineImgFor(cap))}" alt="">
                    <div class="cap-tab-info">
                        <div class="cap-tab-top">
                            <span class="cap-badge ${esc(theme)}">${esc(badge)}</span>
                            <span class="cap-tab-name">${esc(cap.name)}</span>
                        </div>
                        <div class="cap-tab-price ${cap.gpCost ? 'gp' : ''}">${esc(price)} / lượt</div>
                    </div>
                </button>
            `;
        }).join('');

        document.querySelectorAll<HTMLButtonElement>('[data-select-cap]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (this.spinning) return;
                this.selectedCapId = btn.dataset.selectCap || '';
                $('gacha-roulette-box').hidden = true;
                $('gacha-stage').hidden = true;
                this.render();
            });
        });

        const entries = this.resolvePoolEntries(activeCap);
        const ownedCount = entries.filter(e => e.owned).length;
        const price1 = activeCap.vcoinCost ? `${activeCap.vcoinCost} Vcoin` : `${(activeCap.gpCost || 0).toLocaleString()} GP`;
        const price5 = activeCap.vcoinCost ? `${activeCap.vcoinCost * 5} Vcoin` : `${((activeCap.gpCost || 0) * 5).toLocaleString()} GP`;

        $('gacha-hero-card').innerHTML = `
            <div class="gacha-hero-machine">
                <img src="${esc(machineImgFor(activeCap))}" alt="${esc(activeCap.name)}">
            </div>
            <div class="gacha-hero-body">
                <h3 class="gacha-hero-title">
                    <span class="cap-badge ${esc(activeCap.theme || 'vvip')}">${esc(activeCap.badge || 'VIP')}</span>
                    <span>${esc(activeCap.name)}</span>
                </h3>
                <p class="gacha-hero-desc">${esc(activeCap.desc)}</p>
                <div class="gacha-hero-meta">
                    <span class="gacha-meta-chip">Tỷ lệ Báu Vật: 32% / lượt</span>
                    <span class="gacha-meta-chip">Đã sưu tầm: ${ownedCount} / ${entries.length}</span>
                    <span class="gacha-meta-chip">Quà kèm tối thiểu: +${activeCap.gpBonus.toLocaleString()} GP</span>
                </div>
                <div class="gacha-hero-actions">
                    <button type="button" class="btn-spin1" data-spin-cap="${esc(activeCap.id)}" data-spin-cnt="1" ${this.spinning ? 'disabled' : ''}>Quay 1 Lần (${esc(price1)})</button>
                    <button type="button" class="btn-spin5" data-spin-cap="${esc(activeCap.id)}" data-spin-cnt="5" ${this.spinning ? 'disabled' : ''}>Mở 5 Quả Cầu (${esc(price5)})</button>
                </div>
            </div>
        `;

        $('gacha-pool-progress').textContent = `Sở hữu ${ownedCount}/${entries.length} báu vật trong bộ`;
        $('gacha-pool-grid').innerHTML = entries.map(e => `
            <div class="pool-item-card ${e.owned ? 'owned' : ''}">
                ${e.owned ? '<span class="pool-owned-tag">✓ Đã có</span>' : ''}
                <img src="${esc(e.img)}" alt="${esc(e.name)}">
                <div class="pool-item-name">${esc(e.name)}</div>
                <div class="pool-item-meta">${esc(e.meta)}</div>
            </div>
        `).join('');

        this.renderHistory();

        document.querySelectorAll<HTMLButtonElement>('[data-spin-cap]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const capId = btn.dataset.spinCap || activeCap.id;
                const count = Number(btn.dataset.spinCnt || 1);
                void this.runSpin(activeCap, capId, count, entries);
            });
        });
    }

    private waitOrSkip(ms: number): Promise<boolean> {
        return new Promise((resolve) => {
            let done = false;
            const finish = (skipped: boolean) => {
                if (done) return;
                done = true;
                clearTimeout(t);
                if (this.skipResolve === skipFn) this.skipResolve = null;
                resolve(skipped);
            };
            const skipFn = () => finish(true);
            this.skipResolve = skipFn;
            const t = window.setTimeout(() => finish(false), ms);
        });
    }

    private async animateSingleRoulette(reward: GachaReward, entries: PoolEntry[], fast: boolean) {
        const viewport = $('gacha-roulette-viewport');
        const track = $('gacha-roulette-track');
        $('gacha-crates-grid').hidden = true;
        viewport.hidden = false;

        const WIN_IDX = 26;
        const TOTAL = 34;
        const TILE_STEP = 120; // 112px tile + 8px gap
        const tiles: { img: string; title: string; rare: boolean; isWin: boolean }[] = [];
        for (let i = 0; i < TOTAL; i++) {
            if (i === WIN_IDX) {
                const vis = this.rewardVisual(reward);
                tiles.push({ img: vis.img, title: vis.title, rare: reward.rare, isWin: true });
            } else if (entries.length && Math.random() < 0.45) {
                const e = entries[Math.floor(Math.random() * entries.length)];
                tiles.push({ img: e.img, title: e.name, rare: true, isWin: false });
            } else {
                const isVc = Math.random() < 0.28;
                tiles.push({
                    img: isVc ? '/rez-ui/UI_GachaShop/VCOINGACHAITEM.PNG' : '/rez-ui/UI_GachaShop/GPGachaItem.PNG',
                    title: isVc ? 'Bonus GP & Vcoin' : 'Thưởng GP',
                    rare: false,
                    isWin: false,
                });
            }
        }

        track.style.transition = 'none';
        track.style.transform = 'translateX(0px)';
        track.innerHTML = tiles.map((t, idx) => `
            <div class="roul-tile ${t.rare ? 'rare' : ''}" data-tile-idx="${idx}">
                <img src="${esc(t.img)}" alt="">
                <span>${esc(t.title)}</span>
            </div>
        `).join('');

        void track.offsetWidth;
        const vpWidth = viewport.clientWidth || 560;
        const jitter = Math.round((Math.random() - 0.5) * 34);
        const targetX = -(WIN_IDX * TILE_STEP + 56 - vpWidth / 2 + jitter);
        const durMs = fast ? 360 : 2650;

        track.style.transition = `transform ${durMs}ms cubic-bezier(0.08, 0.85, 0.14, 1)`;
        track.style.transform = `translateX(${targetX}px)`;

        let tickHandle = 0;
        if (!fast) {
            let ticks = 0;
            tickHandle = window.setInterval(() => {
                ticks++;
                playTickBeep(620 + (ticks % 4) * 55);
            }, 135);
        }

        const skipped = await this.waitOrSkip(durMs + 80);
        clearInterval(tickHandle);
        if (skipped) {
            track.style.transition = 'transform 120ms ease-out';
            track.style.transform = `translateX(${-(WIN_IDX * TILE_STEP + 56 - vpWidth / 2)}px)`;
            await new Promise(r => setTimeout(r, 130));
        }

        track.querySelector(`[data-tile-idx="${WIN_IDX}"]`)?.classList.add('win');
    }

    private async animateFiveCrates(rewards: GachaReward[], fast: boolean) {
        $('gacha-roulette-viewport').hidden = true;
        const grid = $('gacha-crates-grid');
        grid.hidden = false;

        grid.innerHTML = rewards.map((_, i) => `
            <div class="crate-slot spinning" data-crate-idx="${i}">
                <img src="/rez-ui/UI_GachaShop/GachaMachineCash.PNG" alt="">
                <div class="crate-slot-name">Quả cầu #${i + 1}</div>
            </div>
        `).join('');

        let skipped = await this.waitOrSkip(fast ? 140 : 420);
        for (let i = 0; i < rewards.length; i++) {
            const r = rewards[i];
            const el = grid.querySelector<HTMLElement>(`[data-crate-idx="${i}"]`);
            if (el) {
                const vis = this.rewardVisual(r);
                el.classList.remove('spinning');
                el.classList.add('revealed');
                if (r.rare) el.classList.add('rare');
                el.innerHTML = `
                    <img src="${esc(vis.img)}" alt="">
                    <div class="crate-slot-name">${esc(r.label)}</div>
                `;
            }
            if (!fast && !skipped) {
                playTickBeep(r.rare ? 1040 : 660);
                if (r.rare) playUiSound('CORE/UI_Ace_Inform.wav', 0.65);
                skipped = await this.waitOrSkip(220);
            }
        }
    }

    private async runSpin(cap: GachaCapsule, capId: string, count: number, entries: PoolEntry[]) {
        if (this.spinning) return;
        const fast = Boolean((document.getElementById('gacha-fast-toggle') as HTMLInputElement | null)?.checked);
        this.spinning = true;
        this.render();

        const box = $('gacha-roulette-box');
        const stage = $('gacha-stage');
        const skipBtn = $('btn-gacha-skip');
        const banner = $('roulette-banner-txt');
        box.hidden = false;
        stage.hidden = true;
        stage.classList.remove('jackpot');
        skipBtn.hidden = fast;
        banner.textContent = count === 5 ? `ĐANG MỞ 5 ${cap.name.toUpperCase()}…` : `ĐANG QUAY ${cap.name.toUpperCase()}…`;
        playUiSound('CORE/UI_NOTIFY.wav', 0.6);

        try {
            const res = await this.deps.spinApi(capId, count);
            if (count === 1 && res.rewards.length === 1) {
                await this.animateSingleRoulette(res.rewards[0], entries, fast);
            } else {
                await this.animateFiveCrates(res.rewards, fast);
            }
            skipBtn.hidden = true;

            const wonRare = res.rewards.some(r => r.rare);
            const hitPity = res.rewards.some(r => r.pityHit);
            box.classList.toggle('jackpot', wonRare);
            if (wonRare) {
                playUiSound('CORE/UI_Ace_Inform.wav', 0.85);
            }
            const winMsg = hitPity
                ? 'ĐIỂM MAY MẮN ĐẠT 10/10 — CHẮC CHẮN TRÚNG BÁU VẬT!'
                : (wonRare ? 'CHÚC MỪNG! BẠN ĐÃ TRÚNG BÁU VẬT VIP!' : 'HOÀN TẤT MỞ QUẢ CẦU MAY MẮN');
            banner.textContent = winMsg;

            if (count === 1 && res.rewards.length === 1) {
                stage.classList.toggle('jackpot', wonRare);
                stage.hidden = false;
                $('gacha-status').textContent = winMsg;
                const r = res.rewards[0];
                const vis = this.rewardVisual(r);
                $('gacha-results').innerHTML = `
                    <div class="reward-pill ${r.rare ? 'rare' : ''}">
                        ${vis.img ? `<img src="${esc(vis.img)}" alt="">` : ''}
                        <div style="font-weight:800;font-size:12.5px">${esc(r.label)}</div>
                    </div>
                `;
            } else {
                stage.hidden = true;
            }

            for (const r of res.rewards) {
                const vis = this.rewardVisual(r);
                this.history.unshift({ label: r.label, img: vis.img, rare: r.rare });
            }
            this.history = this.history.slice(0, 10);
            this.spinning = false;
            this.deps.onAfterSpin(res.user);
            this.render();
        } catch (err) {
            this.spinning = false;
            box.hidden = true;
            stage.hidden = true;
            skipBtn.hidden = true;
            this.render();
            showToast((err as Error).message);
        }
    }
}
