import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { SERVER_DIR } from '../scripts/lib/config.mjs';

const OOB = Buffer.from([0xff, 0xff, 0xff, 0xff]);

const MODE_PLUGINS = {
    td: 'ck_cf_modes.amxx',
    bp: 'ck_cf_modes.amxx',
    ghost: 'ck_cf_modes.amxx',
    TERMINATOR: 'ck_cf_modes.amxx',
    nano_d: 'ck_cf_modes.amxx',
};

function cfgString(v) {
    return `"${String(v).replace(/["\r\n;]/g, '')}"`;
}

function parseTdRule(rule) {
    switch (rule) {
        case 'kill_80': return { rule: 'kill_80', goal: 80, timeSec: 0, roundMinutes: 0 };
        case 'kill_120': return { rule: 'kill_120', goal: 120, timeSec: 0, roundMinutes: 0 };
        case 'time_5': return { rule: 'time_5', goal: 0, timeSec: 300, roundMinutes: 5 };
        case 'time_10': return { rule: 'time_10', goal: 0, timeSec: 600, roundMinutes: 10 };
        default: return { rule: 'kill_40', goal: 40, timeSec: 0, roundMinutes: 0 };
    }
}

export class GameServer extends EventEmitter {
    constructor(cfg, { serverDir = SERVER_DIR } = {}) {
        super();
        this.cfg = cfg;
        this.serverDir = serverDir;
        this.proc = null;
        this.map = cfg.map;
        this.mode = cfg.mode || 'td';
        this.tdRule = cfg.tdRule || 'kill_40';
        this.stopping = false;
        this.logPath = path.join(this.serverDir, 'engine.log');
        this.logOffset = 0;
        this.logRest = '';
        this.rcon = null;
        this.rconBuffer = [];
        this.restarts = 0;
    }

    writeConfigs() {
        const c = this.cfg;
        const srvCs = path.join(this.serverDir, 'cstrike');

        const isTd = this.mode === 'td';
        const tdCfg = parseTdRule(this.tdRule);
        const isZombie = this.mode === 'TERMINATOR' || this.mode === 'nano_d';
        const hasC4 = this.mode === 'bp' || this.mode === 'ghost';

        // Configure server.cfg cleanly while preserving CF Steve gameplay cvars
        const serverCfg = [
            `hostname ${cfgString(c.hostname)}`,
            `rcon_password ${cfgString(c.rconPassword)}`,
            `sv_password ${cfgString(c.password)}`,
            'sv_aim 0',
            'pausable 0',
            'sv_cheats 0',
            'sv_maxspeed 320',
            `ck_mode ${cfgString(this.mode)}`,
            `ck_td_goal ${tdCfg.goal}`,
            `ck_td_time ${tdCfg.timeSec}`,
            `ck_zombie_countdown ${this.mode === 'nano_d' ? 15 : 20}`,
            'ck_kb_scale 14.0',
            'mp_timelimit 30',
            `mp_roundtime ${isTd ? tdCfg.roundMinutes : 2.5}`,
            `mp_freezetime ${isTd ? 0 : 2}`,
            'mp_c4timer 40',
            'mp_round_restart_delay 3',
            `mp_round_infinite ${isTd || isZombie ? 1 : 0}`,
            `mp_give_player_c4 ${hasC4 ? 1 : 0}`,
            `mp_respawn_immunitytime ${isTd ? 2.5 : 0}`,
            'mp_respawn_immunity_effects 1',
            'mp_respawn_immunity_force_unset 1',
            'mp_forcerespawn 0',
            'mp_item_staytime 20',
            `ckoggy_tdm ${isTd ? 1 : 0}`,
            'ckoggy_respawn_delay 3.5',
            'mp_friendlyfire 0',
            'mp_autoteambalance 0',
            'mp_limitteams 0',
            'allow_spectators 0',
            'humans_join_team "any"',
            'mp_consistency 0',
            'mp_flashlight 1',
            'mp_footsteps 1',
            'sv_allowdownload 0',
            'sv_allowupload 0',
            'sys_ticrate 200',
            'sv_maxrate 100000',
            'sv_minrate 2500',
            'sv_maxupdaterate 100',
            'sv_minupdaterate 20',
            'sv_maxcmdrate 100',
            'sv_timeout 120',
            'sv_unlag 1',
            'mapcyclefile mapcycle.txt',
            '',
        ].join('\n');
        fs.writeFileSync(path.join(srvCs, 'server.cfg'), serverCfg);

        // Configure YaPB bots for smart full-map roaming & mode-accurate behavior
        const baseYapb = path.join(this.serverDir, 'yapb.default.cfg');
        if (fs.existsSync(baseYapb)) {
            let text = fs.readFileSync(baseYapb, 'utf8');
            const botList = Array.isArray(c.botList) ? c.botList : [];
            const blBots = botList.filter(b => Number(b.team) === 1).length;
            const grBots = botList.filter(b => Number(b.team) === 2).length;
            const joinTeam = blBots > 0 && grBots === 0 ? 't' : (grBots > 0 && blBots === 0 ? 'ct' : 'any');
            const set = {
                yb_quota: Math.max(0, Math.floor(c.bots)),
                yb_difficulty: Math.min(4, Math.max(1, Math.floor(c.botDifficulty ?? 2))),
                yb_join_team: joinTeam,
                yb_join_delay: '1.5',
                yb_camping_allowed: hasC4 ? '1' : '0',
                yb_camping_time_min: '5.0',
                yb_camping_time_max: '15.0',
                yb_csdm_mode: isTd ? '1' : '3',
                yb_ignore_objectives: hasC4 ? '0' : '1',
                yb_walking_allowed: hasC4 ? '1' : '0',
                yb_preferred_personality: hasC4 ? 'none' : 'rusher',
                yb_user_follow_percent: hasC4 ? '15' : '0',
                yb_path_astar_post_smooth: '1',
                yb_max_nodes_for_predict: '64',
                yb_autovacate: '0',
                yb_kick_after_player_connect: '0',
            };
            for (const [k, v] of Object.entries(set)) {
                text = text.replace(new RegExp(`^${k} ".*"`, 'm'), `${k} "${v}"`);
            }
            const ydir = path.join(srvCs, 'addons', 'yapb', 'conf');
            fs.mkdirSync(ydir, { recursive: true });
            fs.writeFileSync(path.join(ydir, 'yapb.cfg'), text);
        }

        const amxxCfg = path.join(srvCs, 'addons', 'amxmodx', 'configs');
        const sysPath = path.join(this.cfg.gamePathAbs, 'cstrike', 'addons', 'amxmodx', 'configs', 'plugins-system.ini');
        const sysPlugins = fs.existsSync(sysPath) ? fs.readFileSync(sysPath, 'utf8').trim() : '';

        // Prevent AMX Mod X from auto-loading plugins-system.ini from -rodir without our explicit order
        fs.writeFileSync(path.join(amxxCfg, 'plugins-system.ini'), '; managed by plugins.ini\n');
        fs.writeFileSync(path.join(amxxCfg, 'web_mode.ini'), `${this.mode}|${tdCfg.goal}|${tdCfg.timeSec}\n`);

        // Safe CF Steve AMXX plugins compatible with ReGameDLL_CS + Xash3D-FWGS WASM clients
        const corePlugins = [
            'web_hud_bridge.amxx',
            'ck_cf_modes.amxx debug',
            'ckoggy_weapons.amxx',
            'multijump.amxx',
            'fixFOV.amxx',
        ];
        const pluginsContent = process.env.WEB_MINIMAL_PLUGINS
            ? 'web_hud_bridge.amxx\nckoggy_weapons.amxx\n'
            : `${corePlugins.join('\n')}\n`;
        fs.writeFileSync(path.join(amxxCfg, 'plugins.ini'), pluginsContent);

        // Ensure cstrike & fun modules are enabled for ckoggy_weapons.amxx
        fs.writeFileSync(
            path.join(amxxCfg, 'modules.ini'),
            'fun\ncstrike\nengine\nfakemeta\ncsx\nhamsandwich\norpheu\n',
        );

        // Clean plain-text MOTD so Xash3D doesn't render raw HTML tags on join
        fs.writeFileSync(path.join(srvCs, 'motd.txt'),
            'CF STEVE WEB EDITION\n\nChon phe de vao tran (1: Black List | 2: Global Risk | 5: Auto)\nNhan TAB de xem bang diem, B / F2 de mo Menu Balo.\n');
    }

    start() {
        const c = this.cfg;
        const exe = path.join(this.serverDir, 'xash3d.exe');
        if (!fs.existsSync(exe)) {
            throw new Error('Missing runtime/server/xash3d.exe. Run: npm run setup');
        }
        try {
            const suicSoundsAbs = path.join(c.gamePathAbs, 'cstrike', 'SUIC_SOUNDS');
            const soundLink = path.join(c.gamePathAbs, 'cstrike', 'sound', 'suic_sounds');
            if (fs.existsSync(suicSoundsAbs) && !fs.existsSync(soundLink)) {
                fs.mkdirSync(path.dirname(soundLink), { recursive: true });
                fs.symlinkSync(suicSoundsAbs, soundLink, process.platform === 'win32' ? 'junction' : 'dir');
            }
        } catch { /* ignore */ }
        this.writeConfigs();
        try { fs.rmSync(this.logPath); } catch { /* ignore */ }
        this.logOffset = 0;
        this.logRest = '';

        const isWin = process.platform === 'win32';
        const rodirArg = isWin ? c.gamePathAbs : `Z:${c.gamePathAbs.replace(/\//g, '\\')}`;
        const argv = [
            '-dedicated',
            '-game', 'cstrike',
            '-dll', 'addons/metamod/dlls/metamod.dll',
            '-rodir', rodirArg,
            '-port', String(c.gamePort),
            '-log',
            '-dev', '1',
            ...(c.exposeGamePort ? [] : ['-noip6']),
            '+ip', c.exposeGamePort ? '0.0.0.0' : '127.0.0.1',
            '+sv_lan', '1',
            '+maxplayers', String(c.maxPlayers),
            '+yb_quota', String(Math.max(0, Math.floor(c.bots))),
            '+ck_mode', this.mode,
            '+map', this.map,
        ];
        this.stopping = false;
        const bin = isWin ? exe : (process.env.WINE_BIN || 'wine');
        const spawnArgs = isWin ? argv : [exe, ...argv];
        this.proc = spawn(bin, spawnArgs, {
            cwd: this.serverDir,
            stdio: 'ignore',
            windowsHide: true,
            ...(isWin ? {} : { env: { ...process.env, WINEDEBUG: '-all', DISPLAY: process.env.DISPLAY || ':99' } }),
        });
        this.emit('status', `dedicated server started (pid ${this.proc.pid}, mode=${this.mode}, map=${this.map})`);
        this.proc.on('exit', (code) => {
            this.proc = null;
            this.flushLog();
            if (this.stopping) return;
            this.restarts += 1;
            this.emit('status', `dedicated server exited (code ${code}); restarting...`);
            if (this.restarts > 5) {
                this.emit('status', 'too many restarts; check web/runtime/server/engine.log');
                return;
            }
            setTimeout(() => this.start(), 2000);
        });
        clearInterval(this.logTimer);
        this.logTimer = setInterval(() => this.flushLog(), 60);
        clearTimeout(this.restartsTimer);
        this.restartsTimer = setTimeout(() => { this.restarts = 0; }, 60000);
    }

    flushLog() {
        let fd;
        try { fd = fs.openSync(this.logPath, 'r'); } catch { return; }
        try {
            const size = fs.fstatSync(fd).size;
            if (size < this.logOffset) this.logOffset = 0;
            if (size === this.logOffset) return;
            const buf = Buffer.alloc(size - this.logOffset);
            fs.readSync(fd, buf, 0, buf.length, this.logOffset);
            this.logOffset = size;
            const text = this.logRest + buf.toString('utf8');
            const lines = text.split(/\r?\n/);
            this.logRest = lines.pop();
            for (const line of lines) this.onLogLine(line);
        } finally {
            fs.closeSync(fd);
        }
    }

    onLogLine(line) {
        if (line.startsWith('[WEBHUD] ')) {
            this.emit('webhud', line.slice(9));
            return;
        }
        const spawn = line.match(/^Spawn Server: (\S+)/);
        if (spawn) {
            this.map = spawn[1];
            this.emit('map', this.map);
        }
        this.emit('log', line);
    }

    async switchMatch({ map, mode, tdRule, bots, botList, forceReload = false }) {
        const nextMap = map || this.map;
        const prevMap = this.map;
        const nextMode = mode && MODE_PLUGINS[mode] ? mode : this.mode;
        const modeChanged = nextMode !== this.mode;
        const tdCfg = parseTdRule(tdRule || this.tdRule);
        const tdRuleChanged = tdCfg.rule !== this.tdRule;
        this.map = nextMap;
        this.cfg.map = nextMap;
        this.mode = nextMode;
        this.cfg.mode = nextMode;
        this.tdRule = tdCfg.rule;
        this.cfg.tdRule = tdCfg.rule;
        if (Array.isArray(botList)) {
            this.cfg.botList = botList;
        }
        if (typeof bots === 'number' && !Number.isNaN(bots)) {
            this.cfg.bots = Math.max(0, Math.min(30, Math.floor(bots)));
        }
        if (modeChanged || !this.proc) {
            this.stop();
            await new Promise(r => setTimeout(r, 450));
            await new Promise((resolve) => {
                let settled = false;
                const done = () => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(t);
                    this.off('map', onMap);
                    resolve();
                };
                const onMap = () => done();
                const t = setTimeout(done, 6000);
                this.on('map', onMap);
                this.start();
            });
        } else {
            await this.command(`yb_quota ${this.cfg.bots}`);
            if (nextMode === 'td' && tdRuleChanged) {
                const amxxModeIni = path.join(this.serverDir, 'cstrike', 'addons', 'amxmodx', 'configs', 'web_mode.ini');
                try { fs.writeFileSync(amxxModeIni, `${this.mode}|${tdCfg.goal}|${tdCfg.timeSec}\n`); } catch { /* ignore */ }
                await this.command(`ck_td_goal ${tdCfg.goal}`);
                await this.command(`ck_td_time ${tdCfg.timeSec}`);
                await this.command(`mp_roundtime ${tdCfg.roundMinutes}`);
                if (nextMap === prevMap && !forceReload) {
                    await this.command('sv_restart 1');
                }
            }
            // Avoid reloading the same map while a player is connecting
            // (caused "timed out" on rejoin).
            if (nextMap !== prevMap || forceReload) await this.command(`changelevel ${nextMap}`);
        }
    }

    stop() {
        this.stopping = true;
        clearInterval(this.logTimer);
        clearTimeout(this.restartsTimer);
        if (this.proc) {
            this.proc.kill();
            this.proc = null;
        }
        if (this.rcon) {
            this.rcon.close();
            this.rcon = null;
        }
    }

    command(cmd) {
        return new Promise((resolve) => {
            if (!this.rcon) {
                this.rcon = dgram.createSocket('udp4');
                this.rcon.bind(0, '127.0.0.1');
                this.rcon.on('message', (msg) => {
                    if (msg.length > 4 && msg.readInt32LE(0) === -1) {
                        this.rconBuffer.push(msg.subarray(4).toString('utf8').replace(/^(print|l)\n?/, ''));
                    }
                });
            }
            this.rconBuffer = [];
            const payload = Buffer.concat([OOB, Buffer.from(`rcon ${this.cfg.rconPassword} ${cmd}\n`, 'utf8')]);
            this.rcon.send(payload, this.cfg.gamePort, '127.0.0.1');
            setTimeout(() => resolve(this.rconBuffer.join('')), 350);
        });
    }
}
