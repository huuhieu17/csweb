import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RUNTIME = path.join(ROOT, 'runtime');
export const SERVER_DIR = path.join(RUNTIME, 'server');
export const WEB_DIR = path.join(RUNTIME, 'web');
export const UI_CACHE_DIR = path.join(RUNTIME, 'suic-ui');
export const VENDOR = path.join(ROOT, 'vendor');
export const CONFIG_PATH = path.join(ROOT, 'config.json');

const DEFAULTS = {
    gamePath: '..',
    hostname: 'CF Steve Web',
    map: '#cf_blacktown',
    mode: 'td',
    maxPlayers: 16,
    httpPort: 27016,
    webrtcPort: 27018,
    gamePort: 27015,
    exposeGamePort: false,
    bots: 6,
    botDifficulty: 2,
    password: '',
    rconPassword: '',
    mongodbUri: 'mongodb://127.0.0.1:27017',
    mongodbDb: 'cf_steve',
};

export function loadConfig() {
    let user = {};
    if (fs.existsSync(CONFIG_PATH)) {
        user = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
    const cfg = { ...DEFAULTS, ...user };
    if (!cfg.rconPassword) {
        cfg.rconPassword = crypto.randomBytes(9).toString('base64url');
    }
    if (!fs.existsSync(CONFIG_PATH) || Object.keys(cfg).some(k => !(k in user))) {
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 4) + '\n');
    }
    if (process.env.HTTP_PORT) cfg.httpPort = Number(process.env.HTTP_PORT) || cfg.httpPort;
    if (process.env.WEBRTC_PORT) cfg.webrtcPort = Number(process.env.WEBRTC_PORT) || cfg.webrtcPort;
    if (process.env.GAME_PORT) cfg.gamePort = Number(process.env.GAME_PORT) || cfg.gamePort;
    if (process.env.MONGODB_URI) cfg.mongodbUri = process.env.MONGODB_URI;
    if (process.env.MONGODB_DB) cfg.mongodbDb = process.env.MONGODB_DB;
    if (process.env.GAME_PATH) cfg.gamePath = process.env.GAME_PATH;
    const p = path.resolve(ROOT, cfg.gamePath || '..');
    const isValid = fs.existsSync(path.join(p, 'valve')) && fs.existsSync(path.join(p, 'cstrike'));
    cfg.gamePathAbs = isValid ? p : null;
    return cfg;
}
