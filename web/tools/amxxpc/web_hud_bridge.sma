#include <amxmodx>
#include <fakemeta>
#include <cstrike>
#include <hamsandwich>

new g_msgMetaHook;
new g_msgHideWeapon;

#define HIDEHUD_CF_MASK (1 | 8 | 16 | 32 | 64)

public plugin_init() {
    register_plugin("CF Steve HUD Bridge", "1.5", "CF Steve");
    g_msgMetaHook = get_user_msgid("MetaHook");
    if (g_msgMetaHook <= 0) {
        g_msgMetaHook = engfunc(EngFunc_RegUserMsg, "MetaHook", -1);
    }
    g_msgHideWeapon = get_user_msgid("HideWeapon");
    server_print("[WEBHUD] READY|%d", g_msgMetaHook);
    if (g_msgMetaHook > 0) {
        register_message(g_msgMetaHook, "on_metahook");
    }
    new msgDeath = get_user_msgid("DeathMsg");
    if (msgDeath > 0) {
        register_message(msgDeath, "on_death_msg");
    }
    RegisterHam(Ham_Killed, "player", "on_player_killed_post", 1);
    RegisterHam(Ham_Spawn, "player", "on_player_spawn_post", 1);
    register_event("ResetHUD", "on_resethud", "be");
    register_event("TeamScore", "on_teamscore", "a");
    register_event("RoundTime", "on_roundtime", "bc");
    register_event("Health", "on_health", "be");
    register_event("Battery", "on_battery", "be");
    register_event("CurWeapon", "on_curweapon", "be", "1=1");
    register_event("TeamInfo", "on_teaminfo", "a");
    register_event("ScoreInfo", "on_scoreinfo", "a");
    register_event("HLTV", "on_newround", "a", "1=0", "2=0");
    register_event("BarTime", "on_bartime", "be");
    register_event("AmmoX", "on_ammox", "be");
    register_clcmd("say", "on_say_all");
    register_clcmd("say_team", "on_say_team");
    set_task(0.25, "task_radar_update", 7800, _, _, "b");
}

public client_putinserver(id) {
    emit_hello(id);
    if (!is_user_bot(id)) {
        client_cmd(id, "unbind TAB;-showscores;hud_deathnotice_time 0;hud_saytext_time 0");
        set_task(0.5, "task_hide_hud", id);
    }
}

public on_resethud(id) {
    if (!is_user_bot(id)) {
        client_cmd(id, "unbind TAB;-showscores;hud_draw 1;hud_deathnotice_time 0;hud_saytext_time 0");
        hide_default_hud(id);
        set_task(0.15, "task_hide_hud", id);
    }
}

public on_player_spawn_post(id) {
    if (!is_user_bot(id) && is_user_alive(id)) {
        remove_task(7700 + id);
        client_cmd(id, "-showscores;hud_draw 1;hud_deathnotice_time 0;hud_saytext_time 0");
        hide_default_hud(id);
    }
    return HAM_IGNORED;
}

public on_player_killed_post(victim, attacker, shouldgib) {
    if (victim >= 1 && victim <= 32 && !is_user_bot(victim) && is_user_connected(victim)) {
        client_cmd(victim, "-showscores;hud_draw 0");
        remove_task(7700 + victim);
        set_task(0.25, "task_hide_death_ui", 7700 + victim);
    }
    return HAM_IGNORED;
}

public task_hide_death_ui(taskId) {
    new id = taskId - 7700;
    if (id >= 1 && id <= 32 && is_user_connected(id) && !is_user_bot(id) && !is_user_alive(id)) {
        client_cmd(id, "-showscores;hud_draw 0");
    }
}

public task_hide_hud(id) {
    if (is_user_connected(id) && !is_user_bot(id)) hide_default_hud(id);
}

hide_default_hud(id) {
    if (g_msgHideWeapon <= 0) return;
    message_begin(MSG_ONE, g_msgHideWeapon, _, id);
    write_byte(HIDEHUD_CF_MASK);
    message_end();
}

public client_infochanged(id) {
    if (is_user_connected(id)) emit_hello(id);
}

emit_hello(id) {
    if (is_user_bot(id)) return;
    new webid[48], name[32];
    get_user_info(id, "_webid", webid, charsmax(webid));
    get_user_name(id, name, charsmax(name));
    replace_all(name, charsmax(name), "|", "/");
    replace_all(webid, charsmax(webid), "|", "");
    server_print("[WEBHUD] HELLO|%d|%s|%s", id, webid, name);
}

public on_metahook(msg_id, msg_dest, msg_ent) {
    new n = get_msg_args();
    new buf[512], pos = 0;
    pos += formatex(buf[pos], charsmax(buf) - pos, "[WEBHUD] MH|%d|%d", msg_ent, n);
    new tmp[128];
    for (new i = 1; i <= n && pos < charsmax(buf) - 16; i++) {
        new t = get_msg_argtype(i);
        if (t == ARG_STRING) {
            get_msg_arg_string(i, tmp, charsmax(tmp));
            replace_all(tmp, charsmax(tmp), "|", "/");
            replace_all(tmp, charsmax(tmp), "^n", " ");
            pos += formatex(buf[pos], charsmax(buf) - pos, "|s:%s", tmp);
        } else if (t == ARG_COORD || t == ARG_ANGLE) {
            pos += formatex(buf[pos], charsmax(buf) - pos, "|f:%.2f", get_msg_arg_float(i));
        } else {
            pos += formatex(buf[pos], charsmax(buf) - pos, "|i:%d", get_msg_arg_int(i));
        }
    }
    server_print("%s", buf);
    return PLUGIN_HANDLED;
}

public on_newround() {
    server_print("[WEBHUD] NEWROUND");
}

public on_death_msg(msg_id, msg_dest, msg_ent) {
    new k = get_msg_arg_int(1);
    new v = get_msg_arg_int(2);
    new hs = get_msg_arg_int(3);
    new wpn[32], kn[32], vn[32];
    get_msg_arg_string(4, wpn, charsmax(wpn));
    if (k > 0 && is_user_connected(k)) get_user_name(k, kn, charsmax(kn)); else copy(kn, charsmax(kn), "");
    if (v > 0 && is_user_connected(v)) get_user_name(v, vn, charsmax(vn)); else copy(vn, charsmax(vn), "");
    replace_all(kn, charsmax(kn), "|", "/");
    replace_all(vn, charsmax(vn), "|", "/");
    new kt = (k > 0 && is_user_connected(k)) ? get_user_team(k) : 0;
    new vt = (v > 0 && is_user_connected(v)) ? get_user_team(v) : 0;
    server_print("[WEBHUD] DEATH|%d|%s|%d|%d|%s|%d|%d|%s", k, kn, kt, v, vn, vt, hs, wpn);
    return PLUGIN_HANDLED;
}

public on_teamscore() {
    new mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    if (equali(mode, "td")) return;
    new team[16];
    read_data(1, team, charsmax(team));
    server_print("[WEBHUD] TSCORE|%s|%d", team, read_data(2));
}

public on_roundtime(id) {
    if (id == 0 || !is_user_bot(id)) {
        server_print("[WEBHUD] RTIME|%d|%d", id, read_data(1));
    }
}

public on_health(id) {
    if (!is_user_bot(id)) {
        new hp = get_user_health(id);
        if (hp < 0) hp = 0;
        server_print("[WEBHUD] HP|%d|%d", id, hp);
    }
}

public on_battery(id) {
    if (!is_user_bot(id)) server_print("[WEBHUD] AP|%d|%d", id, read_data(1));
}

public on_curweapon(id) {
    if (!is_user_bot(id)) {
        new wpn = read_data(2);
        server_print("[WEBHUD] WPN|%d|%d|%d", id, wpn, read_data(3));
        new bp = (wpn > 0 && wpn != CSW_KNIFE && wpn != CSW_C4) ? cs_get_user_bpammo(id, wpn) : 0;
        server_print("[WEBHUD] AMMO|%d|%d|%d", id, wpn, bp);
    }
}

public on_ammox(id) {
    if (!is_user_bot(id)) {
        new wpn = get_user_weapon(id);
        new bp = (wpn > 0 && wpn != CSW_KNIFE && wpn != CSW_C4) ? cs_get_user_bpammo(id, wpn) : 0;
        server_print("[WEBHUD] AMMO|%d|%d|%d", id, wpn, bp);
    }
}

public on_teaminfo() {
    new id = read_data(1);
    new team[16];
    read_data(2, team, charsmax(team));
    if (id > 0 && is_user_connected(id)) {
        new name[32];
        get_user_name(id, name, charsmax(name));
        replace_all(name, charsmax(name), "|", "/");
        server_print("[WEBHUD] TEAM|%d|%s|%s|%d", id, team, name, is_user_bot(id) ? 1 : 0);
    }
}

public on_scoreinfo() {
    new id = read_data(1), frags = read_data(2), deaths = read_data(3), team = read_data(5);
    if (id > 0 && is_user_connected(id)) {
        server_print("[WEBHUD] SCORE|%d|%d|%d|%d", id, frags, deaths, team);
    }
}

public on_bartime(id) {
    if (!is_user_bot(id)) server_print("[WEBHUD] BAR|%d|%d", id, read_data(1));
}

public on_say_all(id) {
    return forward_chat(id, "all");
}

public on_say_team(id) {
    return forward_chat(id, "team");
}

forward_chat(id, const scope[]) {
    if (id < 1 || id > 32 || !is_user_connected(id)) return PLUGIN_CONTINUE;
    new msg[128];
    read_args(msg, charsmax(msg));
    remove_quotes(msg);
    trim(msg);
    if (!msg[0] || msg[0] == '/') return PLUGIN_CONTINUE;
    replace_all(msg, charsmax(msg), "|", "/");
    replace_all(msg, charsmax(msg), "^n", " ");
    replace_all(msg, charsmax(msg), "^r", "");
    new name[32];
    get_user_name(id, name, charsmax(name));
    replace_all(name, charsmax(name), "|", "/");
    new team = get_user_team(id);
    server_print("[WEBHUD] CHAT|%d|%d|%s|%s|%s", id, team, scope, name, msg);
    return PLUGIN_CONTINUE;
}

public task_radar_update() {
    static mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    new bool:isZm = (equali(mode, "TERMINATOR") || equali(mode, "nano_d"));

    static players[32], num;
    get_players(players, num, "h");
    if (!num) return;

    new p, i, j, id, pTeam, idTeam, alive, c4, role, Float:pOrig[3], Float:mOrig[3], Float:mAng[3];
    static items[768], entry[48], len;

    for (i = 0; i < num; i++) {
        id = players[i];
        if (is_user_bot(id) || !is_user_connected(id)) continue;
        idTeam = _:cs_get_user_team(id);
        if (idTeam != 1 && idTeam != 2) continue;

        pev(id, pev_origin, mOrig);
        pev(id, pev_v_angle, mAng);
        items[0] = 0;
        len = 0;

        for (j = 1; j <= 32; j++) {
            if (j == id || !is_user_connected(j)) continue;
            p = j;
            pTeam = _:cs_get_user_team(p);
            if (pTeam != idTeam) continue;
            alive = is_user_alive(p) ? 1 : 0;
            c4 = (alive && user_has_weapon(p, CSW_C4)) ? 1 : 0;
            role = isZm ? get_user_zm_role(p) : 0;
            pev(p, pev_origin, pOrig);
            formatex(entry, charsmax(entry), "%d:%d:%d:%.0f:%.0f:%d", p, alive, role, pOrig[0], pOrig[1], c4);
            if (len > 0 && len < charsmax(items) - 2) {
                items[len++] = ';';
                items[len] = 0;
            }
            len += copy(items[len], charsmax(items) - len, entry);
            if (len >= charsmax(items) - 52) break;
        }
        server_print("[WEBHUD] RADAR|%d|%.0f,%.0f,%.1f|%s", id, mOrig[0], mOrig[1], mAng[1], items);
    }
}

stock get_user_zm_role(id) {
    new Float:mhp;
    pev(id, pev_max_health, mhp);
    if (mhp >= 1800.0) return 1;
    return 0;
}
