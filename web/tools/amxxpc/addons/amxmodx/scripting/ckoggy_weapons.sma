#include <amxmodx>
#include <cstrike>
#include <fun>
#include <fakemeta>
#include <hamsandwich>

#define MAX_CF_WEAPONS 80
#define MAX_CF_ROLES 12
#define TASK_RESPAWN 4000
#define TASK_AUTOJOIN 5000

new g_Count = 0;
new g_WpnId[MAX_CF_WEAPONS][40];
new g_WpnName[MAX_CF_WEAPONS][48];
new g_WpnSlot[MAX_CF_WEAPONS];
new g_WpnCopy[MAX_CF_WEAPONS][24];
new g_WpnModel[MAX_CF_WEAPONS][96];
new g_WpnWorld[MAX_CF_WEAPONS][96];
new g_WpnClip[MAX_CF_WEAPONS];
new g_WpnRes[MAX_CF_WEAPONS];
new Float:g_WpnDmg[MAX_CF_WEAPONS];
new Float:g_WpnSpeed[MAX_CF_WEAPONS];

new g_RoleCount = 0;
new g_RoleId[MAX_CF_ROLES][32];
new g_RoleBl[MAX_CF_ROLES][40];
new g_RoleGr[MAX_CF_ROLES][40];

new g_PlayerBag[33][5]; // slot 1..4 -> index in g_Wpn* (-1 = none)
new g_PlayerRole[33];
new g_PlayerJoined[33];
new Float:g_JoinBlockUntil[33];
new g_CvarTdm;
new g_CvarRespawnDelay;

new const g_CSWeapons[][] = {
    "weapon_p228", "weapon_scout", "weapon_hegrenade", "weapon_xm1014", "weapon_c4",
    "weapon_mac10", "weapon_aug", "weapon_smokegrenade", "weapon_elite", "weapon_fiveseven",
    "weapon_ump45", "weapon_sg550", "weapon_galil", "weapon_famas", "weapon_usp",
    "weapon_glock18", "weapon_awp", "weapon_mp5navy", "weapon_m249", "weapon_m3",
    "weapon_m4a1", "weapon_tmp", "weapon_g3sg1", "weapon_flashbang", "weapon_deagle",
    "weapon_sg552", "weapon_ak47", "weapon_knife", "weapon_p90"
};

public plugin_precache() {
    new path[128];
    formatex(path, charsmax(path), "addons/amxmodx/configs/web_weapons.ini");
    new fp = fopen(path, "rt");
    if (!fp) {
        server_print("[CKOGGY] Missing %s", path);
        return;
    }

    new line[256], sSlot[8], sClip[12], sRes[12], sDmg[12], sSpd[12];
    while (!feof(fp) && g_Count < MAX_CF_WEAPONS) {
        fgets(fp, line, charsmax(line));
        trim(line);
        if (!line[0] || line[0] == ';' || line[0] == '/') continue;

        new i = g_Count;
        // id|slot|copyWpn|modelPath|worldModelPath|clip|reserve|dmgMult|moveSpeed|name
        new p = 0;
        if (!next_token_bar(line, p, g_WpnId[i], 39)) continue;
        if (!next_token_bar(line, p, sSlot, 7)) continue;
        if (!next_token_bar(line, p, g_WpnCopy[i], 23)) continue;
        if (!next_token_bar(line, p, g_WpnModel[i], 95)) continue;
        if (!next_token_bar(line, p, g_WpnWorld[i], 95)) continue;
        if (!next_token_bar(line, p, sClip, 11)) continue;
        if (!next_token_bar(line, p, sRes, 11)) continue;
        if (!next_token_bar(line, p, sDmg, 11)) continue;
        if (!next_token_bar(line, p, sSpd, 11)) continue;
        copy(g_WpnName[i], 47, line[p]);

        g_WpnSlot[i] = str_to_num(sSlot);
        g_WpnClip[i] = str_to_num(sClip);
        g_WpnRes[i] = str_to_num(sRes);
        g_WpnDmg[i] = str_to_float(sDmg);
        if (g_WpnDmg[i] <= 0.0) g_WpnDmg[i] = 1.0;
        g_WpnSpeed[i] = str_to_float(sSpd);

        precache_model(g_WpnModel[i]);
        if (g_WpnWorld[i][0]) precache_model(g_WpnWorld[i]);
        g_Count++;
    }
    fclose(fp);
    server_print("[CKOGGY] Loaded %d CrossFire weapons", g_Count);
    precache_roles();
}

precache_roles() {
    new path[128];
    formatex(path, charsmax(path), "addons/amxmodx/configs/web_roles.ini");
    new fp = fopen(path, "rt");
    if (!fp) return;
    new line[160], mdlPath[128];
    while (!feof(fp) && g_RoleCount < MAX_CF_ROLES) {
        fgets(fp, line, charsmax(line));
        trim(line);
        if (!line[0] || line[0] == ';') continue;
        new i = g_RoleCount, p = 0;
        if (!next_token_bar(line, p, g_RoleId[i], 31)) continue;
        if (!next_token_bar(line, p, g_RoleBl[i], 39)) continue;
        copy(g_RoleGr[i], 39, line[p]);
        formatex(mdlPath, charsmax(mdlPath), "models/player/%s/%s.mdl", g_RoleBl[i], g_RoleBl[i]);
        precache_model(mdlPath);
        formatex(mdlPath, charsmax(mdlPath), "models/player/%s/%s.mdl", g_RoleGr[i], g_RoleGr[i]);
        precache_model(mdlPath);
        g_RoleCount++;
    }
    fclose(fp);
    server_print("[CKOGGY] Loaded %d CrossFire characters", g_RoleCount);
}

bool:next_token_bar(const src[], &pos, out[], maxlen) {
    new len = strlen(src);
    if (pos >= len) return false;
    new o = 0;
    while (pos < len) {
        new ch = src[pos++];
        if (ch == '|') break;
        if (o < maxlen) out[o++] = ch;
    }
    out[o] = 0;
    return true;
}

public plugin_init() {
    register_plugin("CKOGGY Web Weapons & Gameplay", "1.0", "CKOGGY-Web");
    g_CvarTdm = register_cvar("ckoggy_tdm", "1");
    g_CvarRespawnDelay = register_cvar("ckoggy_respawn_delay", "2.5");

    RegisterHam(Ham_Spawn, "player", "on_player_spawn", 1);
    RegisterHam(Ham_Killed, "player", "on_player_killed", 1);
    RegisterHam(Ham_TakeDamage, "player", "on_take_damage", 0);

    for (new i = 0; i < sizeof(g_CSWeapons); i++) {
        RegisterHam(Ham_Item_Deploy, g_CSWeapons[i], "on_item_deploy", 1);
    }

    register_forward(FM_SetClientKeyValue, "on_set_client_keyvalue");
    register_forward(FM_SetModel, "on_set_model");

    new msgShowMenu = get_user_msgid("ShowMenu");
    if (msgShowMenu > 0) register_message(msgShowMenu, "on_show_menu");
    new msgVguiMenu = get_user_msgid("VGUIMenu");
    if (msgVguiMenu > 0) register_message(msgVguiMenu, "on_vgui_menu");
    new msgMotd = get_user_msgid("MOTD");
    if (msgMotd > 0) register_message(msgMotd, "on_motd");

    register_clcmd("ck_bag", "cmd_ck_bag");
    register_clcmd("ck_role", "cmd_ck_role");
    register_clcmd("say /bag1", "cmd_bag_quick");
    register_clcmd("say /bag2", "cmd_bag_quick");
    register_clcmd("say /bag3", "cmd_bag_quick");
    register_clcmd("say /bag4", "cmd_bag_quick");
}

public client_connect(id) {
    g_PlayerJoined[id] = 0;
    g_JoinBlockUntil[id] = get_gametime() + 12.0;
    g_PlayerRole[id] = (g_RoleCount > 0 && is_user_bot(id)) ? (id % g_RoleCount) : 0;
    for (new s = 1; s <= 4; s++) g_PlayerBag[id][s] = -1;
}

public client_putinserver(id) {
    load_player_bag_from_info(id);
    if (!is_user_bot(id)) {
        g_JoinBlockUntil[id] = get_gametime() + 8.0;
        set_task(0.8, "task_send_jointeam", TASK_AUTOJOIN + id);
    }
}

public client_disconnected(id) {
    remove_task(TASK_RESPAWN + id);
    remove_task(TASK_AUTOJOIN + id);
    remove_task(TASK_AUTOJOIN + 100 + id);
    g_PlayerJoined[id] = 0;
}

public client_infochanged(id) {
    if (is_user_connected(id)) load_player_bag_from_info(id);
}

public on_motd(msg_id, msg_dest, id) {
    if (!id || is_user_bot(id)) return PLUGIN_CONTINUE;
    if (get_gametime() <= g_JoinBlockUntil[id]) return PLUGIN_HANDLED;
    return PLUGIN_CONTINUE;
}

public on_show_menu(msg_id, msg_dest, id) {
    if (!id || is_user_bot(id)) return PLUGIN_CONTINUE;
    new t = get_user_team(id);
    if (t != 1 && t != 2 || get_gametime() <= g_JoinBlockUntil[id]) {
        static text[48];
        get_msg_arg_string(4, text, charsmax(text));
        if (containi(text, "Terrorist_Select") != -1 || containi(text, "CT_Select") != -1) {
            remove_task(TASK_AUTOJOIN + 100 + id);
            set_task(0.05, "task_send_joinclass", TASK_AUTOJOIN + 100 + id);
            return PLUGIN_HANDLED;
        }
        if (containi(text, "Team_Select") != -1 || containi(text, "Select") != -1) {
            remove_task(TASK_AUTOJOIN + id);
            set_task(0.05, "task_send_jointeam", TASK_AUTOJOIN + id);
            return PLUGIN_HANDLED;
        }
    }
    return PLUGIN_CONTINUE;
}

public on_vgui_menu(msg_id, msg_dest, id) {
    if (!id || is_user_bot(id)) return PLUGIN_CONTINUE;
    new menuId = get_msg_arg_int(1);
    new t = get_user_team(id);
    if (t != 1 && t != 2 || get_gametime() <= g_JoinBlockUntil[id]) {
        if (menuId == 26 || menuId == 27) {
            remove_task(TASK_AUTOJOIN + 100 + id);
            set_task(0.05, "task_send_joinclass", TASK_AUTOJOIN + 100 + id);
            return PLUGIN_HANDLED;
        }
        if (menuId == 2) {
            remove_task(TASK_AUTOJOIN + id);
            set_task(0.05, "task_send_jointeam", TASK_AUTOJOIN + id);
            return PLUGIN_HANDLED;
        }
    }
    return PLUGIN_CONTINUE;
}

public task_send_jointeam(taskId) {
    new id = taskId - TASK_AUTOJOIN;
    if (!is_user_connected(id) || is_user_bot(id) || is_user_alive(id)) return;
    new t = get_user_team(id);
    if (t == 1 || t == 2) {
        task_send_joinclass(TASK_AUTOJOIN + 100 + id);
        return;
    }
    new sTeam[8];
    get_user_info(id, "_team", sTeam, charsmax(sTeam));
    new wantTeam = str_to_num(sTeam);
    if (wantTeam != 1 && wantTeam != 2) wantTeam = 2;
    client_cmd(id, "slot10");
    engclient_cmd(id, "jointeam", wantTeam == 1 ? "1" : "2");
    set_task(0.2, "task_send_joinclass", TASK_AUTOJOIN + 100 + id);
}

public task_send_joinclass(taskId) {
    new id = taskId - (TASK_AUTOJOIN + 100);
    if (!is_user_connected(id) || is_user_bot(id) || is_user_alive(id)) return;
    new t = get_user_team(id);
    if (t != 1 && t != 2) {
        engclient_cmd(id, "jointeam", "5");
    }
    g_PlayerJoined[id] = 1;
    engclient_cmd(id, "joinclass", "5");
    set_task(0.25, "task_force_spawn", TASK_AUTOJOIN + id);
}

public task_force_spawn(taskId) {
    new id = taskId - TASK_AUTOJOIN;
    if (!is_user_connected(id) || is_user_alive(id)) return;
    new t = get_user_team(id);
    if (t == 1 || t == 2) {
        ExecuteHamB(Ham_CS_RoundRespawn, id);
    } else {
        engclient_cmd(id, "jointeam", "5");
        engclient_cmd(id, "joinclass", "5");
        set_task(0.3, "task_force_spawn2", TASK_AUTOJOIN + id);
    }
}

public task_force_spawn2(taskId) {
    new id = taskId - TASK_AUTOJOIN;
    if (!is_user_connected(id) || is_user_bot(id) || is_user_alive(id)) return;
    new t = get_user_team(id);
    if (t == 1 || t == 2) {
        ExecuteHamB(Ham_CS_RoundRespawn, id);
    } else {
        // Retry team join if player is still unassigned
        new sTeam[8];
        get_user_info(id, "_team", sTeam, charsmax(sTeam));
        new wantTeam = str_to_num(sTeam);
        if (wantTeam != 1 && wantTeam != 2) wantTeam = 2;
        engclient_cmd(id, "jointeam", wantTeam == 1 ? "1" : "2");
        engclient_cmd(id, "joinclass", "5");
        set_task(0.5, "task_force_spawn", TASK_AUTOJOIN + id);
    }
}

load_player_bag_from_info(id) {
    if (is_user_bot(id)) return;
    new key[12], val[40];
    for (new s = 1; s <= 4; s++) {
        formatex(key, charsmax(key), "_bag%d", s);
        get_user_info(id, key, val, charsmax(val));
        if (val[0]) {
            g_PlayerBag[id][s] = find_weapon_index(val, s);
        }
    }
}

find_weapon_index(const idStr[], slot) {
    for (new i = 0; i < g_Count; i++) {
        if (g_WpnSlot[i] == slot && equali(g_WpnId[i], idStr)) return i;
    }
    return -1;
}

slot_from_cs_weapon(csWpnId) {
    switch (csWpnId) {
        case CSW_P228, CSW_ELITE, CSW_FIVESEVEN, CSW_USP, CSW_GLOCK18, CSW_DEAGLE: return 2;
        case CSW_KNIFE: return 3;
        case CSW_HEGRENADE, CSW_FLASHBANG, CSW_SMOKEGRENADE: return 4;
        case CSW_C4: return 5;
        default: return 1;
    }
    return 1;
}

public cmd_ck_bag(id) {
    if (!is_user_connected(id)) return PLUGIN_HANDLED;
    new arg[40], changed = 0;
    for (new s = 1; s <= 4; s++) {
        read_argv(s, arg, charsmax(arg));
        if (arg[0]) {
            new idx = find_weapon_index(arg, s);
            if (idx >= 0 && g_PlayerBag[id][s] != idx) {
                g_PlayerBag[id][s] = idx;
                changed = 1;
            }
        }
    }
    if (changed && is_user_alive(id)) {
        equip_player_bag(id);
    }
    return PLUGIN_HANDLED;
}

public cmd_ck_role(id) {
    if (!is_user_connected(id) || g_RoleCount <= 0) return PLUGIN_HANDLED;
    new arg[32];
    read_argv(1, arg, charsmax(arg));
    if (!arg[0]) return PLUGIN_HANDLED;
    for (new i = 0; i < g_RoleCount; i++) {
        if (equali(g_RoleId[i], arg)) {
            if (g_PlayerRole[id] != i) {
                g_PlayerRole[id] = i;
                apply_player_role(id);
            }
            break;
        }
    }
    return PLUGIN_HANDLED;
}

get_role_model(id, out[], maxlen) {
    if (g_RoleCount <= 0) { out[0] = 0; return; }
    new r = g_PlayerRole[id];
    if (r < 0 || r >= g_RoleCount) r = 0;
    new t = get_user_team(id);
    if (t == 1) copy(out, maxlen, g_RoleBl[r]);
    else copy(out, maxlen, g_RoleGr[r]);
}

apply_player_role(id) {
    if (!is_user_connected(id) || g_RoleCount <= 0) return;
    new target[40];
    get_role_model(id, target, charsmax(target));
    if (target[0]) {
        set_user_info(id, "model", target);
    }
}

public on_set_client_keyvalue(id, const infobuffer[], const key[], const value[]) {
    if (!is_user_connected(id) || g_RoleCount <= 0) return FMRES_IGNORED;
    if (equal(key, "model")) {
        new target[40];
        get_role_model(id, target, charsmax(target));
        if (target[0] && !equal(value, target)) {
            set_user_info(id, "model", target);
            return FMRES_SUPERCEDE;
        }
    }
    return FMRES_IGNORED;
}

public cmd_bag_quick(id) {
    if (is_user_alive(id)) equip_player_bag(id);
    return PLUGIN_CONTINUE;
}

public on_player_spawn(id) {
    if (!is_user_alive(id)) return HAM_IGNORED;
    apply_player_role(id);
    if (is_user_bot(id)) return HAM_IGNORED;
    load_player_bag_from_info(id);
    set_task(0.1, "task_equip", id);
    return HAM_IGNORED;
}

public task_equip(id) {
    if (is_user_alive(id)) equip_player_bag(id);
}

equip_player_bag(id) {
    new hasCustom = 0;
    for (new s = 1; s <= 4; s++) {
        if (g_PlayerBag[id][s] >= 0) { hasCustom = 1; break; }
    }
    if (!hasCustom) return;

    new hadC4 = user_has_weapon(id, CSW_C4);
    strip_user_weapons(id);
    new knifeEnt = give_item(id, "weapon_knife");
    if (knifeEnt > 0 && g_PlayerBag[id][3] >= 0) {
        set_pev(knifeEnt, pev_iuser4, g_PlayerBag[id][3] + 1);
    }
    if (hadC4) give_item(id, "weapon_c4");
    give_item(id, "item_kevlar");
    cs_set_user_armor(id, 100, CS_ARMOR_VESTHELM);

    for (new s = 1; s <= 4; s++) {
        new idx = g_PlayerBag[id][s];
        if (idx < 0) continue;
        new entName[32];
        formatex(entName, charsmax(entName), "weapon_%s", g_WpnCopy[idx]);
        if (s == 3) continue; // knife already given
        new ent = give_item(id, entName);
        if (ent > 0) {
            set_pev(ent, pev_iuser4, idx + 1);
            if (s == 1 || s == 2) {
                cs_set_weapon_ammo(ent, g_WpnClip[idx]);
                new wId = cs_get_weapon_id(ent);
                if (wId > 0 && g_WpnRes[idx] > 0) {
                    cs_set_user_bpammo(id, wId, g_WpnRes[idx]);
                }
            }
        }
    }

    // Auto-draw primary weapon
    new mainIdx = g_PlayerBag[id][1];
    if (mainIdx >= 0) {
        new entName[32];
        formatex(entName, charsmax(entName), "weapon_%s", g_WpnCopy[mainIdx]);
        engclient_cmd(id, entName);
    }
}

find_weapon_by_copy(const shortName[]) {
    for (new i = 0; i < g_Count; i++) {
        if (g_WpnWorld[i][0] && equali(g_WpnCopy[i], shortName)) return i;
    }
    return -1;
}

public on_set_model(ent, const model[]) {
    if (!pev_valid(ent) || !model[0]) return FMRES_IGNORED;
    static cls[24];
    pev(ent, pev_classname, cls, charsmax(cls));
    if (!equal(cls, "weaponbox")) return FMRES_IGNORED;

    // Extract short weapon name from models/w_ak47.mdl -> ak47
    if (containi(model, "models/w_") != 0) return FMRES_IGNORED;
    new shortName[24];
    copy(shortName, charsmax(shortName), model[9]);
    new dot = contain(shortName, ".mdl");
    if (dot > 0) shortName[dot] = 0;

    new owner = pev(ent, pev_owner);
    new idx = -1;
    // First check child weapon entity inside weaponbox for exact picked-up skin
    new child = -1;
    while ((child = engfunc(EngFunc_FindEntityByString, child, "classname", "")) > 0) {
        if (pev(child, pev_owner) == ent) {
            new stored = pev(child, pev_iuser4) - 1;
            if (stored >= 0 && stored < g_Count) { idx = stored; break; }
        }
    }
    if (idx < 0 && owner >= 1 && owner <= 32) {
        for (new s = 1; s <= 4; s++) {
            new bi = g_PlayerBag[owner][s];
            if (bi >= 0 && equali(g_WpnCopy[bi], shortName)) { idx = bi; break; }
        }
    }
    if (idx < 0) idx = find_weapon_by_copy(shortName);

    if (idx >= 0 && g_WpnWorld[idx][0]) {
        engfunc(EngFunc_SetModel, ent, g_WpnWorld[idx]);
        return FMRES_SUPERCEDE;
    }
    return FMRES_IGNORED;
}

public on_item_deploy(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;

    new csWpn = cs_get_weapon_id(ent);
    new slot = slot_from_cs_weapon(csWpn);
    new idx = pev(ent, pev_iuser4) - 1;
    if ((idx < 0 || idx >= g_Count) && !is_user_bot(id) && slot >= 1 && slot <= 4) {
        idx = g_PlayerBag[id][slot];
    }

    if (is_user_bot(id)) {
        if (idx < 0) {
            new wpnName[24];
            get_weaponname(csWpn, wpnName, charsmax(wpnName));
            if (equal(wpnName, "weapon_", 7)) idx = find_weapon_by_copy(wpnName[7]);
        }
        if (idx >= 0 && idx < g_Count && g_WpnWorld[idx][0]) {
            set_pev(id, pev_weaponmodel2, g_WpnWorld[idx]);
        }
        return HAM_IGNORED;
    }

    if (idx >= 0 && idx < g_Count) {
        set_pev(id, pev_viewmodel2, g_WpnModel[idx]);
        if (g_WpnWorld[idx][0]) set_pev(id, pev_weaponmodel2, g_WpnWorld[idx]);
        server_print("[WEBHUD] CFWPN|%d|%s|%s|%d", id, g_WpnId[idx], g_WpnName[idx], slot);
        return HAM_IGNORED;
    }
    server_print("[WEBHUD] CFWPN|%d|||%d", id, slot);
    return HAM_IGNORED;
}

public on_take_damage(victim, inflictor, attacker, Float:damage, damagebits) {
    if (attacker < 1 || attacker > 32 || is_user_bot(attacker) || !is_user_alive(attacker)) {
        return HAM_IGNORED;
    }
    new csWpn = get_user_weapon(attacker);
    new slot = slot_from_cs_weapon(csWpn);
    if (slot >= 1 && slot <= 4) {
        new idx = g_PlayerBag[attacker][slot];
        if (idx >= 0 && g_WpnDmg[idx] != 1.0) {
            SetHamParamFloat(4, damage * g_WpnDmg[idx]);
            return HAM_HANDLED;
        }
    }
    return HAM_IGNORED;
}

public on_player_killed(victim, attacker, shouldgib) {
    if (!get_pcvar_num(g_CvarTdm)) return HAM_IGNORED;
    if (victim >= 1 && victim <= 32 && is_user_connected(victim)) {
        new Float:delay = get_pcvar_float(g_CvarRespawnDelay);
        if (delay < 0.5) delay = 0.5;
        remove_task(TASK_RESPAWN + victim);
        set_task(delay, "task_respawn", TASK_RESPAWN + victim);
    }
    return HAM_IGNORED;
}

public task_respawn(taskId) {
    new id = taskId - TASK_RESPAWN;
    if (!is_user_connected(id) || is_user_alive(id)) return;
    new CsTeams:t = cs_get_user_team(id);
    if (t == CS_TEAM_T || t == CS_TEAM_CT) {
        ExecuteHamB(Ham_CS_RoundRespawn, id);
    }
}
