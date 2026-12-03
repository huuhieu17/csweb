import dgram from 'node:dgram';
import { EventEmitter } from 'node:events';
import nodeDataChannel from 'node-datachannel';

const MAX_BUFFERED = 1 << 20;

export class RtcBridge extends EventEmitter {
    constructor(cfg) {
        super();
        this.cfg = cfg;
        this.peers = new Set();
        this.slots = new Set();
        this.nextId = 1;
    }

    get count() {
        return [...this.peers].filter(p => p.open).length;
    }

    countForRoom(roomId) {
        return [...this.peers].filter(p => p.open && p.roomId === roomId).length;
    }

    disconnectRoom(roomId) {
        for (const p of [...this.peers]) {
            if (p.roomId === roomId && p.cleanup) {
                p.cleanup('room stopped');
            }
        }
    }

    allocSlot() {
        for (let i = 0; i < 254 * 200; i++) {
            if (!this.slots.has(i)) {
                this.slots.add(i);
                return i;
            }
        }
        throw new Error('No free player loopback slots');
    }

    handle(ws, remote, targetGamePort = this.cfg.gamePort, roomId = '') {
        const cfg = this.cfg;
        const id = this.nextId++;
        const slot = this.allocSlot();
        const loopback = `127.0.${1 + Math.floor(slot / 254)}.${1 + (slot % 254)}`;
        const peer = { id, open: false, remote, roomId, gamePort: targetGamePort, cleanup: null };
        this.peers.add(peer);

        const send = (obj) => {
            if (ws.readyState === 1) ws.send(JSON.stringify(obj));
        };

        const pc = new nodeDataChannel.PeerConnection(`player-${id}`, {
            iceServers: [],
            enableIceUdpMux: true,
            portRangeBegin: cfg.webrtcPort,
            portRangeEnd: cfg.webrtcPort,
            maxMessageSize: 65536,
        });

        let udp = null;
        let dc = null;
        let heartbeat = null;
        let closed = false;
        const cleanup = (why) => {
            if (closed) return;
            closed = true;
            clearInterval(heartbeat);
            const wasOpen = peer.open;
            peer.open = false;
            if (wasOpen) this.emit('leave', peer, why);
            this.peers.delete(peer);
            this.slots.delete(slot);
            try { udp?.close(); } catch { /* */ }
            try { dc?.close(); } catch { /* */ }
            try { pc.close(); } catch { /* */ }
            try { ws.close(); } catch { /* */ }
        };
        peer.cleanup = cleanup;

        pc.onLocalDescription((sdp, type) => send({ type, sdp }));
        pc.onLocalCandidate((candidate, mid) => send({ type: 'candidate', candidate, mid }));
        pc.onStateChange((state) => {
            if (state === 'failed' || state === 'closed') cleanup(`webrtc ${state}`);
        });

        dc = pc.createDataChannel('game', { unordered: true, maxRetransmits: 0 });
        dc.onOpen(() => {
            udp = dgram.createSocket('udp4');
            udp.on('error', (err) => cleanup(`udp: ${err.message}`));
            udp.on('message', (msg, rinfo) => {
                if (rinfo.port !== targetGamePort) return;
                if (!dc.isOpen() || dc.bufferedAmount() > MAX_BUFFERED) return;
                dc.sendMessageBinary(msg);
            });
            udp.bind(0, loopback, () => {
                peer.open = true;
                peer.loopback = `${loopback}:${udp.address().port}`;
                this.emit('join', peer);
                send({ type: 'ready' });
            });
        });
        dc.onMessage((msg) => {
            if (!peer.open || typeof msg === 'string') return;
            udp.send(Buffer.isBuffer(msg) ? msg : Buffer.from(msg), targetGamePort, '127.0.0.1');
        });
        dc.onClosed(() => cleanup('channel closed'));

        ws.on('message', (data) => {
            let msg;
            try { msg = JSON.parse(data.toString()); } catch { return; }
            try {
                if (msg.type === 'answer' && typeof msg.sdp === 'string') {
                    pc.setRemoteDescription(msg.sdp, 'answer');
                } else if (msg.type === 'candidate' && typeof msg.candidate === 'string' && msg.candidate) {
                    pc.addRemoteCandidate(msg.candidate, msg.mid ?? '0');
                }
            } catch (e) {
                this.emit('debug', `peer ${id}: ${e.message}`);
            }
        });

        let alive = true;
        ws.on('pong', () => { alive = true; });
        heartbeat = setInterval(() => {
            if (!alive) { cleanup('timeout'); return; }
            alive = false;
            try { ws.ping(); } catch { /* */ }
        }, 15000);

        ws.on('close', () => cleanup('ws closed'));
        ws.on('error', () => cleanup('ws error'));
    }

    handleWsNet(ws, remote, targetGamePort = this.cfg.gamePort, roomId = '') {
        const slot = this.allocSlot();
        const loopback = `127.0.${1 + Math.floor(slot / 254)}.${1 + (slot % 254)}`;
        const peer = { id: this.nextId++, open: false, remote, roomId, gamePort: targetGamePort, cleanup: null };
        this.peers.add(peer);

        const udp = dgram.createSocket('udp4');
        let heartbeat = null;
        let closed = false;
        const cleanup = (why) => {
            if (closed) return;
            closed = true;
            clearInterval(heartbeat);
            const wasOpen = peer.open;
            peer.open = false;
            if (wasOpen) this.emit('leave', peer, why);
            this.peers.delete(peer);
            this.slots.delete(slot);
            try { udp.close(); } catch { /* */ }
            try { ws.close(); } catch { /* */ }
        };
        peer.cleanup = cleanup;

        udp.on('error', (err) => cleanup(`wsnet udp: ${err.message}`));
        udp.on('message', (msg, rinfo) => {
            if (rinfo.port !== targetGamePort || ws.readyState !== 1) return;
            ws.send(msg, { binary: true });
        });
        udp.bind(0, loopback, () => {
            peer.open = true;
            peer.loopback = `${loopback}:${udp.address().port}`;
            this.emit('join', peer);
        });

        ws.on('message', (data, isBinary) => {
            if (!peer.open || !isBinary) return;
            udp.send(Buffer.isBuffer(data) ? data : Buffer.from(data), targetGamePort, '127.0.0.1');
        });
        let alive = true;
        ws.on('pong', () => { alive = true; });
        heartbeat = setInterval(() => {
            if (!alive) { cleanup('wsnet timeout'); return; }
            alive = false;
            try { ws.ping(); } catch { /* */ }
        }, 15000);
        ws.on('close', () => cleanup('wsnet closed'));
        ws.on('error', () => cleanup('wsnet error'));
    }

    closeAll() {
        for (const p of [...this.peers]) p.open = false;
        nodeDataChannel.cleanup();
    }
}
