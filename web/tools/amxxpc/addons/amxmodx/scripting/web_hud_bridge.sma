#include <amxmodx>
#include <fakemeta>

new g_msgMetaHook;
new g_msgHideWeapon;
new g_hasHuman = 0;

#define HIDEHUD_CF_MASK (1 | 8 | 16 | 32 | 64)

public plugin_init() {
    register_plugin("Web HUD Bridge", "1.4", "CKOGGY-Web");
    g_msgMetaHook = get_user_msgid("MetaHook");
    if (g_msgMetaHook <= 0) {
        g_msgMetaHook = engfunc(EngFunc_RegUserMsg, "MetaHook", -1);
    }
    g_msgHideWeapon = get_user_msgid("HideWeapon");
    server_print("[WEBHUD] READY|%d", g_msgMetaHook);
    if (g_msgMetaHook > 0) {
        register_message(g_msgMetaHook, "on_metahook");
    }
    register_event("ResetHUD", "on_resethud", "be");
    register_event("DeathMsg", "on_death", "a");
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
}

public client_putinserver(id) {
    emit_hello(id);
    if (!is_user_bot(id)) set_task(0.5, "task_hide_hud", id);
}

public on_resethud(id) {
    if (!is_user_bot(id)) {
        hide_default_hud(id);
        set_task(0.15, "task_hide_hud", id);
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

public on_death() {
    new k = read_data(1), v = read_data(2), hs = read_data(3);
    new wpn[32], kn[32], vn[32];
    read_data(4, wpn, charsmax(wpn));
    if (k > 0 && is_user_connected(k)) get_user_name(k, kn, charsmax(kn)); else copy(kn, charsmax(kn), "");
    if (v > 0 && is_user_connected(v)) get_user_name(v, vn, charsmax(vn)); else copy(vn, charsmax(vn), "");
    replace_all(kn, charsmax(kn), "|", "/");
    replace_all(vn, charsmax(vn), "|", "/");
    new kt = (k > 0 && is_user_connected(k)) ? get_user_team(k) : 0;
    new vt = (v > 0 && is_user_connected(v)) ? get_user_team(v) : 0;
    server_print("[WEBHUD] DEATH|%d|%s|%d|%d|%s|%d|%d|%s", k, kn, kt, v, vn, vt, hs, wpn);
}

public on_teamscore() {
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
    if (!is_user_bot(id)) server_print("[WEBHUD] HP|%d|%d", id, read_data(1));
}

public on_battery(id) {
    if (!is_user_bot(id)) server_print("[WEBHUD] AP|%d|%d", id, read_data(1));
}

public on_curweapon(id) {
    if (!is_user_bot(id)) server_print("[WEBHUD] WPN|%d|%d|%d", id, read_data(2), read_data(3));
}

public on_ammox(id) {
    if (!is_user_bot(id)) server_print("[WEBHUD] AMMO|%d|%d|%d", id, read_data(1), read_data(2));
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
