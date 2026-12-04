import { Unzip, UnzipInflate } from 'fflate';

const DB_NAME = 'ckoggy-web';
const STORE = 'assets';
const CHUNK_SIZE = 16 * 1024 * 1024;

export type Progress = (phase: 'cache' | 'download', done: number, total: number) => void;
export type FileSink = (name: string, data: Uint8Array) => void;

function req<T>(r: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}

async function openDb(): Promise<IDBDatabase | null> {
    if (!('indexedDB' in window)) return null;
    try {
        navigator.storage?.persist?.().catch(() => undefined);
        const open = indexedDB.open(DB_NAME, 1);
        open.onupgradeneeded = () => open.result.createObjectStore(STORE);
        return await req(open);
    } catch {
        return null;
    }
}

function tx(db: IDBDatabase, mode: IDBTransactionMode) {
    return db.transaction(STORE, mode).objectStore(STORE);
}

async function dropOtherVersions(db: IDBDatabase, version: string) {
    const keys = await req(tx(db, 'readonly').getAllKeys());
    const stale = keys.filter((k) => {
        const s = String(k);
        return !s.startsWith(`${version}:`) && !s.startsWith('map:');
    });
    if (!stale.length) return;
    const store = tx(db, 'readwrite');
    await Promise.all(stale.map(k => req(store.delete(k))));
}

function createUnzip(sink: FileSink) {
    const unzip = new Unzip((file) => {
        const chunks: Uint8Array[] = [];
        file.ondata = (err, chunk, final) => {
            if (err) throw err;
            if (chunk.length) chunks.push(chunk);
            if (!final) return;
            let data: Uint8Array;
            if (chunks.length === 1) {
                const c = chunks[0];
                data = c.byteLength === c.buffer.byteLength ? c : c.slice();
            } else {
                data = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
                let off = 0;
                for (const c of chunks) {
                    data.set(c, off);
                    off += c.length;
                }
            }
            if (!file.name.endsWith('/')) sink(file.name, data);
        };
        file.start();
    });
    unzip.register(UnzipInflate);
    return unzip;
}

const tick = () => new Promise(r => setTimeout(r, 0));

export async function loadAssets(url: string, version: string, size: number, sink: FileSink, progress: Progress) {
    const db = await openDb();
    const unzip = createUnzip(sink);

    if (db) {
        try {
            const meta = await req(tx(db, 'readonly').get(`${version}:meta`)) as { parts: number; size: number } | undefined;
            if (meta && meta.parts > 0) {
                let done = 0;
                const BATCH = 4;
                for (let i = 0; i < meta.parts; i += BATCH) {
                    const count = Math.min(BATCH, meta.parts - i);
                    const parts = await Promise.all(
                        Array.from({ length: count }, (_, j) => req(tx(db, 'readonly').get(`${version}:${i + j}`)) as Promise<ArrayBuffer | undefined>),
                    );
                    for (let j = 0; j < parts.length; j++) {
                        const part = parts[j];
                        if (!part) throw new Error('incomplete cache');
                        const isLast = i + j === meta.parts - 1;
                        unzip.push(new Uint8Array(part), isLast);
                        done += part.byteLength;
                        progress('cache', done, meta.size);
                    }
                    await tick();
                }
                return;
            }
        } catch (e) {
            console.warn('[assets] Cache read failed, downloading:', e);
            return loadAssetsFromNetwork(url, version, size, createUnzip(sink), progress, db);
        }
    }
    return loadAssetsFromNetwork(url, version, size, unzip, progress, db);
}

async function fetchRangeChunk(url: string, start: number, end: number, retries = 3, signal?: AbortSignal): Promise<Uint8Array> {
    let lastErr: unknown;
    for (let attempt = 0; attempt < retries; attempt++) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        try {
            const res = await fetch(url, {
                cache: 'no-store',
                headers: { Range: `bytes=${start}-${end}` },
                signal,
            });
            if (res.status !== 206 && res.status !== 200) {
                throw new Error(`HTTP ${res.status}`);
            }
            return new Uint8Array(await res.arrayBuffer());
        } catch (err) {
            if (signal?.aborted || (err as { name?: string })?.name === 'AbortError') throw err;
            lastErr = err;
            await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error(`Failed to download ${url}`);
}

async function loadAssetsFromNetwork(url: string, version: string, size: number, unzip: Unzip, progress: Progress, db: IDBDatabase | null) {
    if (db) await dropOtherVersions(db, version).catch(() => undefined);

    let cacheOk = Boolean(db);
    let parts = 0;
    let done = 0;

    if (size > 0) {
        const totalParts = Math.ceil(size / CHUNK_SIZE);
        for (let idx = 0; idx < totalParts; idx++) {
            const offset = idx * CHUNK_SIZE;
            const end = Math.min(size - 1, offset + CHUNK_SIZE - 1);
            let buf: Uint8Array | null = null;
            // Resume from already-saved chunk if a previous download was interrupted
            if (cacheOk && db) {
                try {
                    const cached = await req(tx(db, 'readonly').get(`${version}:${idx}`)) as ArrayBuffer | undefined;
                    if (cached && cached.byteLength === end - offset + 1) {
                        buf = new Uint8Array(cached);
                    }
                } catch { /* ignore */ }
            }
            if (!buf) {
                buf = await fetchRangeChunk(url, offset, end);
                if (cacheOk && db) {
                    try {
                        const copy = buf.byteLength === buf.buffer.byteLength ? buf.buffer : buf.slice().buffer;
                        await req(tx(db, 'readwrite').put(copy, `${version}:${idx}`));
                    } catch (e) {
                        console.warn('[assets] IndexedDB chunk save failed:', e);
                        cacheOk = false;
                    }
                }
            }
            unzip.push(buf, idx === totalParts - 1);
            done += buf.byteLength;
            parts = idx + 1;
            progress('download', done, size);
            await tick();
        }
    } else {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok || !res.body) throw new Error(`Failed to download ${url} (${res.status})`);
        const total = Number(res.headers.get('Content-Length')) || size;
        const reader = res.body.getReader();
        while (true) {
            const { value, done: eof } = await reader.read();
            if (eof) break;
            unzip.push(value, false);
            done += value.byteLength;
            progress('download', done, total);
        }
        unzip.push(new Uint8Array(0), true);
    }

    if (cacheOk && db && parts > 0) {
        await req(tx(db, 'readwrite').put({ parts, size: done }, `${version}:meta`)).catch((e) => {
            console.warn('[assets] IndexedDB meta save failed:', e);
        });
    }
}

export async function loadMapBsp(mapName: string): Promise<Uint8Array> {
    const db = await openDb();
    const key = `map:${mapName}`;
    if (db) {
        try {
            const cached = await req(tx(db, 'readonly').get(key)) as ArrayBuffer | undefined;
            if (cached) return new Uint8Array(cached);
        } catch { /* ignore */ }
    }
    const res = await fetch(`/api/map/${encodeURIComponent(mapName)}.bsp`);
    if (!res.ok) throw new Error(`Map ${mapName}.bsp not found (${res.status})`);
    const buf = await res.arrayBuffer();
    if (db) {
        await req(tx(db, 'readwrite').put(buf, key)).catch(() => undefined);
    }
    return new Uint8Array(buf);
}

export type AssetsCacheStatus = {
    complete: boolean;
    cachedParts: number;
    totalParts: number;
    cachedBytes: number;
    totalBytes: number;
    cachedMaps: string[];
};

export async function getAssetsCacheStatus(version: string, size: number): Promise<AssetsCacheStatus> {
    const totalParts = size > 0 ? Math.ceil(size / CHUNK_SIZE) : 0;
    const db = await openDb();
    if (!db) {
        return { complete: false, cachedParts: 0, totalParts, cachedBytes: 0, totalBytes: size, cachedMaps: [] };
    }
    try {
        const keys = (await req(tx(db, 'readonly').getAllKeys())).map(String);
        const cachedMaps = keys.filter(k => k.startsWith('map:')).map(k => k.slice(4));
        const meta = await req(tx(db, 'readonly').get(`${version}:meta`)) as { parts: number; size: number } | undefined;
        let cachedParts = 0;
        let cachedBytes = 0;
        for (let i = 0; i < totalParts; i++) {
            if (keys.includes(`${version}:${i}`)) {
                cachedParts++;
                const end = Math.min(size - 1, (i + 1) * CHUNK_SIZE - 1);
                cachedBytes += end - i * CHUNK_SIZE + 1;
            }
        }
        const complete = Boolean(meta && meta.parts >= totalParts && cachedParts >= totalParts && totalParts > 0);
        return { complete, cachedParts, totalParts, cachedBytes, totalBytes: size, cachedMaps };
    } catch {
        return { complete: false, cachedParts: 0, totalParts, cachedBytes: 0, totalBytes: size, cachedMaps: [] };
    }
}

export async function prefetchAssets(
    url: string,
    version: string,
    size: number,
    onProgress: (done: number, total: number, cachedParts: number, totalParts: number) => void,
    signal?: AbortSignal,
): Promise<boolean> {
    const db = await openDb();
    if (!db || size <= 0) return false;

    await dropOtherVersions(db, version).catch(() => undefined);
    const totalParts = Math.ceil(size / CHUNK_SIZE);
    let done = 0;
    let cachedParts = 0;

    for (let idx = 0; idx < totalParts; idx++) {
        if (signal?.aborted) return false;
        const offset = idx * CHUNK_SIZE;
        const end = Math.min(size - 1, offset + CHUNK_SIZE - 1);
        const expectedLen = end - offset + 1;

        let already = false;
        try {
            const existing = await req(tx(db, 'readonly').get(`${version}:${idx}`)) as ArrayBuffer | undefined;
            if (existing && existing.byteLength === expectedLen) {
                already = true;
            }
        } catch { /* ignore */ }

        if (!already) {
            const buf = await fetchRangeChunk(url, offset, end, 3, signal);
            const copy = buf.byteLength === buf.buffer.byteLength ? buf.buffer : buf.slice().buffer;
            await req(tx(db, 'readwrite').put(copy, `${version}:${idx}`));
            // Yield gently so background download never starves lobby UI or user interactions
            await new Promise(r => setTimeout(r, 60));
        }

        cachedParts++;
        done += expectedLen;
        onProgress(done, size, cachedParts, totalParts);
    }

    await req(tx(db, 'readwrite').put({ parts: totalParts, size: done }, `${version}:meta`));
    return true;
}

export async function prefetchMaps(
    mapIds: string[],
    onProgress: (done: number, total: number, currentMap: string) => void,
    signal?: AbortSignal,
): Promise<number> {
    const db = await openDb();
    if (!db || !mapIds.length) return 0;

    const existingKeys = new Set((await req(tx(db, 'readonly').getAllKeys())).map(String));
    let done = 0;
    const total = mapIds.length;

    for (const id of mapIds) {
        if (signal?.aborted) break;
        const key = `map:${id}`;
        if (!existingKeys.has(key)) {
            try {
                const res = await fetch(`/api/map/${encodeURIComponent(id)}.bsp`, { signal });
                if (res.ok) {
                    const buf = await res.arrayBuffer();
                    await req(tx(db, 'readwrite').put(buf, key));
                }
            } catch (err) {
                if (signal?.aborted || (err as { name?: string })?.name === 'AbortError') break;
            }
            await new Promise(r => setTimeout(r, 40));
        }
        done++;
        onProgress(done, total, id);
    }
    return done;
}

export async function clearAssetsCache() {
    const db = await openDb();
    if (!db) return;
    await req(tx(db, 'readwrite').clear()).catch(() => undefined);
}
