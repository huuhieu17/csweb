#include <amxmodx>
#include <fakemeta>
#include <fun>
#include <hamsandwich>
#include <cstrike>
#include <csx>

#define MODE_TD         0
#define MODE_BP         1
#define MODE_GHOST      2
#define MODE_TERMINATOR 3
#define MODE_NANO_D     4

#define ROLE_HUMAN      0
#define ROLE_ZOMBIE     1
#define ROLE_TERMINATOR 2
#define ROLE_HERO       3

#define OFFSET_TEAM     114
#define TASK_ZOMBIE_CD  4100
#define TASK_ZOMBIE_RES 4200
#define TASK_GHOST_TICK 4300
#define TASK_END_ROUND  4400
#define TASK_ZSENSE     4500
#define TASK_ZREGEN     4600
#define TASK_ZLOW_BLINK 4650
#define TASK_SUPPLY     4700
#define TASK_ZBOT_AI    4800
#define TASK_XENO_THROW 4900
#define TASK_TD_TIME    4950
#define MAX_SPAWN_PTS   32

new g_CvarMode;
new g_CvarTdGoal;
new g_CvarTdTime;
new g_CvarZombieCd;
new g_CvarKbScale;
new g_Mode = MODE_TD;
new g_ModeStr[24] = "td";

new g_msgTeamInfo;
new g_msgDeathMsg;

// TDM & Match score tracking
new g_TdKills[3];
new bool:g_TdEnded = false;
new g_TdTimeLeft = 0;
new g_MatchWins[3];
new bool:g_MatchEnded = false;

// C4 tracking
new bool:g_C4Planted = false;

// Zombie config & tracking (loaded from web_zombie.ini -> SUIC_NANO.RC / SUIC_HERO.RC / SUIC_SKILL.RC)
new g_ZZombieHp = 2500;
new g_ZTermHp = 5000;
new g_ZTermUpHp = 7000;
new g_ZHeroHp = 3850;
new Float:g_ZBearKb = 0.5;
new Float:g_ZRecoverWait = 3.0;
new Float:g_ZRecoverPer = 15.0;
new Float:g_ZSkillWait = 10.0;
new Float:g_ZSkillTime = 3.5;
new g_ZSkillLoss = 400;
new Float:g_ZSkillMulti = 1.35;
new Float:g_ZKbScale = 14.0;

new bool:g_OutbreakDone = false;
new bool:g_RoundEnded = false;
new bool:g_FirstHumanRestarted = false;
new bool:g_HeroUnlocked = false;
new Float:g_HeroUnlockedAt = 0.0;
new g_Countdown = 0;
new g_SurviveLeft = 0;
new bool:g_PermDead[33];
new Float:g_NextBreath[33];
new Float:g_GhostVisibleUntil[33];
new Float:g_LastHurtAt[33];
new Float:g_SkillReadyAt[33];
new Float:g_SkillEndAt[33];
new g_ZMaxHp[33];
new g_ZLevel[33];
new g_ZEvoXp[33];
new Float:g_TermNextThrowAt[33];
new Float:g_XenoSwingStamp[33];
new bool:g_XenoDirectDmg = false;
new Float:g_BotNextSlash[33];
new Float:g_BotNextClimb[33];
new bool:g_ZLowBlinkState = false;
new bool:g_ZWasLowGlow[33];
new Float:g_SpawnPts[MAX_SPAWN_PTS][3];
new g_SpawnCount = 0;

new const MODEL_ZOMBIE[]     = "GHOST_NORMAL";
new const MODEL_TERM[]       = "TERMINATOR";
new const MODEL_HERO[]       = "HERO";
new const VIEW_NANO_CLAW[]   = "SUIC_MODELS/NEAR/NANOKNIFE/PV-NANOKNIFE.mdl";
new const VIEW_TERM_CLAW[]   = "SUIC_MODELS/NEAR/Terminator/PV-Terminator.mdl";
new const VIEW_HERO_KUKRI[]  = "SUIC_MODELS/NEAR/DualKukri/PV-DualKukri.mdl";
new const WORLD_HERO_KUKRI[] = "SUIC_MODELS/NEAR/DualKukri/QV-DualKukri.mdl";
new const MODEL_SUPPLYBOX[]  = "SUIC_MODELS/NANO/SUPPLYBOX.mdl";
new const SND_GHOST_BREATH[] = "NANO/NanoGhostBreath.wav";
new const SND_TERM_SKILL[]   = "suic_sounds/NANO/Terminator_Skill.wav";
new const SND_ZOM_SKILL[]    = "suic_sounds/NANO/Nano2_SpeedUP_Scream.wav";
new const SND_NANO_RECOVER[] = "suic_sounds/NANO/Nano2_HpRecover.wav";
new const SND_TERM_APPEAR[]  = "NANO/TerminatorAppearSnd.wav";
new const SND_NANO_APPEAR[]  = "NANO/NanoAppearSnd.wav";
new const SND_TERM_DIE[]     = "NANO/TERMINATORDEATH.wav";
new const SND_NANO_DIE[]     = "NANO/JIANGSHINANO_DIE.wav";

public plugin_precache() {
    g_CvarMode = register_cvar("ck_mode", "td");
    g_CvarTdGoal = register_cvar("ck_td_goal", "40");
    g_CvarTdTime = register_cvar("ck_td_time", "0");
    g_CvarZombieCd = register_cvar("ck_zombie_countdown", "20");
    g_CvarKbScale = register_cvar("ck_kb_scale", "14.0");
    load_zombie_config();

    new fp = fopen("addons/amxmodx/configs/web_mode.ini", "rt");
    if (fp) {
        new line[64];
        fgets(fp, line, charsmax(line));
        trim(line);
        if (line[0]) {
            new tok[3][24];
            new pos = 0, n = 0, len = strlen(line);
            while (pos < len && n < 3) {
                new next = contain(line[pos], "|");
                if (next < 0) {
                    copy(tok[n++], 23, line[pos]);
                    break;
                }
                new mlen = next < 23 ? next : 23;
                for (new k = 0; k < mlen; k++) tok[n][k] = line[pos + k];
                tok[n][mlen] = 0;
                n++;
                pos += next + 1;
            }
            if (n >= 1 && tok[0][0]) {
                copy(g_ModeStr, charsmax(g_ModeStr), tok[0]);
                set_pcvar_string(g_CvarMode, g_ModeStr);
            }
            if (n >= 2) {
                set_pcvar_num(g_CvarTdGoal, str_to_num(tok[1]));
            }
            if (n >= 3) {
                set_pcvar_num(g_CvarTdTime, str_to_num(tok[2]));
                g_TdTimeLeft = str_to_num(tok[2]);
            }
        }
        fclose(fp);
    } else {
        get_pcvar_string(g_CvarMode, g_ModeStr, charsmax(g_ModeStr));
    }
    parse_mode(g_ModeStr);

    if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        precache_model("models/player/GHOST_NORMAL/GHOST_NORMAL.mdl");
        precache_model("models/player/TERMINATOR/TERMINATOR.mdl");
        precache_model("models/player/HERO/HERO.mdl");
        precache_model(VIEW_NANO_CLAW);
        precache_model(VIEW_TERM_CLAW);
        precache_model(VIEW_HERO_KUKRI);
        precache_model(WORLD_HERO_KUKRI);
        precache_model(MODEL_SUPPLYBOX);
        precache_sound(SND_TERM_SKILL);
        precache_sound(SND_ZOM_SKILL);
        precache_sound(SND_NANO_RECOVER);
        precache_sound(SND_TERM_APPEAR);
        precache_sound(SND_NANO_APPEAR);
        precache_sound(SND_TERM_DIE);
        precache_sound(SND_NANO_DIE);
    } else if (g_Mode == MODE_GHOST) {
        precache_sound(SND_GHOST_BREATH);
    }
}

load_zombie_config() {
    new fp = fopen("addons/amxmodx/configs/web_zombie.ini", "rt");
    if (!fp) return;
    new line[192];
    fgets(fp, line, charsmax(line));
    fclose(fp);
    trim(line);
    if (!line[0]) return;
    new tok[12][24];
    new pos = 0, n = 0, len = strlen(line);
    while (pos < len && n < 12) {
        new next = contain(line[pos], "|");
        if (next < 0) {
            copy(tok[n++], 23, line[pos]);
            break;
        }
        new mlen = next < 23 ? next : 23;
        for (new k = 0; k < mlen; k++) tok[n][k] = line[pos + k];
        tok[n][mlen] = 0;
        n++;
        pos += next + 1;
    }
    if (n >= 12) {
        g_ZZombieHp = str_to_num(tok[0]);
        g_ZTermHp = str_to_num(tok[1]);
        g_ZTermUpHp = str_to_num(tok[2]);
        g_ZHeroHp = str_to_num(tok[3]);
        g_ZBearKb = str_to_float(tok[4]);
        g_ZRecoverWait = str_to_float(tok[5]);
        g_ZRecoverPer = str_to_float(tok[6]);
        g_ZSkillWait = str_to_float(tok[7]);
        g_ZSkillTime = str_to_float(tok[8]);
        g_ZSkillLoss = str_to_num(tok[9]);
        g_ZSkillMulti = str_to_float(tok[10]);
        g_ZKbScale = str_to_float(tok[11]);
        set_pcvar_float(g_CvarKbScale, g_ZKbScale);
    }
}

public plugin_init() {
    register_plugin("CF Steve CrossFire Modes", "1.0", "CF Steve");

    g_msgTeamInfo = get_user_msgid("TeamInfo");
    g_msgDeathMsg = get_user_msgid("DeathMsg");

    register_event("HLTV", "on_new_round", "a", "1=0", "2=0");
    register_logevent("on_round_start", 2, "1=Round_Start");
    register_event("CurWeapon", "on_cur_weapon", "be", "1=1");
    register_event("SendAudio", "on_t_round_win", "a", "2=%!MRAD_terwin");
    register_event("SendAudio", "on_ct_round_win", "a", "2=%!MRAD_ctwin");

    RegisterHam(Ham_Spawn, "player", "on_player_spawn_post", 1);
    RegisterHam(Ham_Player_PreThink, "player", "on_player_prethink", 1);
    RegisterHam(Ham_TakeDamage, "player", "on_player_damage_pre", 0);
    RegisterHam(Ham_Killed, "player", "on_player_killed_post", 1);
    RegisterHam(Ham_Touch, "weaponbox", "on_touch_weapon", 0);
    RegisterHam(Ham_Touch, "armoury_entity", "on_touch_weapon", 0);
    RegisterHam(Ham_Touch, "info_target", "on_supply_touch", 0);
    RegisterHam(Ham_Weapon_PrimaryAttack, "weapon_knife", "on_knife_swing", 0);
    RegisterHam(Ham_Weapon_SecondaryAttack, "weapon_knife", "on_knife_swing", 0);

    register_clcmd("ck_become_hero", "cmd_become_hero");
    register_clcmd("ck_zskill", "cmd_zombie_skill");
    register_clcmd("drop", "cmd_drop_or_skill");
    register_forward(FM_SetClientKeyValue, "on_set_client_kv");

    if (g_Mode == MODE_GHOST) {
        set_task(0.15, "task_ghost_update", TASK_GHOST_TICK, _, _, "b");
    } else if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        collect_spawn_points();
        set_task(0.20, "task_zsense_update", TASK_ZSENSE, _, _, "b");
        set_task(1.0, "task_zombie_regen", TASK_ZREGEN, _, _, "b");
        set_task(0.25, "task_zombie_lowhp_blink", TASK_ZLOW_BLINK, _, _, "b");
        set_task(0.25, "task_zombie_bot_ai", TASK_ZBOT_AI, _, _, "b");
    }
    apply_mode_cvars();
    server_print("[WEBHUD] CFMODE|%s|ready|0", g_ModeStr);
}

apply_mode_cvars() {
    if (g_Mode == MODE_TD) {
        set_cvar_string("mp_round_infinite", "1");
        set_cvar_num("mp_give_player_c4", 0);
        set_cvar_float("mp_respawn_immunitytime", 2.5);
        set_cvar_num("mp_respawn_immunity_effects", 1);
        set_cvar_num("mp_respawn_immunity_force_unset", 1);
        set_cvar_float("mp_forcerespawn", 0.0);
        set_cvar_num("ckoggy_tdm", 1);
    } else if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        set_cvar_string("mp_round_infinite", "1");
        set_cvar_num("mp_give_player_c4", 0);
        set_cvar_float("mp_respawn_immunitytime", 0.0);
        set_cvar_float("mp_forcerespawn", 0.0);
        set_cvar_num("ckoggy_tdm", 0);
    } else {
        set_cvar_string("mp_round_infinite", "0");
        set_cvar_num("mp_give_player_c4", 1);
        set_cvar_float("mp_respawn_immunitytime", 0.0);
        set_cvar_float("mp_forcerespawn", 0.0);
        set_cvar_num("ckoggy_tdm", 0);
    }
}

parse_mode(const s[]) {
    if (equali(s, "bp")) g_Mode = MODE_BP;
    else if (equali(s, "ghost")) g_Mode = MODE_GHOST;
    else if (equali(s, "TERMINATOR")) g_Mode = MODE_TERMINATOR;
    else if (equali(s, "nano_d")) g_Mode = MODE_NANO_D;
    else g_Mode = MODE_TD;
}

cf_get_team(id) {
    if (!is_user_connected(id)) return 0;
    return get_pdata_int(id, OFFSET_TEAM);
}

cf_set_team(id, team) {
    if (!is_user_connected(id)) return;
    set_pdata_int(id, OFFSET_TEAM, team);
    new tname[16];
    copy(tname, charsmax(tname), team == 1 ? "TERRORIST" : (team == 2 ? "CT" : "SPECTATOR"));
    if (g_msgTeamInfo > 0) {
        emessage_begin(MSG_ALL, g_msgTeamInfo);
        ewrite_byte(id);
        ewrite_string(tname);
        emessage_end();
    }
    new name[32];
    get_user_name(id, name, charsmax(name));
    replace_all(name, charsmax(name), "|", "/");
    server_print("[WEBHUD] TEAM|%d|%s|%s|%d", id, tname, name, is_user_bot(id) ? 1 : 0);
}

public client_putinserver(id) {
    g_PermDead[id] = false;
    set_pev(id, pev_iuser3, ROLE_HUMAN);
    if (!is_user_bot(id)) {
        server_print("[WEBHUD] CFMODE|%s|init|%d", g_ModeStr, id);
        if (!g_FirstHumanRestarted) {
            g_MatchWins[1] = 0;
            g_MatchWins[2] = 0;
            g_MatchEnded = false;
            g_TdKills[1] = 0;
            g_TdKills[2] = 0;
            g_TdEnded = false;
            g_TdTimeLeft = get_pcvar_num(g_CvarTdTime);
        }
        if ((g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) && !g_FirstHumanRestarted) {
            g_FirstHumanRestarted = true;
            set_task(1.2, "task_zombie_human_join_restart");
        } else if (!g_FirstHumanRestarted) {
            g_FirstHumanRestarted = true;
        }
        if (g_Mode == MODE_TD) {
            new tdSec = get_pcvar_num(g_CvarTdTime);
            if (tdSec > 0) {
                new rem = (g_TdTimeLeft > 0) ? g_TdTimeLeft : tdSec;
                server_print("[WEBHUD] CFMODE|td|start|T%d", tdSec);
                server_print("[WEBHUD] CFMODE|td|time|%d", rem);
            } else {
                new goal = get_pcvar_num(g_CvarTdGoal);
                if (goal < 5) goal = 40;
                server_print("[WEBHUD] CFMODE|td|start|%d", goal);
            }
        }
    }
}

public task_zombie_human_join_restart() {
    if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        server_cmd("sv_restart 1");
    }
}

public client_disconnected(id) {
    remove_task(TASK_ZOMBIE_RES + id);
    g_PermDead[id] = false;
    if (!is_user_bot(id)) {
        new humans = 0;
        for (new i = 1; i <= 32; i++) {
            if (i != id && is_user_connected(i) && !is_user_bot(i)) humans++;
        }
        if (humans == 0) {
            g_FirstHumanRestarted = false;
            g_MatchWins[1] = 0;
            g_MatchWins[2] = 0;
            g_MatchEnded = false;
        }
    }
}

public on_new_round() {
    get_pcvar_string(g_CvarMode, g_ModeStr, charsmax(g_ModeStr));
    parse_mode(g_ModeStr);

    g_C4Planted = false;
    g_RoundEnded = false;
    g_OutbreakDone = false;
    g_HeroUnlocked = false;
    g_HeroUnlockedAt = 0.0;
    remove_task(TASK_ZOMBIE_CD);
    remove_task(TASK_TD_TIME);
    remove_task(TASK_SUPPLY);
    remove_task(TASK_SUPPLY + 1);
    clear_supply_boxes();
    remove_task(TASK_END_ROUND);
    remove_task(TASK_END_ROUND + 1);
    remove_task(TASK_END_ROUND + 2);
    remove_task(TASK_END_ROUND + 99);

    for (new i = 1; i <= 32; i++) {
        g_PermDead[i] = false;
        g_LastHurtAt[i] = 0.0;
        g_SkillReadyAt[i] = 0.0;
        g_SkillEndAt[i] = 0.0;
        g_ZMaxHp[i] = 0;
        g_ZLevel[i] = 1;
        g_ZEvoXp[i] = 0;
        g_TermNextThrowAt[i] = 0.0;
        g_XenoSwingStamp[i] = 0.0;
        g_ZWasLowGlow[i] = false;
        remove_task(TASK_ZOMBIE_RES + i);
        remove_task(TASK_XENO_THROW + i);
        if (is_user_connected(i)) {
            set_pev(i, pev_iuser3, ROLE_HUMAN);
            set_user_rendering(i);
            set_user_gravity(i, 1.0);
        }
    }

    apply_mode_cvars();

    server_print("[WEBHUD] CFMODE|%s|newround|0", g_ModeStr);
}

public on_round_start() {
    apply_mode_cvars();
    remove_task(TASK_TD_TIME);
    if (g_Mode == MODE_TD) {
        server_print("[WEBHUD] TSCORE|TERRORIST|%d", g_TdKills[1]);
        server_print("[WEBHUD] TSCORE|CT|%d", g_TdKills[2]);
        new tdSec = get_pcvar_num(g_CvarTdTime);
        if (tdSec > 0) {
            if (g_TdTimeLeft <= 0 || g_TdEnded) g_TdTimeLeft = tdSec;
            server_print("[WEBHUD] CFMODE|td|start|T%d", tdSec);
            server_print("[WEBHUD] CFMODE|td|time|%d", g_TdTimeLeft);
            set_task(1.0, "task_td_tick", TASK_TD_TIME, _, _, "b");
        } else {
            new goal = get_pcvar_num(g_CvarTdGoal);
            if (goal < 5) goal = 40;
            server_print("[WEBHUD] CFMODE|td|start|%d", goal);
        }
    } else if (g_Mode == MODE_BP || g_Mode == MODE_GHOST) {
        server_print("[WEBHUD] CFMODE|%s|start|0", g_ModeStr);
    } else if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        // Move all players to CT (Human) for outbreak countdown
        for (new i = 1; i <= 32; i++) {
            if (!is_user_connected(i)) continue;
            new t = cf_get_team(i);
            if (t == 1) cf_set_team(i, 2);
            set_pev(i, pev_iuser3, ROLE_HUMAN);
            set_user_gravity(i, 1.0);
            set_user_rendering(i);
        }
        new cd = get_pcvar_num(g_CvarZombieCd);
        if (cd < 10) cd = (g_Mode == MODE_NANO_D) ? 15 : 20;
        g_Countdown = cd;
        g_SurviveLeft = 150;
        server_print("[WEBHUD] CFMODE|%s|countdown|%d", g_ModeStr, g_Countdown);
        remove_task(TASK_ZOMBIE_CD);
        set_task(1.0, "task_zombie_tick", TASK_ZOMBIE_CD, _, _, "b");
    }
}

public on_player_spawn_post(id) {
    if (!is_user_alive(id)) return HAM_IGNORED;

    set_user_rendering(id);
    set_user_gravity(id, 1.0);
    set_user_footsteps(id, 0);

    if (g_Mode == MODE_GHOST) {
        new t = cf_get_team(id);
        if (t == 1) {
            set_pev(id, pev_iuser3, 4);
            set_task(0.18, "task_ghost_strip", id);
        } else {
            set_pev(id, pev_iuser3, ROLE_HUMAN);
        }
    } else if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        new role = pev(id, pev_iuser3);
        if (!g_OutbreakDone) {
            if (cf_get_team(id) == 1) cf_set_team(id, 2);
            set_pev(id, pev_iuser3, ROLE_HUMAN);
            g_ZLevel[id] = 1;
            g_ZEvoXp[id] = 0;
        } else if (role == ROLE_ZOMBIE || role == ROLE_TERMINATOR) {
            new zhp = (role == ROLE_TERMINATOR)
                ? get_xeno_hp()
                : ((g_ZMaxHp[id] > 0) ? g_ZMaxHp[id] : get_zombie_evo_hp(g_ZLevel[id] > 0 ? g_ZLevel[id] : 1));
            apply_zombie_stats(id, role == ROLE_TERMINATOR, zhp);
        } else {
            if (cf_get_team(id) == 1) cf_set_team(id, 2);
            set_pev(id, pev_iuser3, ROLE_HUMAN);
        }
    }
    return HAM_IGNORED;
}

public task_ghost_strip(id) {
    if (!is_user_alive(id) || g_Mode != MODE_GHOST || cf_get_team(id) != 1) return;
    new hadC4 = user_has_weapon(id, CSW_C4);
    strip_user_weapons(id);
    give_item(id, "weapon_knife");
    if (hadC4) give_item(id, "weapon_c4");
    give_item(id, "item_kevlar");
    set_user_armor(id, 100);
    set_user_maxspeed(id, 270.0);
    set_user_footsteps(id, 1);
    engclient_cmd(id, "weapon_knife");
}

public on_touch_weapon(ent, id) {
    if (id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;
    if (g_Mode == MODE_GHOST && cf_get_team(id) == 1) {
        return HAM_SUPERCEDE;
    }
    if ((g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D)) {
        new r = pev(id, pev_iuser3);
        if (r == ROLE_ZOMBIE || r == ROLE_TERMINATOR || r == ROLE_HERO) return HAM_SUPERCEDE;
    }
    return HAM_IGNORED;
}

public on_knife_swing(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id >= 1 && id <= 32 && is_user_alive(id)) {
        if (g_Mode == MODE_GHOST && cf_get_team(id) == 1) {
            g_GhostVisibleUntil[id] = get_gametime() + 0.55;
        } else if (g_Mode == MODE_TERMINATOR && g_OutbreakDone && !g_RoundEnded && pev(id, pev_iuser3) == ROLE_TERMINATOR) {
            if (pev(id, pev_button) & IN_ATTACK2) {
                new Float:now = get_gametime();
                if (now >= g_TermNextThrowAt[id]) {
                    g_TermNextThrowAt[id] = now + 1.35;
                    g_XenoSwingStamp[id] = now;
                    perform_xeno_slash(id);
                    remove_task(TASK_XENO_THROW + id);
                    set_task(0.22, "task_xeno_second_slash", TASK_XENO_THROW + id);
                }
            }
        }
    }
    return HAM_IGNORED;
}

public task_xeno_second_slash(taskId) {
    new id = taskId - TASK_XENO_THROW;
    if (id < 1 || id > 32 || !is_user_alive(id) || g_RoundEnded || !g_OutbreakDone) return;
    if (g_Mode == MODE_TERMINATOR && pev(id, pev_iuser3) == ROLE_TERMINATOR) {
        g_XenoSwingStamp[id] = get_gametime();
        perform_xeno_slash(id);
    }
}

perform_xeno_slash(id) {
    new Float:org[3], Float:vofs[3], Float:ang[3], Float:fwd[3];
    pev(id, pev_origin, org);
    pev(id, pev_view_ofs, vofs);
    pev(id, pev_v_angle, ang);
    engfunc(EngFunc_MakeVectors, ang);
    global_get(glb_v_forward, fwd);

    new Float:eye[3];
    eye[0] = org[0] + vofs[0];
    eye[1] = org[1] + vofs[1];
    eye[2] = org[2] + vofs[2];

    new best = 0;
    new Float:bestDist = 175.0;
    for (new v = 1; v <= 32; v++) {
        if (!is_user_alive(v) || cf_get_team(v) != 2) continue;
        new Float:vo[3], Float:delta[3];
        pev(v, pev_origin, vo);
        delta[0] = vo[0] - eye[0];
        delta[1] = vo[1] - eye[1];
        delta[2] = (vo[2] + 16.0) - eye[2];
        new Float:dist = floatsqroot(delta[0]*delta[0] + delta[1]*delta[1] + delta[2]*delta[2]);
        if (dist > bestDist || dist < 1.0) continue;
        new Float:dot = (delta[0]*fwd[0] + delta[1]*fwd[1] + delta[2]*fwd[2]) / dist;
        if (dot < 0.72) continue;
        bestDist = dist;
        best = v;
    }
    if (!best) return;

    new vRole = pev(best, pev_iuser3);
    g_LastHurtAt[best] = get_gametime();
    if (vRole == ROLE_HERO) {
        g_XenoDirectDmg = true;
        ExecuteHamB(Ham_TakeDamage, best, id, id, 3000.0, DMG_SLASH);
        g_XenoDirectDmg = false;
        return;
    }
    new ap = get_user_armor(best);
    if (ap >= 50) {
        set_user_armor(best, 0);
        if (!is_user_bot(best)) server_print("[WEBHUD] AP|%d|0", best);
        g_XenoDirectDmg = true;
        ExecuteHamB(Ham_TakeDamage, best, id, id, 25.0, DMG_SLASH);
        g_XenoDirectDmg = false;
        return;
    }
    infect_player(best, id, false, get_zombie_evo_hp(1));
    check_zombie_round_state();
}

public task_ghost_update() {
    if (g_Mode != MODE_GHOST) return;
    new Float:now = get_gametime();
    for (new i = 1; i <= 32; i++) {
        if (!is_user_alive(i) || cf_get_team(i) != 1) continue;
        new Float:vel[3];
        pev(i, pev_velocity, vel);
        new Float:spd = floatsqroot(vel[0]*vel[0] + vel[1]*vel[1] + vel[2]*vel[2]);
        new alpha = 8;
        if (now < g_GhostVisibleUntil[i]) {
            alpha = 155;
        } else if (spd > 180.0) {
            alpha = 115;
        } else if (spd > 20.0) {
            alpha = 45;
        }
        set_user_rendering(i, kRenderFxNone, 0, 0, 0, kRenderTransAlpha, alpha);
        set_user_maxspeed(i, 270.0);

        if (now >= g_NextBreath[i]) {
            g_NextBreath[i] = now + 2.8;
            emit_sound(i, CHAN_VOICE, SND_GHOST_BREATH, 0.45, ATTN_NORM, 0, PITCH_NORM);
        }
    }
}

public on_cur_weapon(id) {
    if (!is_user_alive(id)) return;
    if (g_Mode == MODE_GHOST && cf_get_team(id) == 1) {
        set_user_maxspeed(id, 270.0);
        return;
    }
    if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        new role = pev(id, pev_iuser3);
        if (role == ROLE_ZOMBIE || role == ROLE_TERMINATOR) {
            new wpn = read_data(2);
            if (wpn != CSW_KNIFE) {
                engclient_cmd(id, "weapon_knife");
            } else {
                set_pev(id, pev_viewmodel2, role == ROLE_TERMINATOR ? VIEW_TERM_CLAW : VIEW_NANO_CLAW);
                set_pev(id, pev_weaponmodel2, "");
                new Float:baseSpd = get_zombie_speed(role, g_ZLevel[id]);
                if (get_gametime() < g_SkillEndAt[id] && !(g_Mode == MODE_TERMINATOR && role == ROLE_TERMINATOR)) baseSpd *= g_ZSkillMulti;
                set_user_maxspeed(id, baseSpd);
            }
        } else if (role == ROLE_HERO) {
            if (read_data(2) != CSW_KNIFE) {
                engclient_cmd(id, "weapon_knife");
            } else {
                set_pev(id, pev_viewmodel2, VIEW_HERO_KUKRI);
                set_pev(id, pev_weaponmodel2, WORLD_HERO_KUKRI);
                set_user_maxspeed(id, 275.0);
            }
        }
    }
}

public on_set_client_kv(id, const infobuffer[], const key[], const value[]) {
    if (!is_user_connected(id)) return FMRES_IGNORED;
    if (!equal(key, "model")) return FMRES_IGNORED;
    if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        new role = pev(id, pev_iuser3);
        if (role == ROLE_ZOMBIE && !equal(value, MODEL_ZOMBIE)) {
            set_user_info(id, "model", MODEL_ZOMBIE);
            return FMRES_SUPERCEDE;
        }
        if (role == ROLE_TERMINATOR && !equal(value, MODEL_TERM)) {
            set_user_info(id, "model", MODEL_TERM);
            return FMRES_SUPERCEDE;
        }
        if (role == ROLE_HERO && !equal(value, MODEL_HERO)) {
            set_user_info(id, "model", MODEL_HERO);
            return FMRES_SUPERCEDE;
        }
    }
    return FMRES_IGNORED;
}

public task_zombie_tick() {
    if (g_RoundEnded || (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D)) {
        remove_task(TASK_ZOMBIE_CD);
        return;
    }

    if (!g_OutbreakDone) {
        if (g_Countdown > 0) {
            server_print("[WEBHUD] CFMODE|%s|countdown|%d", g_ModeStr, g_Countdown);
            g_Countdown--;
            return;
        }
        trigger_outbreak();
        return;
    }

    if (g_SurviveLeft > 0) {
        g_SurviveLeft--;
        if (g_SurviveLeft == 0) {
            finish_zombie_round(2); // Humans survived!
            return;
        }
    }
    check_zombie_round_state();
}

get_xeno_hp() {
    if (g_Mode == MODE_NANO_D) return g_ZTermUpHp;
    new count = 0;
    for (new i = 1; i <= 32; i++) {
        if (!is_user_connected(i)) continue;
        new t = cf_get_team(i);
        if (t == 1 || t == 2) count++;
    }
    return (count >= 12) ? 7000 : ((g_ZTermHp >= 6000) ? g_ZTermHp : 6000);
}

get_zombie_evo_hp(lvl) {
    if (g_Mode == MODE_NANO_D) return g_ZZombieHp;
    if (lvl >= 3) return 6000;
    if (lvl == 2) return 4000;
    return 2500;
}

Float:get_zombie_speed(role, lvl) {
    if (role == ROLE_TERMINATOR) return 285.0;
    if (g_Mode == MODE_TERMINATOR) {
        if (lvl >= 3) return 286.0;
        if (lvl == 2) return 279.0;
    }
    return 272.0;
}

award_zombie_evo(id, xp) {
    if (g_Mode != MODE_TERMINATOR || !g_OutbreakDone || g_RoundEnded) return;
    if (id < 1 || id > 32 || !is_user_alive(id)) return;
    if (pev(id, pev_iuser3) != ROLE_ZOMBIE) return;
    if (g_ZLevel[id] < 1) g_ZLevel[id] = 1;
    if (g_ZLevel[id] >= 3) return;

    g_ZEvoXp[id] += xp;
    while (g_ZEvoXp[id] >= 100 && g_ZLevel[id] < 3) {
        g_ZEvoXp[id] -= 100;
        g_ZLevel[id]++;
        new newMax = get_zombie_evo_hp(g_ZLevel[id]);
        g_ZMaxHp[id] = newMax;
        new curHp = get_user_health(id);
        new bonus = (g_ZLevel[id] == 2) ? 1500 : 2000;
        new nh = curHp + bonus;
        if (nh > newMax) nh = newMax;
        set_user_health(id, nh);
        set_user_maxspeed(id, get_zombie_speed(ROLE_ZOMBIE, g_ZLevel[id]));
        if (!is_user_bot(id)) server_print("[WEBHUD] HP|%d|%d", id, nh);
        new zname[32];
        get_user_name(id, zname, charsmax(zname));
        replace_all(zname, charsmax(zname), "|", "/");
        server_print("[WEBHUD] CFMODE|%s|zevo|%s|%d", g_ModeStr, zname, g_ZLevel[id]);
    }
}

trigger_outbreak() {
    g_OutbreakDone = true;
    new candidates[32], count = 0;
    for (new i = 1; i <= 32; i++) {
        if (is_user_alive(i)) candidates[count++] = i;
    }
    if (count < 2) return;

    new numZ = (count >= 8) ? 2 : 1;
    // Uniform random selection across both bots and real players
    new rIdx = random(count);
    new pickedTerm = candidates[rIdx];
    candidates[rIdx] = candidates[--count];

    new termHp = get_xeno_hp();
    infect_player(pickedTerm, 0, true, termHp);

    if (numZ > 1 && count > 0) {
        new z2 = candidates[random(count)];
        infect_player(z2, 0, false, get_zombie_evo_hp(1));
    }

    server_print("[WEBHUD] CFMODE|%s|outbreak|%d", g_ModeStr, numZ);
    server_print("[WEBHUD] RTIME|0|%d", g_SurviveLeft);
    remove_task(TASK_SUPPLY);
    remove_task(TASK_SUPPLY + 1);
    set_task(6.0, "task_supply_drop", TASK_SUPPLY + 1);
    set_task(22.0, "task_supply_drop", TASK_SUPPLY, _, _, "b");
    check_zombie_round_state();
}

apply_zombie_stats(id, bool:isTerm, hp) {
    if (!is_user_alive(id)) return;
    cf_set_team(id, 1);
    set_pev(id, pev_iuser3, isTerm ? ROLE_TERMINATOR : ROLE_ZOMBIE);
    if (!isTerm && g_ZLevel[id] < 1) g_ZLevel[id] = 1;
    g_ZMaxHp[id] = hp;
    g_LastHurtAt[id] = get_gametime();
    g_SkillEndAt[id] = 0.0;
    g_SkillReadyAt[id] = get_gametime() + 1.5;

    strip_user_weapons(id);
    give_item(id, "weapon_knife");
    engclient_cmd(id, "weapon_knife");
    set_pev(id, pev_viewmodel2, isTerm ? VIEW_TERM_CLAW : VIEW_NANO_CLAW);
    set_pev(id, pev_weaponmodel2, "");
    set_user_info(id, "model", isTerm ? MODEL_TERM : MODEL_ZOMBIE);
    set_user_health(id, hp);
    new ap = isTerm ? 500 : 300;
    set_user_armor(id, ap);
    set_user_maxspeed(id, get_zombie_speed(isTerm ? ROLE_TERMINATOR : ROLE_ZOMBIE, g_ZLevel[id]));
    set_user_gravity(id, 0.80);
    set_user_rendering(id, kRenderFxGlowShell, isTerm ? 220 : 120, isTerm ? 35 : 180, 35, kRenderNormal, 14);
    if (!is_user_bot(id)) {
        server_print("[WEBHUD] HP|%d|%d", id, hp);
        server_print("[WEBHUD] AP|%d|%d", id, ap);
        new kind[16];
        copy(kind, charsmax(kind), (isTerm && g_Mode == MODE_TERMINATOR) ? "XENO_SHIELD" : "ZOM");
        server_print("[WEBHUD] ZSKILL|%d|ready|0|%s", id, kind);
        if (isTerm && g_Mode == MODE_TERMINATOR) {
            server_print("[WEBHUD] CFWPN|%d|Xeno|Xeno (Terminator)|3", id);
        }
    }
}

infect_player(victim, attacker, bool:isTerm, hp) {
    if (!is_user_alive(victim)) return;
    g_ZLevel[victim] = 1;
    g_ZEvoXp[victim] = 0;
    apply_zombie_stats(victim, isTerm, hp);
    emit_sound(victim, CHAN_VOICE, isTerm ? SND_TERM_APPEAR : SND_NANO_APPEAR, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);

    if (attacker >= 1 && attacker <= 32 && is_user_connected(attacker)) {
        new Float:fr = Float:pev(attacker, pev_frags) + 1.0;
        set_pev(attacker, pev_frags, fr);
        award_zombie_evo(attacker, 100);
        if (g_msgDeathMsg > 0) {
            message_begin(MSG_ALL, g_msgDeathMsg);
            write_byte(attacker);
            write_byte(victim);
            write_byte(0);
            write_string("knife");
            message_end();
        }
        new aname[32], vname[32];
        get_user_name(attacker, aname, charsmax(aname));
        get_user_name(victim, vname, charsmax(vname));
        server_print("[WEBHUD] CFMODE|%s|infect|%s|%s", g_ModeStr, aname, vname);
    } else {
        new vname[32];
        get_user_name(victim, vname, charsmax(vname));
        replace_all(vname, charsmax(vname), "|", "/");
        if (isTerm) {
            server_print("[WEBHUD] CFMODE|%s|mother|%s|%d", g_ModeStr, vname, victim);
        } else {
            server_print("[WEBHUD] CFMODE|%s|infect|Dịch Bệnh|%s", g_ModeStr, vname);
        }
    }
}

public on_player_prethink(id) {
    if (!g_OutbreakDone || g_RoundEnded) return HAM_IGNORED;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return HAM_IGNORED;
    if (!is_user_alive(id)) return HAM_IGNORED;

    new role = pev(id, pev_iuser3);
    if (role == ROLE_ZOMBIE || role == ROLE_TERMINATOR) {
        new Float:now = get_gametime();
        new bool:isXenoShield = (g_Mode == MODE_TERMINATOR && role == ROLE_TERMINATOR);
        if (g_SkillEndAt[id] > 0.0) {
            if (now < g_SkillEndAt[id]) {
                new Float:spd = get_zombie_speed(role, g_ZLevel[id]);
                if (!isXenoShield) spd *= g_ZSkillMulti;
                set_user_maxspeed(id, spd);
            } else {
                g_SkillEndAt[id] = 0.0;
                set_user_maxspeed(id, get_zombie_speed(role, g_ZLevel[id]));
                set_user_rendering(id, kRenderFxGlowShell, role == ROLE_TERMINATOR ? 220 : 120, role == ROLE_TERMINATOR ? 35 : 180, 35, kRenderNormal, 14);
                if (!is_user_bot(id)) {
                    new rem = floatround(g_SkillReadyAt[id] - now, floatround_ceil);
                    if (rem < 1) rem = 1;
                    server_print("[WEBHUD] ZSKILL|%d|cooldown|%d|%s", id, rem, isXenoShield ? "XENO_SHIELD" : "ZOM");
                }
            }
        }
        return HAM_IGNORED;
    }

    if (!g_HeroUnlocked || is_user_bot(id) || role != ROLE_HUMAN) return HAM_IGNORED;
    new btn = pev(id, pev_button);
    new old = pev(id, pev_oldbuttons);
    if ((btn & IN_USE) && !(old & IN_USE)) {
        try_become_hero(id);
    }
    return HAM_IGNORED;
}

public cmd_drop_or_skill(id) {
    if ((g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) && is_user_alive(id)) {
        new role = pev(id, pev_iuser3);
        if (role == ROLE_ZOMBIE || role == ROLE_TERMINATOR) {
            activate_zombie_skill(id);
            return PLUGIN_HANDLED;
        }
    }
    return PLUGIN_CONTINUE;
}

public cmd_zombie_skill(id) {
    if ((g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) && is_user_alive(id)) {
        new role = pev(id, pev_iuser3);
        if (role == ROLE_ZOMBIE || role == ROLE_TERMINATOR) {
            activate_zombie_skill(id);
        }
    }
    return PLUGIN_HANDLED;
}

activate_zombie_skill(id) {
    if (!g_OutbreakDone || g_RoundEnded || !is_user_alive(id)) return;
    new role = pev(id, pev_iuser3);
    if (role != ROLE_ZOMBIE && role != ROLE_TERMINATOR) return;

    new bool:isXenoShield = (g_Mode == MODE_TERMINATOR && role == ROLE_TERMINATOR);
    new Float:now = get_gametime();
    if (now < g_SkillEndAt[id]) return;
    if (now < g_SkillReadyAt[id]) {
        if (!is_user_bot(id)) {
            server_print("[WEBHUD] ZSKILL|%d|cooldown|%d|%s", id, floatround(g_SkillReadyAt[id] - now, floatround_ceil), isXenoShield ? "XENO_SHIELD" : "ZOM");
        }
        return;
    }

    if (isXenoShield) {
        // Bulletproof Shield: 3s damage & knockback reduction + 1,500 HP AoE heal for Xeno & nearby Zombies
        g_SkillEndAt[id] = now + 3.0;
        g_SkillReadyAt[id] = now + 3.0 + 12.0;
        set_user_rendering(id, kRenderFxGlowShell, 45, 200, 255, kRenderNormal, 26);
        emit_sound(id, CHAN_VOICE, SND_TERM_SKILL, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);

        new Float:xOrg[3];
        pev(id, pev_origin, xOrg);
        for (new z = 1; z <= 32; z++) {
            if (!is_user_alive(z)) continue;
            new zr = pev(z, pev_iuser3);
            if (zr != ROLE_ZOMBIE && zr != ROLE_TERMINATOR) continue;
            if (z != id) {
                new Float:zOrg[3];
                pev(z, pev_origin, zOrg);
                if (get_distance_f(xOrg, zOrg) > 360.0) continue;
            }
            new maxHp = (g_ZMaxHp[z] > 0) ? g_ZMaxHp[z] : ((zr == ROLE_TERMINATOR) ? get_xeno_hp() : get_zombie_evo_hp(g_ZLevel[z]));
            new curHp = get_user_health(z);
            new nh = curHp + 1500;
            if (nh > maxHp) nh = maxHp;
            if (nh > curHp) {
                set_user_health(z, nh);
                if (!is_user_bot(z)) server_print("[WEBHUD] HP|%d|%d", z, nh);
            }
        }
        new xname[32];
        get_user_name(id, xname, charsmax(xname));
        replace_all(xname, charsmax(xname), "|", "/");
        server_print("[WEBHUD] CFMODE|%s|xeno_shield|%s", g_ModeStr, xname);
        if (!is_user_bot(id)) {
            server_print("[WEBHUD] ZSKILL|%d|active|3|XENO_SHIELD", id);
        }
        return;
    }

    new hp = get_user_health(id);
    if (hp <= g_ZSkillLoss + 200) {
        if (!is_user_bot(id)) server_print("[WEBHUD] ZSKILL|%d|lowhp|%d|ZOM", id, hp);
        return;
    }

    new nextHp = hp - g_ZSkillLoss;
    set_user_health(id, nextHp);
    g_SkillEndAt[id] = now + g_ZSkillTime;
    g_SkillReadyAt[id] = now + g_ZSkillTime + g_ZSkillWait;

    new Float:spd = get_zombie_speed(role, g_ZLevel[id]) * g_ZSkillMulti;
    set_user_maxspeed(id, spd);
    set_user_rendering(id, kRenderFxGlowShell, 255, role == ROLE_TERMINATOR ? 90 : 40, 20, kRenderNormal, 28);
    emit_sound(id, CHAN_VOICE, (role == ROLE_TERMINATOR) ? SND_TERM_SKILL : SND_ZOM_SKILL, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);

    if (!is_user_bot(id)) {
        server_print("[WEBHUD] HP|%d|%d", id, nextHp);
        server_print("[WEBHUD] ZSKILL|%d|active|%d|%s", id, floatround(g_ZSkillTime), role == ROLE_TERMINATOR ? "TERM" : "ZOM");
    }
}

public task_zombie_regen() {
    if (!g_OutbreakDone || g_RoundEnded) return;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return;
    new Float:now = get_gametime();

    for (new i = 1; i <= 32; i++) {
        if (!is_user_alive(i)) continue;
        new role = pev(i, pev_iuser3);
        if (role != ROLE_ZOMBIE && role != ROLE_TERMINATOR) continue;
        if (now - g_LastHurtAt[i] < g_ZRecoverWait) continue;

        new Float:vel[3];
        pev(i, pev_velocity, vel);
        new Float:spd = floatsqroot(vel[0]*vel[0] + vel[1]*vel[1]);
        if (spd > 45.0) continue;

        new maxHp = g_ZMaxHp[i] > 0 ? g_ZMaxHp[i] : g_ZZombieHp;
        new curHp = get_user_health(i);
        if (curHp < maxHp) {
            new add = (g_Mode == MODE_TERMINATOR)
                ? 1000
                : floatround(float(maxHp) * (g_ZRecoverPer / 100.0));
            if (add < 50) add = 50;
            new nh = curHp + add;
            if (nh > maxHp) nh = maxHp;
            set_user_health(i, nh);
            if (!is_user_bot(i)) server_print("[WEBHUD] HP|%d|%d", i, nh);
        }
    }
}

public task_zombie_lowhp_blink() {
    if (!g_OutbreakDone || g_RoundEnded) return;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return;
    new Float:now = get_gametime();
    g_ZLowBlinkState = !g_ZLowBlinkState;

    for (new i = 1; i <= 32; i++) {
        if (!is_user_alive(i)) {
            g_ZWasLowGlow[i] = false;
            continue;
        }
        new role = pev(i, pev_iuser3);
        if (role != ROLE_ZOMBIE && role != ROLE_TERMINATOR) {
            g_ZWasLowGlow[i] = false;
            continue;
        }
        if (now < g_SkillEndAt[i]) {
            g_ZWasLowGlow[i] = false;
            continue;
        }
        new maxHp = (g_ZMaxHp[i] > 0) ? g_ZMaxHp[i] : ((role == ROLE_TERMINATOR) ? get_xeno_hp() : get_zombie_evo_hp(g_ZLevel[i]));
        new lowThresh = max(1000, (maxHp * 30) / 100);
        if (lowThresh >= maxHp) lowThresh = maxHp / 2;
        new curHp = get_user_health(i);
        if (curHp > 0 && curHp <= lowThresh) {
            g_ZWasLowGlow[i] = true;
            if (g_ZLowBlinkState) {
                set_user_rendering(i, kRenderFxGlowShell, 255, 15, 15, kRenderNormal, 32);
            } else {
                set_user_rendering(i, kRenderFxNone, 0, 0, 0, kRenderNormal, 0);
            }
        } else if (g_ZWasLowGlow[i]) {
            g_ZWasLowGlow[i] = false;
            set_user_rendering(i, kRenderFxGlowShell, role == ROLE_TERMINATOR ? 220 : 120, role == ROLE_TERMINATOR ? 35 : 180, 35, kRenderNormal, 14);
        }
    }
}

public cmd_become_hero(id) {
    if (g_OutbreakDone && !g_RoundEnded && g_HeroUnlocked && is_user_alive(id) && pev(id, pev_iuser3) == ROLE_HUMAN) {
        try_become_hero(id);
    }
    return PLUGIN_HANDLED;
}

try_become_hero(id) {
    new total = 0, zombies = 0, humans = 0, heroes = 0, heroMax = 1, infectPct = 0;
    compute_zombie_metrics(total, zombies, humans, heroes, heroMax, infectPct);
    if (g_HeroUnlocked && heroes < heroMax && pev(id, pev_iuser3) == ROLE_HUMAN) {
        promote_to_hero(id);
        check_zombie_round_state();
    }
}

public task_zsense_update() {
    if (!g_OutbreakDone || g_RoundEnded) return;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return;

    for (new t = 1; t <= 32; t++) {
        if (!is_user_connected(t) || is_user_bot(t) || !is_user_alive(t)) continue;
        if (pev(t, pev_iuser3) != ROLE_TERMINATOR) continue;

        new Float:org[3], Float:vofs[3], Float:ang[3];
        pev(t, pev_origin, org);
        pev(t, pev_view_ofs, vofs);
        pev(t, pev_v_angle, ang);
        new Float:ex = org[0] + vofs[0];
        new Float:ey = org[1] + vofs[1];
        new Float:ez = org[2] + vofs[2];

        new buf[512], pos = 0;
        pos += formatex(buf[pos], charsmax(buf) - pos, "[WEBHUD] ZSENSE|%d|%.1f,%.1f|%.1f,%.1f,%.1f|", t, ang[0], ang[1], ex, ey, ez);

        new nTgt = 0;
        for (new h = 1; h <= 32 && pos < charsmax(buf) - 64; h++) {
            if (!is_user_alive(h) || cf_get_team(h) != 2) continue;
            new hr = pev(h, pev_iuser3);
            if (hr != ROLE_HUMAN && hr != ROLE_HERO) continue;
            new Float:ho[3];
            pev(h, pev_origin, ho);
            new hname[24];
            get_user_name(h, hname, charsmax(hname));
            replace_all(hname, charsmax(hname), "|", "/");
            replace_all(hname, charsmax(hname), ";", " ");
            replace_all(hname, charsmax(hname), ":", " ");
            pos += formatex(buf[pos], charsmax(buf) - pos, "%s%d:%d:%.0f,%.0f,%.0f:%s",
                nTgt > 0 ? ";" : "", h, hr == ROLE_HERO ? 1 : 0, ho[0], ho[1], ho[2], hname);
            nTgt++;
        }
        server_print("%s", buf);
    }
}

promote_to_hero(id) {
    if (!is_user_alive(id)) return;
    set_pev(id, pev_iuser3, ROLE_HERO);
    set_user_info(id, "model", MODEL_HERO);
    new hHp = (g_Mode == MODE_TERMINATOR) ? 7000 : ((g_ZHeroHp > 4500) ? 4500 : g_ZHeroHp);
    strip_user_weapons(id);
    give_item(id, "weapon_knife");
    engclient_cmd(id, "weapon_knife");
    set_pev(id, pev_viewmodel2, VIEW_HERO_KUKRI);
    set_pev(id, pev_weaponmodel2, WORLD_HERO_KUKRI);
    set_user_health(id, hHp);
    set_user_armor(id, 250);
    set_user_maxspeed(id, 275.0);
    set_user_rendering(id, kRenderFxGlowShell, 60, 155, 255, kRenderNormal, 16);
    if (!is_user_bot(id)) {
        server_print("[WEBHUD] HP|%d|%d", id, hHp);
        server_print("[WEBHUD] AP|%d|250", id);
        server_print("[WEBHUD] CFWPN|%d|DualKukri|Commando - Dual Kukri|3", id);
    }

    new hname[32];
    get_user_name(id, hname, charsmax(hname));
    server_print("[WEBHUD] CFMODE|%s|hero|%s", g_ModeStr, hname);
}

public on_player_damage_pre(victim, inflictor, attacker, Float:damage, damagebits) {
    if (victim < 1 || victim > 32 || !is_user_alive(victim)) return HAM_IGNORED;
    if (attacker < 1 || attacker > 32 || attacker == victim || !is_user_alive(attacker)) return HAM_IGNORED;

    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return HAM_IGNORED;
    if (!g_OutbreakDone) return HAM_SUPERCEDE; // No team damage before outbreak

    new Float:now = get_gametime();
    g_LastHurtAt[victim] = now;

    new aRole = pev(attacker, pev_iuser3);
    new vRole = pev(victim, pev_iuser3);
    new aIsZ = (aRole == ROLE_ZOMBIE || aRole == ROLE_TERMINATOR);
    new vIsZ = (vRole == ROLE_ZOMBIE || vRole == ROLE_TERMINATOR);

    if (aIsZ && !vIsZ) {
        // Zombie / Xeno attacking Human or Hero
        if (vRole == ROLE_HERO) {
            new Float:hdmg;
            if (g_Mode == MODE_TERMINATOR && aRole == ROLE_TERMINATOR) {
                if (g_XenoDirectDmg) {
                    hdmg = damage;
                } else {
                    new bool:isHeavy = ((pev(attacker, pev_button) & IN_ATTACK2) != 0) || damage >= 30.0;
                    if (isHeavy && (now - g_XenoSwingStamp[attacker] <= 0.12)) {
                        return HAM_SUPERCEDE;
                    }
                    hdmg = isHeavy ? 3000.0 : 2000.0;
                }
            } else {
                hdmg = (aRole == ROLE_TERMINATOR)
                    ? ((damage >= 30.0) ? 1200.0 : 750.0)
                    : ((damage >= 30.0) ? 700.0 : 400.0);
            }
            SetHamParamFloat(4, hdmg);
            if (!is_user_bot(victim)) {
                server_print("[WEBHUD] HP|%d|%d", victim, max(0, get_user_health(victim) - floatround(hdmg)));
            }
            return HAM_HANDLED;
        }
        // AC armor absorbs 1 scratch; otherwise immediate CF infection!
        new ap = get_user_armor(victim);
        if (ap >= 50) {
            set_user_armor(victim, 0);
            if (!is_user_bot(victim)) server_print("[WEBHUD] AP|%d|0", victim);
            SetHamParamFloat(4, 15.0);
            return HAM_HANDLED;
        }
        infect_player(victim, attacker, false, get_zombie_evo_hp(1));
        check_zombie_round_state();
        return HAM_SUPERCEDE;
    }

    if (!aIsZ && vIsZ) {
        // Human/Hero shooting Zombie: gentle config-driven knockback + Hero balance
        new Float:wKb = Float:pev(attacker, pev_fuser4);
        if (wKb <= 0.0) wKb = 0.5;
        new Float:kbScale = get_pcvar_float(g_CvarKbScale);
        if (kbScale < 0.0) kbScale = 0.0;
        new Float:kb = wKb * g_ZBearKb * kbScale;
        if (aRole == ROLE_HERO) kb *= 1.8;
        if (g_Mode == MODE_TERMINATOR && vRole == ROLE_TERMINATOR && now < g_SkillEndAt[victim]) {
            kb *= 0.15; // Xeno Bulletproof Shield strongly resists knockback
        } else if (now < g_SkillEndAt[victim]) {
            kb *= 0.4;
        }
        if (kb > 45.0) kb = 45.0;

        if (kb > 1.0) {
            new Float:aOrg[3], Float:vOrg[3], Float:dir[3], Float:vel[3];
            pev(attacker, pev_origin, aOrg);
            pev(victim, pev_origin, vOrg);
            for (new k = 0; k < 2; k++) dir[k] = vOrg[k] - aOrg[k];
            new Float:len = floatsqroot(dir[0]*dir[0] + dir[1]*dir[1]);
            if (len > 1.0) {
                pev(victim, pev_velocity, vel);
                vel[0] += (dir[0] / len) * kb;
                vel[1] += (dir[1] / len) * kb;
                set_pev(victim, pev_velocity, vel);
            }
        }

        new Float:finalDmg = damage;
        if (aRole == ROLE_HERO) {
            // Commando Dual Kukri damage: 900 light slash, 2200 heavy stab (can permanently kill zombies)
            finalDmg = (damage >= 30.0) ? 2200.0 : 900.0;
        }
        if (vRole == ROLE_TERMINATOR && now < g_SkillEndAt[victim]) {
            // Bulletproof Shield reduces incoming damage for 3 seconds
            finalDmg *= (g_Mode == MODE_TERMINATOR) ? 0.40 : 0.60;
        }
        if (g_Mode == MODE_TERMINATOR && vRole == ROLE_ZOMBIE && finalDmg >= 60.0) {
            new evoGain = floatround(finalDmg / 45.0);
            if (evoGain > 0) award_zombie_evo(victim, evoGain);
        }

        if (finalDmg != damage) SetHamParamFloat(4, finalDmg);
        if (!is_user_bot(victim)) {
            server_print("[WEBHUD] HP|%d|%d", victim, max(0, get_user_health(victim) - floatround(finalDmg)));
        }
        return (finalDmg != damage) ? HAM_HANDLED : HAM_IGNORED;
    }
    return HAM_IGNORED;
}

public on_player_killed_post(victim, attacker, shouldgib) {
    if (victim < 1 || victim > 32) return HAM_IGNORED;

    if (g_Mode == MODE_TD && !g_TdEnded) {
        if (attacker >= 1 && attacker <= 32 && attacker != victim) {
            new at = cf_get_team(attacker);
            new vt = cf_get_team(victim);
            if ((at == 1 || at == 2) && at != vt) {
                g_TdKills[at]++;
                server_print("[WEBHUD] TSCORE|TERRORIST|%d", g_TdKills[1]);
                server_print("[WEBHUD] TSCORE|CT|%d", g_TdKills[2]);
                if (get_pcvar_num(g_CvarTdTime) <= 0) {
                    new goal = get_pcvar_num(g_CvarTdGoal);
                    if (goal < 5) goal = 40;
                    if (g_TdKills[at] >= goal) {
                        g_TdEnded = true;
                        g_MatchEnded = true;
                        server_print("[WEBHUD] CFMODE|td|win|%s", at == 1 ? "BL" : "GR");
                        server_print("[WEBHUD] CFMODE|td|matchend|%s|%d|%d", at == 1 ? "BL" : "GR", g_TdKills[1], g_TdKills[2]);
                        set_task(14.0, "task_td_reset", TASK_END_ROUND);
                    }
                }
            }
        }
        return HAM_IGNORED;
    }

    if (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D) {
        if (!g_OutbreakDone || g_RoundEnded) return HAM_IGNORED;
        new vRole = pev(victim, pev_iuser3);
        if (vRole == ROLE_ZOMBIE || vRole == ROLE_TERMINATOR) {
            new bool:perm = false;
            if (attacker >= 1 && attacker <= 32 && is_user_connected(attacker)) {
                if (get_user_weapon(attacker) == CSW_KNIFE) {
                    perm = true;
                }
            }
            if (perm) {
                g_PermDead[victim] = true;
                emit_sound(victim, CHAN_VOICE, (vRole == ROLE_TERMINATOR) ? SND_TERM_DIE : SND_NANO_DIE, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
                new vname[32];
                get_user_name(victim, vname, charsmax(vname));
                server_print("[WEBHUD] CFMODE|%s|permkill|%s", g_ModeStr, vname);
            } else {
                new vname[32];
                get_user_name(victim, vname, charsmax(vname));
                if (!is_user_bot(victim)) server_print("[WEBHUD] CFMODE|%s|zrespawn|%s", g_ModeStr, vname);
                remove_task(TASK_ZOMBIE_RES + victim);
                set_task(4.0, "task_respawn_zombie", TASK_ZOMBIE_RES + victim);
            }
        }
        check_zombie_round_state();
    }
    return HAM_IGNORED;
}

public task_respawn_zombie(taskId) {
    new id = taskId - TASK_ZOMBIE_RES;
    if (g_RoundEnded || !is_user_connected(id) || g_PermDead[id] || is_user_alive(id)) return;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return;
    cf_set_team(id, 1);
    set_pev(id, pev_iuser1, 0);
    set_pev(id, pev_iuser2, 0);
    set_pev(id, pev_deadflag, DEAD_RESPAWNABLE);
    ExecuteHamB(Ham_CS_RoundRespawn, id);
    if (!is_user_alive(id)) {
        set_task(0.4, "task_respawn_zombie", TASK_ZOMBIE_RES + id);
    }
}

collect_spawn_points() {
    g_SpawnCount = 0;
    new ent = -1;
    while (g_SpawnCount < MAX_SPAWN_PTS && (ent = engfunc(EngFunc_FindEntityByString, ent, "classname", "info_player_start")) > 0) {
        pev(ent, pev_origin, g_SpawnPts[g_SpawnCount]);
        g_SpawnCount++;
    }
    ent = -1;
    while (g_SpawnCount < MAX_SPAWN_PTS && (ent = engfunc(EngFunc_FindEntityByString, ent, "classname", "info_player_deathmatch")) > 0) {
        pev(ent, pev_origin, g_SpawnPts[g_SpawnCount]);
        g_SpawnCount++;
    }
}

clear_supply_boxes() {
    new ent = -1;
    while ((ent = engfunc(EngFunc_FindEntityByString, ent, "classname", "cf_supply_box")) > 0) {
        engfunc(EngFunc_RemoveEntity, ent);
    }
}

count_supply_boxes() {
    new c = 0, ent = -1;
    while ((ent = engfunc(EngFunc_FindEntityByString, ent, "classname", "cf_supply_box")) > 0) {
        c++;
    }
    return c;
}

public task_supply_drop() {
    if (!g_OutbreakDone || g_RoundEnded || g_SpawnCount <= 0) return;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return;
    new cur = count_supply_boxes();
    if (cur >= 4) return;
    new toSpawn = (4 - cur >= 2) ? 2 : 1;
    new spawned = 0;
    for (new k = 0; k < toSpawn; k++) {
        new idx = random(g_SpawnCount);
        new Float:pos[3];
        pos[0] = g_SpawnPts[idx][0] + random_float(-36.0, 36.0);
        pos[1] = g_SpawnPts[idx][1] + random_float(-36.0, 36.0);
        pos[2] = g_SpawnPts[idx][2] + 16.0;
        new ent = engfunc(EngFunc_CreateNamedEntity, engfunc(EngFunc_AllocString, "info_target"));
        if (ent > 0) {
            set_pev(ent, pev_classname, "cf_supply_box");
            engfunc(EngFunc_SetModel, ent, MODEL_SUPPLYBOX);
            engfunc(EngFunc_SetSize, ent, Float:{-20.0, -20.0, 0.0}, Float:{20.0, 20.0, 36.0});
            engfunc(EngFunc_SetOrigin, ent, pos);
            set_pev(ent, pev_solid, SOLID_TRIGGER);
            set_pev(ent, pev_movetype, MOVETYPE_TOSS);
            engfunc(EngFunc_DropToFloor, ent);
            set_pev(ent, pev_renderfx, kRenderFxGlowShell);
            set_pev(ent, pev_rendercolor, Float:{255.0, 205.0, 45.0});
            set_pev(ent, pev_rendermode, kRenderNormal);
            set_pev(ent, pev_renderamt, 18.0);
            spawned++;
        }
    }
    if (spawned > 0) {
        server_print("[WEBHUD] CFMODE|%s|supply_drop|%d", g_ModeStr, spawned);
    }
}

public on_supply_touch(ent, id) {
    if (!pev_valid(ent) || id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;
    static cls[24];
    pev(ent, pev_classname, cls, charsmax(cls));
    if (!equal(cls, "cf_supply_box")) return HAM_IGNORED;
    if (cf_get_team(id) != 2) return HAM_IGNORED; // Humans & Hero only

    new role = pev(id, pev_iuser3);
    if (role == ROLE_ZOMBIE || role == ROLE_TERMINATOR) return HAM_IGNORED;

    if (role == ROLE_HERO) {
        new hMax = (g_Mode == MODE_NANO_D) ? (g_ZHeroHp + 650) : g_ZHeroHp;
        new nh = min(hMax, get_user_health(id) + 700);
        set_user_health(id, nh);
        set_user_armor(id, 250);
        if (!is_user_bot(id)) {
            server_print("[WEBHUD] HP|%d|%d", id, nh);
            server_print("[WEBHUD] AP|%d|250", id);
        }
    } else {
        new nh = min(100, get_user_health(id) + 50);
        set_user_health(id, nh);
        set_user_armor(id, 100);
        // Refill all carried weapons to max reserve ammo + give HE grenade
        new wpns[32], num = 0;
        get_user_weapons(id, wpns, num);
        for (new i = 0; i < num; i++) {
            new w = wpns[i];
            if (w == CSW_KNIFE || w == CSW_C4 || w == CSW_HEGRENADE || w == CSW_FLASHBANG || w == CSW_SMOKEGRENADE) continue;
            new isPistol = (w == CSW_DEAGLE || w == CSW_USP || w == CSW_GLOCK18 || w == CSW_P228 || w == CSW_ELITE || w == CSW_FIVESEVEN);
            cs_set_user_bpammo(id, w, isPistol ? 140 : 240);
        }
        if (!user_has_weapon(id, CSW_HEGRENADE)) give_item(id, "weapon_hegrenade");
        if (!is_user_bot(id)) {
            server_print("[WEBHUD] HP|%d|%d", id, nh);
            server_print("[WEBHUD] AP|%d|100", id);
        }
    }

    new pname[32];
    get_user_name(id, pname, charsmax(pname));
    replace_all(pname, charsmax(pname), "|", "/");
    server_print("[WEBHUD] CFMODE|%s|supply_pick|%s", g_ModeStr, pname);
    engfunc(EngFunc_RemoveEntity, ent);
    return HAM_SUPERCEDE;
}

public task_zombie_bot_ai() {
    if (!g_OutbreakDone || g_RoundEnded) return;
    if (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D) return;
    new Float:now = get_gametime();

    for (new bot = 1; bot <= 32; bot++) {
        if (!is_user_alive(bot) || !is_user_bot(bot)) continue;
        new bRole = pev(bot, pev_iuser3);
        if (bRole != ROLE_ZOMBIE && bRole != ROLE_TERMINATOR) continue;

        new Float:bOrg[3];
        pev(bot, pev_origin, bOrg);

        new best = 0;
        new Float:bestDist = 99999.0;
        new Float:bestOrg[3];
        for (new h = 1; h <= 32; h++) {
            if (!is_user_alive(h) || cf_get_team(h) != 2) continue;
            new Float:hOrg[3];
            pev(h, pev_origin, hOrg);
            new Float:d = get_distance_f(bOrg, hOrg);
            if (d < bestDist) {
                bestDist = d;
                best = h;
                bestOrg[0] = hOrg[0]; bestOrg[1] = hOrg[1]; bestOrg[2] = hOrg[2];
            }
        }
        if (!best) continue;

        // Auto-trigger Xeno Bulletproof Shield or Zombie Rage when rushing nearby Humans
        if (now >= g_SkillReadyAt[bot] && bestDist < 650.0) {
            if (g_Mode == MODE_TERMINATOR && bRole == ROLE_TERMINATOR) {
                new maxXHp = (g_ZMaxHp[bot] > 0) ? g_ZMaxHp[bot] : 6000;
                if (get_user_health(bot) < maxXHp - 600 || bestDist < 260.0) {
                    activate_zombie_skill(bot);
                }
            } else if (get_user_health(bot) > g_ZSkillLoss + 300) {
                activate_zombie_skill(bot);
            }
        }

        new Float:dx = bestOrg[0] - bOrg[0];
        new Float:dy = bestOrg[1] - bOrg[1];
        new Float:dz = bestOrg[2] - bOrg[2];
        new Float:dist2D = floatsqroot(dx*dx + dy*dy);
        if (dist2D < 1.0) dist2D = 1.0;
        new Float:dirX = dx / dist2D;
        new Float:dirY = dy / dist2D;

        new Float:vel[3];
        pev(bot, pev_velocity, vel);
        new Float:spd2D = floatsqroot(vel[0]*vel[0] + vel[1]*vel[1]);
        new flags = pev(bot, pev_flags);

        // Climb / vault onto crates, bars, or ledges when target is higher or bot is blocked
        if ((flags & FL_ONGROUND) && now >= g_BotNextClimb[bot]) {
            if ((dz > 24.0 && bestDist < 620.0) || (spd2D < 110.0 && bestDist > 82.0)) {
                g_BotNextClimb[bot] = now + 0.75;
                vel[0] = dirX * 265.0;
                vel[1] = dirY * 265.0;
                vel[2] = (dz > 40.0) ? 355.0 : 310.0;
                set_pev(bot, pev_velocity, vel);
                set_pev(bot, pev_button, pev(bot, pev_button) | IN_JUMP | IN_DUCK);
            }
        }

        // Steer & face nearby Humans cleanly + force reliable infection slash
        if (bestDist < 520.0) {
            new Float:yaw = floatatan2(dy, dx, degrees);
            new Float:pitch = -floatatan2(dz, dist2D, degrees);
            new Float:ang[3];
            ang[0] = pitch; ang[1] = yaw; ang[2] = 0.0;
            set_pev(bot, pev_v_angle, ang);
            set_pev(bot, pev_angles, ang);
            if ((flags & FL_ONGROUND) && spd2D < 210.0) {
                new Float:chase = (now < g_SkillEndAt[bot]) ? 340.0 : 275.0;
                vel[0] = dirX * chase;
                vel[1] = dirY * chase;
                set_pev(bot, pev_velocity, vel);
            }
            if (bestDist <= 88.0) {
                set_pev(bot, pev_button, pev(bot, pev_button) | IN_ATTACK2);
                if (bestDist <= 70.0 && now >= g_BotNextSlash[bot] && (now - g_XenoSwingStamp[bot]) >= 0.45) {
                    g_BotNextSlash[bot] = now + 1.15;
                    bot_zombie_strike(bot, best);
                }
            }
        }
    }
}

bot_zombie_strike(attacker, victim) {
    if (!is_user_alive(attacker) || !is_user_alive(victim) || cf_get_team(victim) != 2) return;
    new aRole = pev(attacker, pev_iuser3);
    new vRole = pev(victim, pev_iuser3);
    g_LastHurtAt[victim] = get_gametime();

    if (vRole == ROLE_HERO) {
        new Float:hdmg;
        if (g_Mode == MODE_TERMINATOR && aRole == ROLE_TERMINATOR) {
            hdmg = 2000.0;
        } else {
            hdmg = (aRole == ROLE_TERMINATOR) ? 750.0 : 400.0;
        }
        g_XenoDirectDmg = true;
        ExecuteHamB(Ham_TakeDamage, victim, attacker, attacker, hdmg, DMG_SLASH);
        g_XenoDirectDmg = false;
        return;
    }
    new ap = get_user_armor(victim);
    if (ap >= 50) {
        set_user_armor(victim, 0);
        if (!is_user_bot(victim)) server_print("[WEBHUD] AP|%d|0", victim);
        ExecuteHamB(Ham_TakeDamage, victim, attacker, attacker, 15.0, DMG_SLASH);
        return;
    }
    infect_player(victim, attacker, false, get_zombie_evo_hp(1));
    check_zombie_round_state();
}

compute_zombie_metrics(&total, &zombies, &humans, &heroes, &heroMax, &infectPct) {
    total = 0; zombies = 0; humans = 0; heroes = 0;
    for (new i = 1; i <= 32; i++) {
        if (!is_user_connected(i)) continue;
        new t = cf_get_team(i);
        if (t != 1 && t != 2) continue;
        total++;
        new r = pev(i, pev_iuser3);
        if (r == ROLE_ZOMBIE || r == ROLE_TERMINATOR || t == 1) {
            if (is_user_alive(i) || !g_PermDead[i]) zombies++;
        } else if (is_user_alive(i) && t == 2) {
            humans++;
            if (r == ROLE_HERO) heroes++;
        }
    }
    heroMax = (total + 3) / 4;
    if (heroMax < 1) heroMax = 1;
    infectPct = (total > 0) ? ((zombies * 100) / total) : 0;
}

check_zombie_round_state() {
    if (!g_OutbreakDone || g_RoundEnded) return;
    new total = 0, zombies = 0, aliveHumans = 0, heroes = 0, heroMax = 1, infectPct = 0;
    compute_zombie_metrics(total, zombies, aliveHumans, heroes, heroMax, infectPct);

    new aliveZombies = 0, respawningZombies = 0;
    new lastBotHuman = 0, realHumanAlive = 0;
    for (new i = 1; i <= 32; i++) {
        if (!is_user_connected(i)) continue;
        new r = pev(i, pev_iuser3);
        if (r == ROLE_ZOMBIE || r == ROLE_TERMINATOR) {
            if (is_user_alive(i)) aliveZombies++;
            else if (!g_PermDead[i]) respawningZombies++;
        } else if (is_user_alive(i) && cf_get_team(i) == 2 && r == ROLE_HUMAN) {
            if (!is_user_bot(i)) realHumanAlive++;
            else lastBotHuman = i;
        }
    }

    if (aliveHumans == 0) {
        server_print("[WEBHUD] ZSTATS|%d|%d|%d|%d|%d|%d|%d", total, zombies, aliveHumans, heroes, heroMax, infectPct, g_HeroUnlocked ? 1 : 0);
        finish_zombie_round(1); // Zombies win!
        return;
    }
    if (aliveZombies == 0 && respawningZombies == 0) {
        server_print("[WEBHUD] ZSTATS|%d|%d|%d|%d|%d|%d|%d", total, zombies, aliveHumans, heroes, heroMax, infectPct, g_HeroUnlocked ? 1 : 0);
        finish_zombie_round(2); // Humans wiped all zombies!
        return;
    }

    new unlockPct = (g_Mode == MODE_NANO_D) ? 40 : 55;
    if (!g_HeroUnlocked && (infectPct >= unlockPct || aliveHumans <= heroMax)) {
        g_HeroUnlocked = true;
        g_HeroUnlockedAt = get_gametime();
        server_print("[WEBHUD] CFMODE|%s|hero_ready|%d", g_ModeStr, infectPct);
    }

    // If Hero unlocked and no real human is waiting to press E (or >= 3s elapsed with bot survivor), auto-promote a bot
    if (g_HeroUnlocked && heroes < heroMax && lastBotHuman > 0 && realHumanAlive == 0 && (get_gametime() - g_HeroUnlockedAt) >= 2.0) {
        promote_to_hero(lastBotHuman);
        compute_zombie_metrics(total, zombies, aliveHumans, heroes, heroMax, infectPct);
    }

    server_print("[WEBHUD] ZSTATS|%d|%d|%d|%d|%d|%d|%d", total, zombies, aliveHumans, heroes, heroMax, infectPct, g_HeroUnlocked ? 1 : 0);
}

finish_zombie_round(winTeam) {
    if (g_RoundEnded) return;
    g_RoundEnded = true;
    remove_task(TASK_ZOMBIE_CD);
    for (new i = 1; i <= 32; i++) remove_task(TASK_ZOMBIE_RES + i);
    g_MatchWins[winTeam]++;
    server_print("[WEBHUD] CFMODE|%s|win|%s", g_ModeStr, winTeam == 1 ? "ZOMBIE" : "HUMAN");
    server_print("[WEBHUD] CFMODE|%s|roundscore|%d|%d", g_ModeStr, g_MatchWins[1], g_MatchWins[2]);
    if (g_MatchWins[1] >= 2 || g_MatchWins[2] >= 2 || (g_MatchWins[1] + g_MatchWins[2]) >= 3) {
        g_MatchEnded = true;
        new mWin = (g_MatchWins[1] >= g_MatchWins[2]) ? 1 : 2;
        set_task(3.5, "task_zombie_match_end", TASK_END_ROUND + mWin);
    } else {
        set_task(3.5, "task_zombie_next_round", TASK_END_ROUND + winTeam);
    }
}

public task_zombie_match_end(taskId) {
    new mWin = taskId - TASK_END_ROUND;
    server_print("[WEBHUD] CFMODE|%s|matchend|%s|%d|%d", g_ModeStr, mWin == 1 ? "ZOMBIE" : "HUMAN", g_MatchWins[1], g_MatchWins[2]);
    set_task(14.0, "task_match_reset", TASK_END_ROUND + 98);
}

public task_match_reset() {
    remove_task(TASK_TD_TIME);
    g_MatchWins[1] = 0;
    g_MatchWins[2] = 0;
    g_MatchEnded = false;
    g_TdKills[1] = 0;
    g_TdKills[2] = 0;
    g_TdEnded = false;
    g_TdTimeLeft = get_pcvar_num(g_CvarTdTime);
    server_cmd("sv_restart 1");
}

public task_td_tick() {
    if (g_Mode != MODE_TD || g_TdEnded || g_MatchEnded) {
        remove_task(TASK_TD_TIME);
        return;
    }
    new tdSec = get_pcvar_num(g_CvarTdTime);
    if (tdSec <= 0) {
        remove_task(TASK_TD_TIME);
        return;
    }
    if (g_TdTimeLeft > 0) g_TdTimeLeft--;
    server_print("[WEBHUD] CFMODE|td|time|%d", g_TdTimeLeft);
    if (g_TdTimeLeft <= 0) {
        remove_task(TASK_TD_TIME);
        g_TdEnded = true;
        g_MatchEnded = true;
        new winStr[8];
        if (g_TdKills[1] > g_TdKills[2]) copy(winStr, charsmax(winStr), "BL");
        else if (g_TdKills[2] > g_TdKills[1]) copy(winStr, charsmax(winStr), "GR");
        else copy(winStr, charsmax(winStr), "DRAW");
        server_print("[WEBHUD] CFMODE|td|win|%s", winStr);
        server_print("[WEBHUD] CFMODE|td|matchend|%s|%d|%d", winStr, g_TdKills[1], g_TdKills[2]);
        set_task(14.0, "task_td_reset", TASK_END_ROUND);
    }
}

public on_t_round_win() {
    handle_bp_ghost_round_win(1);
}

public on_ct_round_win() {
    handle_bp_ghost_round_win(2);
}

handle_bp_ghost_round_win(winTeam) {
    if ((g_Mode != MODE_BP && g_Mode != MODE_GHOST) || g_MatchEnded) return;
    g_MatchWins[winTeam]++;
    server_print("[WEBHUD] CFMODE|%s|roundscore|%d|%d", g_ModeStr, g_MatchWins[1], g_MatchWins[2]);
    if (g_MatchWins[1] >= 3 || g_MatchWins[2] >= 3) {
        g_MatchEnded = true;
        new mWin = (g_MatchWins[1] >= g_MatchWins[2]) ? 1 : 2;
        server_print("[WEBHUD] CFMODE|%s|matchend|%s|%d|%d", g_ModeStr, mWin == 1 ? "BL" : "GR", g_MatchWins[1], g_MatchWins[2]);
        set_task(14.0, "task_match_reset", TASK_END_ROUND + 98);
    }
}

public task_zombie_next_round(taskId) {
    new winTeam = taskId - TASK_END_ROUND;
    set_cvar_string("mp_round_infinite", "0");
    if (winTeam == 2) {
        for (new i = 1; i <= 32; i++) {
            if (!is_user_connected(i)) continue;
            new r = pev(i, pev_iuser3);
            if (r == ROLE_ZOMBIE || r == ROLE_TERMINATOR) {
                g_PermDead[i] = true;
                if (is_user_alive(i)) user_silentkill(i);
            }
        }
        server_cmd("endround 2");
    } else {
        server_cmd("endround 1");
    }
    remove_task(TASK_END_ROUND + 99);
    set_task(4.5, "task_zombie_force_restart", TASK_END_ROUND + 99);
}

public task_zombie_force_restart() {
    if (g_RoundEnded && (g_Mode == MODE_TERMINATOR || g_Mode == MODE_NANO_D)) {
        server_cmd("endround");
        set_task(1.5, "task_zombie_hard_respawn", TASK_END_ROUND + 99);
    }
}

public task_zombie_hard_respawn() {
    if (!g_RoundEnded || (g_Mode != MODE_TERMINATOR && g_Mode != MODE_NANO_D)) return;
    // Fallback if ReGameDLL endround didn't start a new round automatically
    server_cmd("sv_restart 1");
}

public task_td_reset() {
    remove_task(TASK_TD_TIME);
    g_TdKills[1] = 0;
    g_TdKills[2] = 0;
    g_TdEnded = false;
    g_TdTimeLeft = get_pcvar_num(g_CvarTdTime);
    g_MatchWins[1] = 0;
    g_MatchWins[2] = 0;
    g_MatchEnded = false;
    server_cmd("sv_restart 1");
}

public bomb_planted(planter) {
    if (g_Mode != MODE_BP && g_Mode != MODE_GHOST) return;
    g_C4Planted = true;
    new timer = get_cvar_num("mp_c4timer");
    if (timer <= 0) timer = 40;
    server_print("[WEBHUD] CFMODE|%s|c4_planted|%d", g_ModeStr, timer);
}

public bomb_defused(defuser) {
    if (!g_C4Planted) return;
    g_C4Planted = false;
    server_print("[WEBHUD] CFMODE|%s|c4_defused|0", g_ModeStr);
}

public bomb_explode(planter, defuser) {
    if (!g_C4Planted) return;
    g_C4Planted = false;
    server_print("[WEBHUD] CFMODE|%s|c4_exploded|0", g_ModeStr);
}
