#include <amxmodx>
#include <cstrike>
#include <fun>
#include <fakemeta>
#include <hamsandwich>
#include <csx>

#define MAX_CF_WEAPONS 80
#define MAX_CF_ROLES 12
#define TASK_RESPAWN 4000
#define TASK_AUTOJOIN 5000
#define TASK_JOINCLASS 5100
#define TASK_FORCESPAWN 5200
#define TASK_JOINWATCH 5300
#define TASK_GUN_MELEE 6100
#define TASK_KNIFE_HIT 6200
#define TASK_DROP_CLEAN 10000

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
new Float:g_WpnKb[MAX_CF_WEAPONS];
new Float:g_WpnInterval[MAX_CF_WEAPONS];
new Float:g_WpnInterval2[MAX_CF_WEAPONS];
new Float:g_WpnWait1[MAX_CF_WEAPONS];
new Float:g_WpnWait2[MAX_CF_WEAPONS];
new Float:g_WpnReload[MAX_CF_WEAPONS];
new g_WpnFireSeq[MAX_CF_WEAPONS];
new g_WpnFireSeqCount[MAX_CF_WEAPONS];
new g_WpnShootSnd[MAX_CF_WEAPONS][96];
new g_WpnStabSnd[MAX_CF_WEAPONS][96];
new g_WpnHitSnd[MAX_CF_WEAPONS][96];
new g_WpnSpecial[MAX_CF_WEAPONS];
new g_WpnKnifeSeq[MAX_CF_WEAPONS];
new Float:g_WpnKnifeDmg[MAX_CF_WEAPONS];
new Float:g_WpnKnifeDmg2[MAX_CF_WEAPONS];
new Float:g_WpnKnifeRange[MAX_CF_WEAPONS];
new Float:g_WpnKnifeRange2[MAX_CF_WEAPONS];
new g_WpnKnifeSnd[MAX_CF_WEAPONS][96];
new g_WpnSwingSnd[MAX_CF_WEAPONS][96];
new g_WpnSelectSnd[MAX_CF_WEAPONS][96];
new g_WpnIsVip[MAX_CF_WEAPONS];
new g_WpnReloadSpr[MAX_CF_WEAPONS]; // 0=none, 1=smoke.spr, 2=red.spr

new g_RoleCount = 0;
new g_RoleId[MAX_CF_ROLES][32];
new g_RoleBl[MAX_CF_ROLES][40];
new g_RoleGr[MAX_CF_ROLES][40];
new g_RoleIsFemale[MAX_CF_ROLES];

new g_PlayerBag[33][5]; // slot 1..4 -> index in g_Wpn* (-1 = none)
new g_PlayerRole[33];
new g_PlayerJoined[33];
new g_TeamSynced[33];
new Float:g_JoinBlockUntil[33];
new g_PreFireAmmo[33];
new g_PlayerFireIdx[33];
new Float:g_PlayerFireStamp[33];
new g_PlayerFireSeqStep[33];
new g_PlayerShotFxStep[33];
new Float:g_NextGunMelee[33];
new g_GunMeleeAction[33];
new g_GunMeleeEnt[33];
new g_GunMeleeIdx[33];
new g_LastKnifeHeavy[33];
new Float:g_KnifeNextAtk[33];
new g_KnifeSlashStep[33];
new g_KnifeAction[33];
new g_KnifePendingHeavy[33];
new g_KnifePendingIdx[33];
new g_KnifePendingEnt[33];
new g_KnifePendingIsHero[33];
new Float:g_NextGreArc[33];
new g_GrePinAnim[33];
new g_PendingReload[33];
new g_PreReloadEnt[33];
new g_PreReloadWpnIdx[33];
new g_PoolBeforeReload[33];
new Float:g_NextHurtVoice[33];
new g_ShotDecals[5];
new g_BloodSpraySpr = 0;
new g_BloodDropSpr = 0;
new g_TrailSpr = 0;
new g_SmokeSpr = 0;
new g_RedSmokeSpr = 0;
new g_CvarTdm;
new g_CvarRespawnDelay;

new const SND_ZOM_ATK[]  = "suic_sounds/NEAR/NANOKNIFE/NANOKNIFE_ATTACK_1.wav";
new const SND_ZOM_STAB[] = "suic_sounds/NEAR/NANOKNIFE/NANOKNIFE_STAB.wav";
new const SND_ZOM_HIT[]  = "suic_sounds/NEAR/NANOKNIFE/NANOKNIFE_HIT.wav";
new const SND_ZOM_SEL[]  = "suic_sounds/NEAR/NANOKNIFE/NANOKNIFE_SELECT.wav";
new const SND_TRM_ATK[]  = "suic_sounds/NEAR/Terminator/Terminator_ATTACK_1.wav";
new const SND_TRM_STAB[] = "suic_sounds/NEAR/Terminator/Terminator_STAB.wav";
new const SND_TRM_HIT[]  = "suic_sounds/NEAR/Terminator/Terminator_Hit.wav";
new const SND_HERO_ATK[] = "suic_sounds/NEAR/HERO/Hero_ATTACK_1.wav";
new const SND_HERO_STAB[]= "suic_sounds/NEAR/HERO/Hero_STAB.wav";
new const SND_HERO_HIT[] = "suic_sounds/NEAR/HERO/Hero_Hit.wav";
new const SND_HERO_SEL[] = "suic_sounds/NEAR/HERO/Hero_SELECT.wav";
new const SND_ZOM_DIE[]  = "NANO/JIANGSHINANO_DIE.wav";
new const SND_TRM_DIE[]  = "NANO/TERMINATORDEATH.wav";
new const SND_ROLE_DIE_M[] = "suic_sounds/ROLE/PLAYER/PLAYER_DEATH_SCREAM.wav";
new const SND_ROLE_DIE_F[] = "suic_sounds/ROLE/PLAYER/PLAYER_DEATH_SCREAM_WOMAN.wav";
new const SND_ROLE_HIT_F[] = "suic_sounds/ROLE/PLAYER/PLAYER_GUNHIT_SCREAM_WOMAN.wav";
new const SND_GRE_PIN[]  = "suic_sounds/THROW/HEGRENADE/T_HEGRENADE_PIN.wav";
new const SND_GRE_THROW[]= "suic_sounds/THROW/HEGRENADE/T_THROW_HE.wav";
new const SND_GRE_DROP[] = "suic_sounds/THROW/HEGRENADE/T_HEGRENADE_DROP.wav";
new const SND_GRE_BOOM[] = "suic_sounds/THROW/HEGRENADE/HEGRENADE_BOOM.wav";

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
        server_print("[CF STEVE] Missing %s", path);
        return;
    }

    new line[512], sSlot[8], sClip[12], sRes[12], sDmg[12], sSpd[12], sKb[12], sInt[12], sRel[12], sSeq[8];
    new sSpec[6], sKSeq[8], sKDmg[12], sKRng[12];
    new sInt2[12], sW1[12], sW2[12], sKDmg2[12], sKRng2[12], sFCount[8];
    while (!feof(fp) && g_Count < MAX_CF_WEAPONS) {
        fgets(fp, line, charsmax(line));
        trim(line);
        if (!line[0] || line[0] == ';' || line[0] == '/') continue;

        new i = g_Count;
        // id|slot|copyWpn|modelPath|worldModelPath|clip|reserve|dmgMult|moveSpeed|knockback|interval1|reloadTime|fireSeq|shootSnd|stabSnd|hitSnd|specialType|knifeSeq|knifeDmg|knifeRange|knifeSnd|swingSnd|selectSnd|interval2|wait1|wait2|knifeDmg2|knifeRange2|name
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
        if (!next_token_bar(line, p, sKb, 11)) continue;
        if (!next_token_bar(line, p, sInt, 11)) continue;
        if (!next_token_bar(line, p, sRel, 11)) continue;
        if (!next_token_bar(line, p, sSeq, 7)) continue;
        if (!next_token_bar(line, p, g_WpnShootSnd[i], 95)) continue;
        if (!next_token_bar(line, p, g_WpnStabSnd[i], 95)) continue;
        if (!next_token_bar(line, p, g_WpnHitSnd[i], 95)) continue;
        if (!next_token_bar(line, p, sSpec, 5)) continue;
        if (!next_token_bar(line, p, sKSeq, 7)) continue;
        if (!next_token_bar(line, p, sKDmg, 11)) continue;
        if (!next_token_bar(line, p, sKRng, 11)) continue;
        if (!next_token_bar(line, p, g_WpnKnifeSnd[i], 95)) continue;
        if (!next_token_bar(line, p, g_WpnSwingSnd[i], 95)) continue;
        if (!next_token_bar(line, p, g_WpnSelectSnd[i], 95)) continue;
        if (!next_token_bar(line, p, sInt2, 11)) continue;
        if (!next_token_bar(line, p, sW1, 11)) continue;
        if (!next_token_bar(line, p, sW2, 11)) continue;
        if (!next_token_bar(line, p, sKDmg2, 11)) continue;
        if (!next_token_bar(line, p, sKRng2, 11)) continue;
        if (!next_token_bar(line, p, sFCount, 7)) continue;
        copy(g_WpnName[i], 47, line[p]);

        g_WpnSlot[i] = str_to_num(sSlot);
        g_WpnClip[i] = str_to_num(sClip);
        g_WpnRes[i] = str_to_num(sRes);
        g_WpnDmg[i] = str_to_float(sDmg);
        if (g_WpnDmg[i] <= 0.0) g_WpnDmg[i] = 1.0;
        g_WpnSpeed[i] = str_to_float(sSpd);
        g_WpnKb[i] = str_to_float(sKb);
        if (g_WpnKb[i] <= 0.0) g_WpnKb[i] = 0.5;
        g_WpnInterval[i] = str_to_float(sInt);
        g_WpnInterval2[i] = str_to_float(sInt2);
        g_WpnWait1[i] = str_to_float(sW1);
        g_WpnWait2[i] = str_to_float(sW2);
        g_WpnReload[i] = str_to_float(sRel);
        g_WpnFireSeq[i] = str_to_num(sSeq);
        g_WpnFireSeqCount[i] = clamp(str_to_num(sFCount), 1, 3);
        g_WpnSpecial[i] = str_to_num(sSpec);
        g_WpnKnifeSeq[i] = str_to_num(sKSeq);
        g_WpnKnifeDmg[i] = str_to_float(sKDmg);
        if (g_WpnKnifeDmg[i] < 20.0) g_WpnKnifeDmg[i] = (g_WpnSlot[i] == 3) ? 65.0 : 95.0;
        g_WpnKnifeDmg2[i] = str_to_float(sKDmg2);
        if (g_WpnKnifeDmg2[i] < 40.0) g_WpnKnifeDmg2[i] = 160.0;
        g_WpnKnifeRange[i] = str_to_float(sKRng);
        if (g_WpnKnifeRange[i] < 50.0) g_WpnKnifeRange[i] = 70.0;
        g_WpnKnifeRange2[i] = str_to_float(sKRng2);
        if (g_WpnKnifeRange2[i] < 50.0) g_WpnKnifeRange2[i] = g_WpnKnifeRange[i] + 8.0;

        g_WpnIsVip[i] = (
            g_WpnSpecial[i] != 0
            || containi(g_WpnId[i], "BORNBEAST") != -1
            || containi(g_WpnId[i], "INFERNAL") != -1
            || containi(g_WpnId[i], "DRAGON") != -1
            || containi(g_WpnId[i], "BEAST") != -1
            || containi(g_WpnId[i], "THOR") != -1
            || containi(g_WpnId[i], "TRANS") != -1
            || containi(g_WpnId[i], "SPACESHIP") != -1
            || containi(g_WpnId[i], "PREDATOR") != -1
            || containi(g_WpnId[i], "NOBLEGOLD") != -1
            || containi(g_WpnId[i], "EL_DORADO") != -1
            || containi(g_WpnId[i], "ROYAL") != -1
            || containi(g_WpnId[i], "VIP") != -1
        ) ? 1 : 0;

        if (equali(g_WpnId[i], "M4A1_S_BORNBEAST") || containi(g_WpnId[i], "INFERNAL") != -1 || containi(g_WpnId[i], "DRAGON") != -1) {
            g_WpnReloadSpr[i] = 2; // red.spr (NAI_Weapon_Sprites.INI [Sprite]RED)
        } else if (
            equali(g_WpnId[i], "M82A1-THOR") || equali(g_WpnId[i], "AN94_SPACESHIP")
            || equali(g_WpnId[i], "M4A1_S_Transformers") || equali(g_WpnId[i], "USP-THOR")
            || equali(g_WpnId[i], "AA12-TRANS") || equali(g_WpnId[i], "M4A1_S_PREDATOR")
            || g_WpnIsVip[i]
        ) {
            g_WpnReloadSpr[i] = 1; // smoke.spr (NAI_Weapon_Sprites.INI [Sprite]SMOKE)
        } else {
            g_WpnReloadSpr[i] = 0;
        }

        precache_model(g_WpnModel[i]);
        if (g_WpnWorld[i][0]) precache_model(g_WpnWorld[i]);
        if (g_WpnShootSnd[i][0]) precache_sound(g_WpnShootSnd[i]);
        if (g_WpnStabSnd[i][0]) precache_sound(g_WpnStabSnd[i]);
        if (g_WpnHitSnd[i][0]) precache_sound(g_WpnHitSnd[i]);
        if (g_WpnKnifeSnd[i][0]) precache_sound(g_WpnKnifeSnd[i]);
        if (g_WpnSwingSnd[i][0]) precache_sound(g_WpnSwingSnd[i]);
        if (g_WpnSelectSnd[i][0]) precache_sound(g_WpnSelectSnd[i]);
        g_Count++;
    }
    fclose(fp);
    g_BloodSpraySpr = precache_model("sprites/bloodspray.spr");
    g_BloodDropSpr = precache_model("sprites/blood.spr");
    g_TrailSpr = precache_model("sprites/laserbeam.spr");
    if (file_exists("sprites/smoke.spr")) g_SmokeSpr = precache_model("sprites/smoke.spr");
    if (file_exists("sprites/red.spr")) g_RedSmokeSpr = precache_model("sprites/red.spr");
    precache_sound(SND_ZOM_ATK);
    precache_sound(SND_ZOM_STAB);
    precache_sound(SND_ZOM_HIT);
    precache_sound(SND_ZOM_SEL);
    precache_sound(SND_TRM_ATK);
    precache_sound(SND_TRM_STAB);
    precache_sound(SND_TRM_HIT);
    precache_sound(SND_HERO_ATK);
    precache_sound(SND_HERO_STAB);
    precache_sound(SND_HERO_HIT);
    precache_sound(SND_HERO_SEL);
    precache_sound(SND_ZOM_DIE);
    precache_sound(SND_TRM_DIE);
    precache_sound(SND_ROLE_DIE_M);
    precache_sound(SND_ROLE_DIE_F);
    precache_sound(SND_ROLE_HIT_F);
    precache_sound(SND_GRE_PIN);
    precache_sound(SND_GRE_THROW);
    precache_sound(SND_GRE_DROP);
    precache_sound(SND_GRE_BOOM);
    precache_sound("weapons/knife_hit1.wav");
    precache_sound("weapons/knife_hitwall1.wav");
    server_print("[CF STEVE] Loaded %d CrossFire weapons", g_Count);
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
        g_RoleIsFemale[i] = (
            containi(g_RoleId[i], "FATES") != -1
            || containi(g_RoleId[i], "NGOCTRINH") != -1
            || containi(g_RoleId[i], "WOMAN") != -1
            || containi(g_RoleId[i], "FOX") != -1
            || containi(g_RoleId[i], "SWITCHER") != -1
            || containi(g_RoleId[i], "FURYGHOST_F") != -1
        ) ? 1 : 0;
        formatex(mdlPath, charsmax(mdlPath), "models/player/%s/%s.mdl", g_RoleBl[i], g_RoleBl[i]);
        precache_model(mdlPath);
        formatex(mdlPath, charsmax(mdlPath), "models/player/%s/%s.mdl", g_RoleGr[i], g_RoleGr[i]);
        precache_model(mdlPath);
        g_RoleCount++;
    }
    fclose(fp);
    server_print("[CF STEVE] Loaded %d CrossFire characters", g_RoleCount);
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
    register_plugin("CF Steve Weapons & Gameplay", "1.0", "CF Steve");
    g_CvarTdm = register_cvar("ckoggy_tdm", "1");
    g_CvarRespawnDelay = register_cvar("ckoggy_respawn_delay", "2.5");

    RegisterHam(Ham_Spawn, "player", "on_player_spawn", 1);
    RegisterHam(Ham_Killed, "player", "on_player_killed", 1);
    RegisterHam(Ham_TakeDamage, "player", "on_take_damage", 0);
    RegisterHam(Ham_TakeDamage, "player", "on_take_damage_post", 1);

    for (new i = 0; i < sizeof(g_CSWeapons); i++) {
        RegisterHam(Ham_Item_Deploy, g_CSWeapons[i], "on_item_deploy", 1);
        if (equal(g_CSWeapons[i], "weapon_knife")) {
            RegisterHam(Ham_Weapon_PrimaryAttack, "weapon_knife", "on_knife_primary_pre", 0);
            RegisterHam(Ham_Weapon_SecondaryAttack, "weapon_knife", "on_knife_secondary_pre", 0);
        } else if (equal(g_CSWeapons[i], "weapon_hegrenade")
            || equal(g_CSWeapons[i], "weapon_flashbang")
            || equal(g_CSWeapons[i], "weapon_smokegrenade")) {
            RegisterHam(Ham_Weapon_PrimaryAttack, g_CSWeapons[i], "on_grenade_primary_pre", 0);
            RegisterHam(Ham_Item_PostFrame, g_CSWeapons[i], "on_grenade_postframe", 1);
        } else if (!equal(g_CSWeapons[i], "weapon_c4")) {
            RegisterHam(Ham_Weapon_PrimaryAttack, g_CSWeapons[i], "on_gun_fire_pre", 0);
            RegisterHam(Ham_Weapon_PrimaryAttack, g_CSWeapons[i], "on_gun_fire_post", 1);
            RegisterHam(Ham_Weapon_SecondaryAttack, g_CSWeapons[i], "on_gun_secondary_pre", 0);
            RegisterHam(Ham_Weapon_Reload, g_CSWeapons[i], "on_gun_reload_pre", 0);
            RegisterHam(Ham_Weapon_Reload, g_CSWeapons[i], "on_gun_reload_post", 1);
            RegisterHam(Ham_Item_PostFrame, g_CSWeapons[i], "on_gun_postframe", 1);
        }
    }

    g_ShotDecals[0] = engfunc(EngFunc_DecalIndex, "{shot1");
    g_ShotDecals[1] = engfunc(EngFunc_DecalIndex, "{shot2");
    g_ShotDecals[2] = engfunc(EngFunc_DecalIndex, "{shot3");
    g_ShotDecals[3] = engfunc(EngFunc_DecalIndex, "{shot4");
    g_ShotDecals[4] = engfunc(EngFunc_DecalIndex, "{shot5");

    register_forward(FM_SetClientKeyValue, "on_set_client_keyvalue");
    register_forward(FM_SetModel, "on_set_model");
    register_forward(FM_PlaybackEvent, "on_playback_event");
    register_forward(FM_EmitSound, "on_emit_sound");

    new msgShowMenu = get_user_msgid("ShowMenu");
    if (msgShowMenu > 0) register_message(msgShowMenu, "on_show_menu");
    new msgVguiMenu = get_user_msgid("VGUIMenu");
    if (msgVguiMenu > 0) register_message(msgVguiMenu, "on_vgui_menu");
    new msgMotd = get_user_msgid("MOTD");
    if (msgMotd > 0) register_message(msgMotd, "on_motd");

    register_clcmd("ck_bag", "cmd_ck_bag");
    register_clcmd("ck_role", "cmd_ck_role");
    register_clcmd("ck_force_join", "cmd_ck_force_join");
    register_clcmd("cf_slot", "cmd_cf_slot");
    register_clcmd("say /bag1", "cmd_bag_quick");
    register_clcmd("say /bag2", "cmd_bag_quick");
    register_clcmd("say /bag3", "cmd_bag_quick");
    register_clcmd("say /bag4", "cmd_bag_quick");
}

public client_connect(id) {
    g_PlayerJoined[id] = 0;
    g_TeamSynced[id] = 0;
    g_JoinBlockUntil[id] = get_gametime() + 12.0;
    g_PlayerRole[id] = (g_RoleCount > 0 && is_user_bot(id)) ? (random(g_RoleCount)) : 0;
    g_PreFireAmmo[id] = 0;
    g_PlayerFireIdx[id] = -1;
    g_PlayerFireStamp[id] = 0.0;
    g_NextGunMelee[id] = 0.0;
    g_GunMeleeAction[id] = 0;
    g_GunMeleeEnt[id] = 0;
    g_GunMeleeIdx[id] = -1;
    g_KnifeNextAtk[id] = 0.0;
    g_KnifeSlashStep[id] = 0;
    g_KnifeAction[id] = 0;
    g_KnifePendingHeavy[id] = 0;
    g_KnifePendingIdx[id] = -1;
    g_KnifePendingEnt[id] = 0;
    g_KnifePendingIsHero[id] = 0;
    g_PendingReload[id] = 0;
    g_PreReloadEnt[id] = 0;
    g_PreReloadWpnIdx[id] = -1;
    g_PoolBeforeReload[id] = 0;
    g_NextHurtVoice[id] = 0.0;
    for (new s = 1; s <= 4; s++) g_PlayerBag[id][s] = -1;
}

public client_putinserver(id) {
    load_player_bag_from_info(id);
    if (!is_user_bot(id)) {
        remove_task(TASK_RESPAWN + id);
        remove_task(TASK_AUTOJOIN + id);
        remove_task(TASK_JOINCLASS + id);
        remove_task(TASK_FORCESPAWN + id);
        remove_task(TASK_JOINWATCH + id);
        g_PlayerJoined[id] = 0;
        g_TeamSynced[id] = 0;
        g_JoinBlockUntil[id] = get_gametime() + 14.0;
        server_print("[JOINDBG] putinserver id=%d wantTeam=%d curTeam=%d menu=%d joinState=%d",
            id, get_wanted_team(id), _:cs_get_user_team(id), get_pdata_int(id, 205), get_pdata_int(id, 121));
        set_task(0.5, "task_send_jointeam", TASK_AUTOJOIN + id);
        set_task(0.6, "task_join_watchdog", TASK_JOINWATCH + id, _, _, "a", 120);
    }
}

public client_disconnected(id) {
    remove_task(TASK_RESPAWN + id);
    remove_task(TASK_AUTOJOIN + id);
    remove_task(TASK_JOINCLASS + id);
    remove_task(TASK_FORCESPAWN + id);
    remove_task(TASK_JOINWATCH + id);
    cancel_pending_melee(id);
    g_PlayerJoined[id] = 0;
    g_PendingReload[id] = 0;
    g_PlayerFireIdx[id] = -1;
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
    new joinState = get_pdata_int(id, 121);
    if (joinState != 0 || get_gametime() <= g_JoinBlockUntil[id]) {
        static text[48];
        get_msg_arg_string(4, text, charsmax(text));
        if (containi(text, "Terrorist_Select") != -1 || containi(text, "CT_Select") != -1) {
            remove_task(TASK_JOINCLASS + id);
            set_task(0.05, "task_send_joinclass", TASK_JOINCLASS + id);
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
    new joinState = get_pdata_int(id, 121);
    if (joinState != 0 || get_gametime() <= g_JoinBlockUntil[id]) {
        if (menuId == 26 || menuId == 27) {
            remove_task(TASK_JOINCLASS + id);
            set_task(0.05, "task_send_joinclass", TASK_JOINCLASS + id);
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

stock get_wanted_team(id) {
    new sTeam[8];
    get_user_info(id, "_team", sTeam, charsmax(sTeam));
    new wantTeam = str_to_num(sTeam);
    return (wantTeam == 1 || wantTeam == 2) ? wantTeam : 2;
}

stock force_clear_spectator_and_spawn(id) {
    new wantTeam = get_wanted_team(id);
    new CsTeams:wantCs = (wantTeam == 1) ? CS_TEAM_T : CS_TEAM_CT;
    new CsInternalModel:wantModel = (wantTeam == 1) ? CS_T_TERROR : CS_CT_URBAN;
    new CsTeams:curTeam = cs_get_user_team(id);
    new joinState = get_pdata_int(id, 121);
    if (curTeam != wantCs || joinState != 0) {
        if (curTeam == CS_TEAM_UNASSIGNED || curTeam == CS_TEAM_SPECTATOR) {
            set_pdata_int(id, 121, 4); // PICKINGTEAM
            set_pdata_int(id, 205, 1); // Menu_ChooseTeam
            client_cmd(id, "slot10");
            engclient_cmd(id, "jointeam", wantTeam == 1 ? "1" : "2");
        }
        if (get_pdata_int(id, 205) == 3 || get_pdata_int(id, 121) != 0) {
            set_pdata_int(id, 205, 3); // Menu_ChooseAppearance
            engclient_cmd(id, "joinclass", "5");
        }
        curTeam = cs_get_user_team(id);
        if (curTeam != CS_TEAM_T && curTeam != CS_TEAM_CT) {
            cs_set_user_team(id, wantCs, wantModel);
        }
    }
    if (get_pdata_int(id, 121) != 0) set_pdata_int(id, 121, 0);
    if (get_pdata_int(id, 205) != 0) set_pdata_int(id, 205, 0);
    client_cmd(id, "slot10");
    set_pev(id, pev_iuser1, 0);
    set_pev(id, pev_iuser2, 0);
    if (!is_user_alive(id)) {
        set_pev(id, pev_deadflag, DEAD_RESPAWNABLE);
        ExecuteHamB(Ham_CS_RoundRespawn, id);
    }
}

public cmd_ck_force_join(id) {
    if (!is_user_connected(id) || is_user_bot(id)) return PLUGIN_HANDLED;
    new joinState = get_pdata_int(id, 121);
    new menuState = get_pdata_int(id, 205);
    new CsTeams:t = cs_get_user_team(id);
    new iuser1 = pev(id, pev_iuser1);
    new bool:isSpecOrStuck = (t == CS_TEAM_UNASSIGNED || t == CS_TEAM_SPECTATOR || joinState != 0 || menuState != 0 || iuser1 != 0);
    new mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    if (is_user_alive(id) && !isSpecOrStuck) {
        client_cmd(id, "slot10");
        return PLUGIN_HANDLED;
    }
    if (isSpecOrStuck || g_PlayerJoined[id] < 2 || equali(mode, "td")) {
        remove_task(TASK_AUTOJOIN + id);
        remove_task(TASK_JOINCLASS + id);
        remove_task(TASK_FORCESPAWN + id);
        force_clear_spectator_and_spawn(id);
        server_print("[JOINDBG] manual force_join id=%d team=%d join=%d menu=%d iuser1=%d", id, _:t, joinState, menuState, iuser1);
    } else {
        client_print(id, print_center, "Vui long cho het hiep hien tai!");
    }
    return PLUGIN_HANDLED;
}

public task_send_jointeam(taskId) {
    new id = taskId - TASK_AUTOJOIN;
    if (!is_user_connected(id) || is_user_bot(id) || is_user_alive(id)) return;
    new joinState = get_pdata_int(id, 121);
    new menuState = get_pdata_int(id, 205);
    new CsTeams:t = cs_get_user_team(id);
    if (joinState == 0 && (t == CS_TEAM_T || t == CS_TEAM_CT)) {
        force_clear_spectator_and_spawn(id);
        return;
    }
    if (menuState == 3) {
        remove_task(TASK_JOINCLASS + id);
        set_task(0.05, "task_send_joinclass", TASK_JOINCLASS + id);
        return;
    }
    if (t == CS_TEAM_UNASSIGNED || t == CS_TEAM_SPECTATOR || menuState == 1 || joinState != 0) {
        new wantTeam = get_wanted_team(id);
        client_cmd(id, "slot10");
        set_pdata_int(id, 121, 4); // PICKINGTEAM so HandleMenu_ChooseTeam accepts jointeam even from SHOWLTEXT
        set_pdata_int(id, 205, 1); // Menu_ChooseTeam
        engclient_cmd(id, "jointeam", wantTeam == 1 ? "1" : "2");
        remove_task(TASK_JOINCLASS + id);
        set_task(0.08, "task_send_joinclass", TASK_JOINCLASS + id);
    }
}

public task_send_joinclass(taskId) {
    new id = taskId - TASK_JOINCLASS;
    if (!is_user_connected(id) || is_user_bot(id) || is_user_alive(id)) return;
    new joinState = get_pdata_int(id, 121);
    new menuState = get_pdata_int(id, 205);
    new CsTeams:t = cs_get_user_team(id);
    if (joinState == 0 && (t == CS_TEAM_T || t == CS_TEAM_CT)) {
        force_clear_spectator_and_spawn(id);
        return;
    }
    if (t != CS_TEAM_T && t != CS_TEAM_CT) {
        new wantTeam = get_wanted_team(id);
        set_pdata_int(id, 121, 4);
        set_pdata_int(id, 205, 1);
        engclient_cmd(id, "jointeam", wantTeam == 1 ? "1" : "2");
        remove_task(TASK_JOINCLASS + id);
        set_task(0.12, "task_send_joinclass", TASK_JOINCLASS + id);
        return;
    }
    if (menuState == 3 || joinState != 0) {
        if (g_PlayerJoined[id] < 1) g_PlayerJoined[id] = 1;
        set_pdata_int(id, 205, 3); // Menu_ChooseAppearance
        engclient_cmd(id, "joinclass", "5");
        remove_task(TASK_FORCESPAWN + id);
        set_task(0.2, "task_force_spawn", TASK_FORCESPAWN + id);
        return;
    }
}

public task_force_spawn(taskId) {
    new id = taskId - TASK_FORCESPAWN;
    if (!is_user_connected(id) || is_user_bot(id) || is_user_alive(id)) return;
    force_clear_spectator_and_spawn(id);
}

public task_join_watchdog(taskId) {
    new id = taskId - TASK_JOINWATCH;
    if (!is_user_connected(id) || is_user_bot(id)) {
        remove_task(taskId);
        return;
    }
    new joinState = get_pdata_int(id, 121);
    new menuState = get_pdata_int(id, 205);
    new CsTeams:t = cs_get_user_team(id);
    if (is_user_alive(id) && (t == CS_TEAM_T || t == CS_TEAM_CT) && joinState == 0) {
        g_PlayerJoined[id] = 2;
        remove_task(taskId);
        return;
    }
    server_print("[JOINDBG] watchdog id=%d alive=%d team=%d want=%d menu=%d joinState=%d joined=%d",
        id, is_user_alive(id) ? 1 : 0, _:t, get_wanted_team(id), menuState, joinState, g_PlayerJoined[id]);

    // Never allow a human player to remain stuck in UNASSIGNED or SPECTATOR
    if (t == CS_TEAM_UNASSIGNED || t == CS_TEAM_SPECTATOR || joinState != 0) {
        if (t != CS_TEAM_T && t != CS_TEAM_CT) {
            new wantTeam = get_wanted_team(id);
            client_cmd(id, "slot10");
            set_pdata_int(id, 121, 4);
            set_pdata_int(id, 205, 1);
            engclient_cmd(id, "jointeam", wantTeam == 1 ? "1" : "2");
            remove_task(TASK_JOINCLASS + id);
            set_task(0.08, "task_send_joinclass", TASK_JOINCLASS + id);
            return;
        }
        if (menuState == 3 || joinState != 0) {
            set_pdata_int(id, 205, 3);
            engclient_cmd(id, "joinclass", "5");
            remove_task(TASK_FORCESPAWN + id);
            set_task(0.18, "task_force_spawn", TASK_FORCESPAWN + id);
            return;
        }
    }

    // If the player has already spawned once on a valid team and is in Bomb/Ghost/Zombie mid-round, let round rules handle death
    if (g_PlayerJoined[id] >= 2) {
        new mode[24];
        get_cvar_string("ck_mode", mode, charsmax(mode));
        if (!equali(mode, "td")) {
            remove_task(taskId);
            return;
        }
        if (task_exists(TASK_RESPAWN + id)) return;
    }
    force_clear_spectator_and_spawn(id);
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
        } else if (g_PlayerBag[id][s] != -1) {
            g_PlayerBag[id][s] = -1;
            changed = 1;
        }
    }
    if (changed && is_user_alive(id)) {
        equip_player_bag(id, 1);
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
    new ov = pev(id, pev_iuser3);
    if (ov >= 1 && ov <= 3) return;
    new target[40];
    get_role_model(id, target, charsmax(target));
    if (target[0]) {
        set_user_info(id, "model", target);
    }
}

public on_set_client_keyvalue(id, const infobuffer[], const key[], const value[]) {
    if (!is_user_connected(id) || g_RoleCount <= 0) return FMRES_IGNORED;
    new ov = pev(id, pev_iuser3);
    if (ov >= 1 && ov <= 3) return FMRES_IGNORED;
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

public cmd_cf_slot(id) {
    if (!is_user_alive(id)) return PLUGIN_HANDLED;
    new arg[8];
    read_argv(1, arg, charsmax(arg));
    new targetSlot = str_to_num(arg);
    if (targetSlot < 1 || targetSlot > 5) return PLUGIN_HANDLED;

    new ov = pev(id, pev_iuser3);
    if (ov >= 1 && ov <= 3) {
        engclient_cmd(id, "weapon_knife");
        return PLUGIN_HANDLED;
    }

    new wpns[32], num = 0;
    get_user_weapons(id, wpns, num);
    new curWpn = get_user_weapon(id);
    new firstMatch = 0, nextMatch = 0;
    new bool:passedCur = false;

    for (new i = 0; i < num; i++) {
        new w = wpns[i];
        new s = (w == CSW_C4) ? 5 : slot_from_cs_weapon(w);
        if (s != targetSlot) continue;
        if (!firstMatch) firstMatch = w;
        if (passedCur && !nextMatch) nextMatch = w;
        if (w == curWpn) passedCur = true;
    }

    new pick = nextMatch ? nextMatch : firstMatch;
    if (pick > 0) {
        new wname[32];
        get_weaponname(pick, wname, charsmax(wname));
        if (wname[0]) engclient_cmd(id, wname);
    }
    return PLUGIN_HANDLED;
}

public on_player_spawn(id) {
    if (!is_user_alive(id)) return HAM_IGNORED;
    if (!is_user_bot(id) && !g_TeamSynced[id]) {
        g_TeamSynced[id] = 1;
        new mode[24];
        get_cvar_string("ck_mode", mode, charsmax(mode));
        if (!equali(mode, "TERMINATOR") && !equali(mode, "nano_d")) {
            new wantTeam = get_wanted_team(id);
            new CsTeams:wantCs = (wantTeam == 1) ? CS_TEAM_T : CS_TEAM_CT;
            if (cs_get_user_team(id) != wantCs && get_pdata_int(id, 121) == 0) {
                cs_set_user_team(id, wantCs);
            }
        }
    }
    apply_player_role(id);
    if (is_user_bot(id)) {
        set_task(0.15, "task_equip_bot", id);
        return HAM_IGNORED;
    }
    g_PlayerJoined[id] = 2;
    remove_task(TASK_FORCESPAWN + id);
    remove_task(TASK_JOINWATCH + id);
    remove_task(TASK_RESPAWN + id);
    load_player_bag_from_info(id);
    set_task(0.1, "task_equip", id);
    return HAM_IGNORED;
}

public task_equip(id) {
    if (is_user_alive(id)) equip_player_bag(id);
}

pick_random_bot_wpn(slot) {
    new pool[MAX_CF_WEAPONS], cnt = 0;
    for (new i = 0; i < g_Count; i++) {
        if (g_WpnSlot[i] == slot && g_WpnCopy[i][0]) {
            pool[cnt++] = i;
        }
    }
    if (cnt <= 0) return -1;
    return pool[random(cnt)];
}

public task_equip_bot(id) {
    if (!is_user_alive(id) || !is_user_bot(id)) return;
    new ov = pev(id, pev_iuser3);
    if (ov >= 1 && ov <= 3) return;
    if (g_Count <= 0) return;

    new mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    new bool:isGhostBl = (equali(mode, "ghost") && get_pdata_int(id, 114) == 1);
    new bool:isZombieMode = (equali(mode, "TERMINATOR") || equali(mode, "nano_d"));

    new s1 = pick_random_bot_wpn(1);
    new s2 = pick_random_bot_wpn(2);
    new s3 = pick_random_bot_wpn(3);
    g_PlayerBag[id][1] = s1;
    g_PlayerBag[id][2] = s2;
    g_PlayerBag[id][3] = s3;
    g_PlayerBag[id][4] = -1;

    new hadC4 = user_has_weapon(id, CSW_C4);
    strip_user_weapons(id);
    new knifeEnt = give_item(id, "weapon_knife");
    if (knifeEnt > 0 && s3 >= 0) {
        set_pev(knifeEnt, pev_iuser4, s3 + 1);
    }
    if (hadC4) give_item(id, "weapon_c4");
    give_item(id, "item_kevlar");
    cs_set_user_armor(id, 100, CS_ARMOR_VESTHELM);

    if (isGhostBl) {
        engclient_cmd(id, "weapon_knife");
        return;
    }

    for (new s = 1; s <= 2; s++) {
        new idx = g_PlayerBag[id][s];
        if (idx < 0) continue;
        new entName[32];
        formatex(entName, charsmax(entName), "weapon_%s", g_WpnCopy[idx]);
        new ent = give_item(id, entName);
        if (ent > 0) {
            set_pev(ent, pev_iuser4, idx + 1);
            cs_set_weapon_ammo(ent, g_WpnClip[idx]);
            new wId = cs_get_weapon_id(ent);
            new res = g_WpnRes[idx];
            if (isZombieMode) {
                new multRes = (s == 1) ? max(res * 2, g_WpnClip[idx] * 5) : max(res * 3, g_WpnClip[idx] * 8);
                new cap = (s == 1) ? 240 : 140;
                res = (multRes > cap) ? cap : multRes;
            }
            if (wId > 0 && res > 0) {
                cs_set_user_bpammo(id, wId, res);
            }
        }
    }

    if (s1 >= 0) {
        new entName[32];
        formatex(entName, charsmax(entName), "weapon_%s", g_WpnCopy[s1]);
        engclient_cmd(id, entName);
    }
}

equip_player_bag(id, force = 0) {
    new ov = pev(id, pev_iuser3);
    if (ov >= 1 && ov <= 3) return;

    new mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    new bool:isGhostBl = (equali(mode, "ghost") && get_pdata_int(id, 114) == 1);
    new bool:isZombieMode = (equali(mode, "TERMINATOR") || equali(mode, "nano_d"));

    new hasCustom = 0;
    for (new s = 1; s <= 4; s++) {
        if (g_PlayerBag[id][s] >= 0) { hasCustom = 1; break; }
    }
    if (!hasCustom && !force) return;

    new hadC4 = user_has_weapon(id, CSW_C4);
    strip_user_weapons(id);
    new knifeEnt = give_item(id, "weapon_knife");
    if (knifeEnt > 0 && g_PlayerBag[id][3] >= 0) {
        set_pev(knifeEnt, pev_iuser4, g_PlayerBag[id][3] + 1);
    }
    if (hadC4) give_item(id, "weapon_c4");
    give_item(id, "item_kevlar");
    cs_set_user_armor(id, 100, CS_ARMOR_VESTHELM);

    if (isGhostBl) {
        engclient_cmd(id, "weapon_knife");
        return;
    }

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
                new res = g_WpnRes[idx];
                if (isZombieMode) {
                    new multRes = (s == 1) ? max(res * 2, g_WpnClip[idx] * 5) : max(res * 3, g_WpnClip[idx] * 8);
                    new cap = (s == 1) ? 240 : 140;
                    res = (multRes > cap) ? cap : multRes;
                }
                if (wId > 0 && res > 0) {
                    cs_set_user_bpammo(id, wId, res);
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
    new bool:isBox = equal(cls, "weaponbox") ? true : false;
    new bool:isGre = equal(cls, "grenade") ? true : false;
    if (!isBox && !isGre) return FMRES_IGNORED;

    // Extract short weapon name from models/w_ak47.mdl -> ak47
    if (containi(model, "models/w_") != 0) return FMRES_IGNORED;
    new shortName[24];
    copy(shortName, charsmax(shortName), model[9]);
    new dot = contain(shortName, ".mdl");
    if (dot > 0) shortName[dot] = 0;

    new owner = pev(ent, pev_owner);
    new idx = -1;
    if (isBox) {
        new child = -1;
        while ((child = engfunc(EngFunc_FindEntityByString, child, "classname", "")) > 0) {
            if (pev(child, pev_owner) == ent) {
                new stored = pev(child, pev_iuser4) - 1;
                if (stored >= 0 && stored < g_Count) { idx = stored; break; }
            }
        }
    }
    if (idx < 0 && owner >= 1 && owner <= 32) {
        for (new s = 1; s <= 4; s++) {
            new bi = g_PlayerBag[owner][s];
            if (bi >= 0 && equali(g_WpnCopy[bi], shortName)) { idx = bi; break; }
        }
    }
    if (idx < 0) idx = find_weapon_by_copy(shortName);

    // Auto-remove dropped weaponboxes after 20 seconds (never remove C4 w_backpack)
    if (isBox && !equali(shortName, "backpack")) {
        new Float:dropStamp = get_gametime();
        set_pev(ent, pev_fuser4, dropStamp);
        new tData[1];
        tData[0] = _:dropStamp;
        remove_task(TASK_DROP_CLEAN + ent);
        set_task(20.0, "task_remove_weaponbox", TASK_DROP_CLEAN + ent, tData, 1);
    }

    if (idx >= 0 && g_WpnWorld[idx][0]) {
        engfunc(EngFunc_SetModel, ent, g_WpnWorld[idx]);
        return FMRES_SUPERCEDE;
    }
    return FMRES_IGNORED;
}

public task_remove_weaponbox(const data[], taskId) {
    new ent = taskId - TASK_DROP_CLEAN;
    if (ent <= 32 || !pev_valid(ent)) return;
    static cls[24];
    pev(ent, pev_classname, cls, charsmax(cls));
    if (!equal(cls, "weaponbox")) return;
    new Float:storedStamp = Float:pev(ent, pev_fuser4);
    new Float:expectedStamp = Float:data[0];
    if (storedStamp != expectedStamp) return;

    new child = -1;
    while ((child = engfunc(EngFunc_FindEntityByString, child, "classname", "")) > 0) {
        if (pev_valid(child) && pev(child, pev_owner) == ent) {
            engfunc(EngFunc_RemoveEntity, child);
        }
    }
    engfunc(EngFunc_RemoveEntity, ent);
}

resolve_weapon_idx(ent, id) {
    new idx = pev(ent, pev_iuser4) - 1;
    if (idx >= 0 && idx < g_Count) return idx;
    new csWpn = cs_get_weapon_id(ent);
    new slot = slot_from_cs_weapon(csWpn);
    if (!is_user_bot(id) && slot >= 1 && slot <= 4) {
        idx = g_PlayerBag[id][slot];
        if (idx >= 0 && idx < g_Count) return idx;
    }
    new wpnName[24];
    get_weaponname(csWpn, wpnName, charsmax(wpnName));
    if (equal(wpnName, "weapon_", 7)) return find_weapon_by_copy(wpnName[7]);
    return -1;
}

public on_item_deploy(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;

    g_PendingReload[id] = 0;
    cancel_pending_melee(id);

    new ov = pev(id, pev_iuser3);
    if (ov == 1 || ov == 2) {
        if (!is_user_bot(id)) {
            server_print("[WEBHUD] CFWPN|%d||%s|3", id, ov == 2 ? "Terminator Claws" : "Zombie Claws");
        }
        return HAM_IGNORED;
    }

    new csWpn = cs_get_weapon_id(ent);
    new slot = slot_from_cs_weapon(csWpn);
    if (ov == 3) {
        if (slot == 3) {
            set_pev(id, pev_viewmodel2, "SUIC_MODELS/NEAR/DualKukri/PV-DualKukri.mdl");
            set_pev(id, pev_weaponmodel2, "SUIC_MODELS/NEAR/DualKukri/QV-DualKukri.mdl");
            set_pev(id, pev_fuser4, 2.0);
            if (!is_user_bot(id)) {
                server_print("[WEBHUD] CFWPN|%d|DualKukri|Commando - Dual Kukri|3", id);
            }
        }
        return HAM_IGNORED;
    }

    new idx = resolve_weapon_idx(ent, id);
    if (is_user_bot(id)) {
        if (idx >= 0 && idx < g_Count) {
            set_pev(id, pev_fuser4, g_WpnKb[idx]);
            if (g_WpnWorld[idx][0]) set_pev(id, pev_weaponmodel2, g_WpnWorld[idx]);
        }
        return HAM_IGNORED;
    }

    if (idx >= 0 && idx < g_Count) {
        set_pev(id, pev_fuser4, g_WpnKb[idx]);
        set_pev(id, pev_viewmodel2, g_WpnModel[idx]);
        if (g_WpnWorld[idx][0]) set_pev(id, pev_weaponmodel2, g_WpnWorld[idx]);
        new bp = (csWpn > 0 && csWpn != CSW_KNIFE && csWpn != CSW_C4) ? cs_get_user_bpammo(id, csWpn) : 0;
        server_print("[WEBHUD] CFWPN|%d|%s|%s|%d", id, g_WpnId[idx], g_WpnName[idx], slot);
        server_print("[WEBHUD] AMMO|%d|%d|%d", id, csWpn, bp);
        return HAM_IGNORED;
    }
    set_pev(id, pev_fuser4, 0.5);
    server_print("[WEBHUD] CFWPN|%d|||%d", id, slot);
    return HAM_IGNORED;
}

public on_gun_fire_pre(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id >= 1 && id <= 32 && is_user_alive(id)) {
        new clip = cs_get_weapon_ammo(ent);
        g_PreFireAmmo[id] = clip;
        if (clip > 0) {
            new idx = resolve_weapon_idx(ent, id);
            if (idx >= 0 && idx < g_Count && g_WpnShootSnd[idx][0]) {
                g_PlayerFireIdx[id] = idx;
                g_PlayerFireStamp[id] = get_gametime();
            }
        }
    }
    return HAM_IGNORED;
}

public on_gun_fire_post(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;

    new afterAmmo = cs_get_weapon_ammo(ent);
    if (afterAmmo >= g_PreFireAmmo[id]) return HAM_IGNORED;

    new idx = resolve_weapon_idx(ent, id);
    if (idx < 0 || idx >= g_Count) return HAM_IGNORED;

    if (g_WpnInterval[idx] >= 0.04) {
        new Float:nextAtk = g_WpnInterval[idx] - 0.004;
        if (nextAtk < 0.04) nextAtk = 0.04;
        set_pdata_float(ent, 46, nextAtk, 4);
        set_pdata_float(ent, 47, nextAtk, 4);
    }

    if (g_WpnShootSnd[idx][0]) {
        emit_sound(id, CHAN_WEAPON, g_WpnShootSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
        if (!is_user_bot(id) && g_WpnFireSeq[idx] > 0) {
            new cnt = (g_WpnFireSeqCount[idx] > 1) ? g_WpnFireSeqCount[idx] : 1;
            new seq = g_WpnFireSeq[idx] + (g_PlayerFireSeqStep[id]++ % cnt);
            message_begin(MSG_ONE_UNRELIABLE, SVC_WEAPONANIM, _, id);
            write_byte(seq);
            write_byte(0);
            message_end();
        }
        set_pev(id, pev_effects, pev(id, pev_effects) | EF_MUZZLEFLASH);
        spawn_shot_effects(id, idx);
    }
    return HAM_IGNORED;
}

trace_wall_hit(id, Float:maxDist, decalId, bool:withTracerAndFlash, bool:isVip = false) {
    new bool:isBot = bool:is_user_bot(id);
    new step = g_PlayerShotFxStep[id]++;
    if (isBot && (step % 3) != 0) return;

    new Float:org[3], Float:vofs[3], Float:ang[3], Float:fwd[3], Float:start[3], Float:goal[3];
    pev(id, pev_origin, org);
    pev(id, pev_view_ofs, vofs);
    pev(id, pev_v_angle, ang);
    engfunc(EngFunc_MakeVectors, ang);
    global_get(glb_v_forward, fwd);

    for (new k = 0; k < 3; k++) {
        start[k] = org[k] + vofs[k];
        goal[k] = start[k] + fwd[k] * maxDist;
    }

    new tr = create_tr2();
    engfunc(EngFunc_TraceLine, start, goal, DONT_IGNORE_MONSTERS, id, tr);
    new Float:frac, Float:hitPos[3];
    get_tr2(tr, TR_flFraction, frac);
    get_tr2(tr, TR_vecEndPos, hitPos);
    new pHit = get_tr2(tr, TR_pHit);
    free_tr2(tr);

    if (withTracerAndFlash) {
        new iStart[3], iEnd[3];
        for (new k = 0; k < 3; k++) {
            iStart[k] = floatround(start[k]);
            iEnd[k] = floatround(hitPos[k]);
        }
        if (!isBot && (step & 1) == 0) {
            message_begin(MSG_ONE_UNRELIABLE, SVC_TEMPENTITY, _, id);
            write_byte(TE_DLIGHT);
            write_coord(iStart[0]);
            write_coord(iStart[1]);
            write_coord(iStart[2]);
            write_byte(isVip ? 16 : 12);
            write_byte(255);
            write_byte(isVip ? 140 : 195);
            write_byte(isVip ? 45 : 95);
            write_byte(1);
            write_byte(0);
            message_end();

            if (isVip) {
                new Float:right[3], iMuz[3];
                global_get(glb_v_right, right);
                iMuz[0] = floatround(start[0] + fwd[0] * 24.0 + right[0] * 4.0);
                iMuz[1] = floatround(start[1] + fwd[1] * 24.0 + right[1] * 4.0);
                iMuz[2] = floatround(start[2] + fwd[2] * 24.0 - 4.0);
                message_begin(MSG_ONE_UNRELIABLE, SVC_TEMPENTITY, _, id);
                write_byte(TE_SPARKS);
                write_coord(iMuz[0]);
                write_coord(iMuz[1]);
                write_coord(iMuz[2]);
                message_end();
            }
        }

        message_begin(MSG_PVS, SVC_TEMPENTITY, iStart);
        write_byte(TE_TRACER);
        write_coord(iStart[0]);
        write_coord(iStart[1]);
        write_coord(iStart[2] - 4);
        write_coord(iEnd[0]);
        write_coord(iEnd[1]);
        write_coord(iEnd[2]);
        message_end();
    }

    if (!isBot && (step & 1) == 0 && frac < 1.0 && (pHit <= 0 || pHit > 32) && engfunc(EngFunc_PointContents, hitPos) != CONTENTS_SKY) {
        new iHit[3];
        for (new k = 0; k < 3; k++) iHit[k] = floatround(hitPos[k]);

        message_begin(MSG_ONE_UNRELIABLE, SVC_TEMPENTITY, _, id);
        write_byte(TE_SPARKS);
        write_coord(iHit[0]);
        write_coord(iHit[1]);
        write_coord(iHit[2]);
        message_end();

        if (decalId > 0) {
            message_begin(MSG_PVS, SVC_TEMPENTITY, iHit);
            write_byte(TE_WORLDDECAL);
            write_coord(iHit[0]);
            write_coord(iHit[1]);
            write_coord(iHit[2]);
            write_byte(decalId);
            message_end();
        }
    }
}

spawn_shot_effects(id, idx = -1) {
    new d = g_ShotDecals[random(5)];
    new bool:isVip = (idx >= 0 && idx < g_Count && g_WpnIsVip[idx] != 0);
    trace_wall_hit(id, 4096.0, d, true, isVip);
}

cancel_pending_melee(id) {
    remove_task(TASK_GUN_MELEE + id);
    remove_task(TASK_KNIFE_HIT + id);
    g_GunMeleeAction[id]++;
    g_KnifeAction[id]++;
}

handle_knife_attack(ent, bool:isHeavy) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;

    g_LastKnifeHeavy[id] = isHeavy ? 1 : 0;
    new ov = pev(id, pev_iuser3);
    if (ov == 1 || ov == 2 || is_user_bot(id)) {
        return HAM_IGNORED;
    }

    new bool:isHero = (ov == 3);
    new idx = -1;
    if (!isHero) {
        idx = resolve_weapon_idx(ent, id);
        if (idx < 0 || idx >= g_Count) return HAM_IGNORED;
    }

    new Float:now = get_gametime();
    if (now < g_KnifeNextAtk[id]) {
        return HAM_SUPERCEDE;
    }

    new Float:waitDelay;
    new Float:intervalDelay;
    if (isHero) {
        waitDelay = isHeavy ? 1.04 : 0.20;
        intervalDelay = isHeavy ? 1.90 : 0.55;
    } else {
        waitDelay = isHeavy ? g_WpnWait2[idx] : g_WpnWait1[idx];
        intervalDelay = isHeavy ? g_WpnInterval2[idx] : g_WpnInterval[idx];
        if (waitDelay < 0.02) waitDelay = isHeavy ? 0.55 : 0.16;
        if (intervalDelay < waitDelay + 0.05) intervalDelay = isHeavy ? 1.35 : 0.55;
        if (intervalDelay < waitDelay + 0.05) intervalDelay = waitDelay + 0.05;
    }

    g_KnifeNextAtk[id] = now + intervalDelay;
    set_pdata_float(ent, 46, intervalDelay, 4);
    set_pdata_float(ent, 47, intervalDelay, 4);
    set_pdata_float(ent, 48, intervalDelay + 0.5, 4);

    new seq = isHeavy ? 4 : ((g_KnifeSlashStep[id]++ & 1) ? 2 : 1);
    message_begin(MSG_ONE_UNRELIABLE, SVC_WEAPONANIM, _, id);
    write_byte(seq);
    write_byte(0);
    message_end();

    if (isHero) {
        emit_sound(id, CHAN_WEAPON, isHeavy ? SND_HERO_STAB : SND_HERO_ATK, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
    } else if (isHeavy && g_WpnSwingSnd[idx][0]) {
        emit_sound(id, CHAN_WEAPON, g_WpnSwingSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
    } else if (g_WpnShootSnd[idx][0]) {
        emit_sound(id, CHAN_WEAPON, g_WpnShootSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
    }

    g_KnifeAction[id]++;
    g_KnifePendingHeavy[id] = isHeavy ? 1 : 0;
    g_KnifePendingIdx[id] = idx;
    g_KnifePendingEnt[id] = ent;
    g_KnifePendingIsHero[id] = isHero ? 1 : 0;

    new tData[1];
    tData[0] = g_KnifeAction[id];
    remove_task(TASK_KNIFE_HIT + id);
    set_task(waitDelay, "task_knife_hit_trace", TASK_KNIFE_HIT + id, tData, 1);
    return HAM_SUPERCEDE;
}

public on_knife_primary_pre(ent) {
    return handle_knife_attack(ent, false);
}

public on_knife_secondary_pre(ent) {
    return handle_knife_attack(ent, true);
}

public task_knife_hit_trace(const data[], taskId) {
    new id = taskId - TASK_KNIFE_HIT;
    if (id < 1 || id > 32 || !is_user_alive(id)) return;
    if (g_KnifeAction[id] != data[0]) return;
    if (get_user_weapon(id) != CSW_KNIFE) return;
    new ent = g_KnifePendingEnt[id];
    if (!pev_valid(ent) || get_pdata_cbase(id, 373, 5) != ent) return;
    new bool:isHero = (g_KnifePendingIsHero[id] == 1);
    if (pev(id, pev_iuser3) != (isHero ? 3 : 0)) return;
    perform_melee_hit_trace(id, ent, g_KnifePendingIdx[id], g_KnifePendingHeavy[id] == 1, isHero, false);
}

public on_grenade_primary_pre(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id) || is_user_bot(id)) return HAM_IGNORED;
    if (!g_GrePinAnim[id]) {
        g_GrePinAnim[id] = 1;
        message_begin(MSG_ONE_UNRELIABLE, SVC_WEAPONANIM, _, id);
        write_byte(1);
        write_byte(0);
        message_end();
        emit_sound(id, CHAN_WEAPON, SND_GRE_PIN, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
    }
    return HAM_IGNORED;
}

public on_grenade_postframe(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id) || is_user_bot(id)) return HAM_IGNORED;

    if (!(pev(id, pev_button) & IN_ATTACK)) {
        g_GrePinAnim[id] = 0;
        return HAM_IGNORED;
    }

    if (g_TrailSpr <= 0) return HAM_IGNORED;
    new Float:now = get_gametime();
    if (now < g_NextGreArc[id]) return HAM_IGNORED;
    g_NextGreArc[id] = now + 0.12;

    new Float:org[3], Float:vofs[3], Float:ang[3], Float:fwd[3], Float:vel[3], Float:pos[3], Float:nxt[3];
    pev(id, pev_origin, org);
    pev(id, pev_view_ofs, vofs);
    pev(id, pev_v_angle, ang);
    new Float:throwAng[3];
    throwAng[0] = ang[0] - (90.0 - floatabs(ang[0])) * 10.0 / 90.0;
    throwAng[1] = ang[1];
    throwAng[2] = ang[2];
    engfunc(EngFunc_MakeVectors, throwAng);
    global_get(glb_v_forward, fwd);

    new Float:spd = (90.0 - throwAng[0]) * 5.0;
    if (spd > 750.0) spd = 750.0;
    if (spd < 200.0) spd = 200.0;
    for (new k = 0; k < 3; k++) {
        pos[k] = org[k] + vofs[k] + fwd[k] * 16.0;
        vel[k] = fwd[k] * spd;
    }

    new Float:dt = 0.13;
    new Float:grav = 440.0;
    for (new seg = 0; seg < 5; seg++) {
        nxt[0] = pos[0] + vel[0] * dt;
        nxt[1] = pos[1] + vel[1] * dt;
        nxt[2] = pos[2] + vel[2] * dt - 0.5 * grav * dt * dt;
        vel[2] -= grav * dt;

        message_begin(MSG_ONE_UNRELIABLE, SVC_TEMPENTITY, _, id);
        write_byte(TE_BEAMPOINTS);
        engfunc(EngFunc_WriteCoord, pos[0]);
        engfunc(EngFunc_WriteCoord, pos[1]);
        engfunc(EngFunc_WriteCoord, pos[2]);
        engfunc(EngFunc_WriteCoord, nxt[0]);
        engfunc(EngFunc_WriteCoord, nxt[1]);
        engfunc(EngFunc_WriteCoord, nxt[2]);
        write_short(g_TrailSpr);
        write_byte(0);
        write_byte(0);
        write_byte(1);
        write_byte(4);
        write_byte(0);
        write_byte(255);
        write_byte(165);
        write_byte(40);
        write_byte(170);
        write_byte(0);
        message_end();

        pos[0] = nxt[0];
        pos[1] = nxt[1];
        pos[2] = nxt[2];
    }
    return HAM_IGNORED;
}

bool:try_gun_melee(id, ent) {
    if (pev(id, pev_iuser3) >= 1) return false;
    if (get_pdata_int(ent, 54, 4) == 1) return false;
    new idx = resolve_weapon_idx(ent, id);
    if (idx < 0 || idx >= g_Count || g_WpnSpecial[idx] != 1 || g_WpnKnifeSeq[idx] <= 0) {
        return false;
    }

    new Float:now = get_gametime();
    if (now < g_NextGunMelee[id]) return true;

    new Float:waitDelay = (g_WpnWait1[idx] >= 0.02) ? g_WpnWait1[idx] : 0.35;
    new Float:cd = (g_WpnInterval2[idx] >= 0.15) ? g_WpnInterval2[idx] : 0.92;
    if (cd < waitDelay + 0.05) cd = waitDelay + 0.05;

    g_NextGunMelee[id] = now + cd;
    set_pdata_float(ent, 46, cd, 4);
    set_pdata_float(ent, 47, cd, 4);
    set_pdata_float(ent, 48, cd + 0.1, 4);

    if (!is_user_bot(id)) {
        message_begin(MSG_ONE_UNRELIABLE, SVC_WEAPONANIM, _, id);
        write_byte(g_WpnKnifeSeq[idx]);
        write_byte(0);
        message_end();
    }

    if (g_WpnKnifeSnd[idx][0]) {
        emit_sound(id, CHAN_WEAPON, g_WpnKnifeSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
    }

    g_GunMeleeAction[id]++;
    g_GunMeleeEnt[id] = ent;
    g_GunMeleeIdx[id] = idx;
    new tData[1];
    tData[0] = g_GunMeleeAction[id];
    remove_task(TASK_GUN_MELEE + id);
    set_task(waitDelay, "task_gun_melee_hit", TASK_GUN_MELEE + id, tData, 1);
    return true;
}

public task_gun_melee_hit(const data[], taskId) {
    new id = taskId - TASK_GUN_MELEE;
    if (id < 1 || id > 32 || !is_user_alive(id)) return;
    if (g_GunMeleeAction[id] != data[0]) return;
    if (pev(id, pev_iuser3) >= 1) return;
    new ent = g_GunMeleeEnt[id];
    if (!pev_valid(ent) || get_pdata_cbase(id, 373, 5) != ent) return;
    if (get_pdata_int(ent, 54, 4) == 1) return;
    perform_melee_hit_trace(id, ent, g_GunMeleeIdx[id], true, false, true);
}

public on_gun_secondary_pre(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id)) return HAM_IGNORED;
    return try_gun_melee(id, ent) ? HAM_SUPERCEDE : HAM_IGNORED;
}

perform_melee_hit_trace(id, ent, idx, bool:isHeavy, bool:isHero, bool:isGunMelee) {
    new Float:org[3], Float:vofs[3], Float:ang[3], Float:fwd[3], Float:start[3], Float:goal[3];
    pev(id, pev_origin, org);
    pev(id, pev_view_ofs, vofs);
    pev(id, pev_v_angle, ang);
    engfunc(EngFunc_MakeVectors, ang);
    global_get(glb_v_forward, fwd);

    new Float:range;
    if (isHero) {
        range = isHeavy ? 100.0 : 90.0;
    } else if (isGunMelee) {
        range = (idx >= 0 && g_WpnKnifeRange[idx] >= 55.0) ? g_WpnKnifeRange[idx] : 90.0;
    } else {
        if (isHeavy) {
            range = (idx >= 0 && g_WpnKnifeRange2[idx] >= 50.0) ? g_WpnKnifeRange2[idx] : 75.0;
        } else {
            range = (idx >= 0 && g_WpnKnifeRange[idx] >= 50.0) ? g_WpnKnifeRange[idx] : 65.0;
        }
    }

    for (new k = 0; k < 3; k++) {
        start[k] = org[k] + vofs[k];
        goal[k] = start[k] + fwd[k] * range;
    }

    new tr = create_tr2();
    engfunc(EngFunc_TraceLine, start, goal, DONT_IGNORE_MONSTERS, id, tr);
    new Float:frac, Float:hitPos[3];
    get_tr2(tr, TR_flFraction, frac);
    get_tr2(tr, TR_vecEndPos, hitPos);
    new pHit = get_tr2(tr, TR_pHit);
    free_tr2(tr);

    if (pHit < 1 || pHit > 32 || !is_user_alive(pHit) || cs_get_user_team(pHit) == cs_get_user_team(id)) {
        new trH = create_tr2();
        engfunc(EngFunc_TraceHull, start, goal, DONT_IGNORE_MONSTERS, HULL_HEAD, id, trH);
        new Float:hFrac, Float:hPos[3];
        get_tr2(trH, TR_flFraction, hFrac);
        get_tr2(trH, TR_vecEndPos, hPos);
        new hEnt = get_tr2(trH, TR_pHit);
        free_tr2(trH);
        if (hEnt >= 1 && hEnt <= 32 && is_user_alive(hEnt) && cs_get_user_team(hEnt) != cs_get_user_team(id)) {
            pHit = hEnt;
            frac = hFrac;
            hitPos = hPos;
        }
    }

    if (frac >= 1.0 && (pHit < 1 || pHit > 32)) return;

    if (pHit >= 1 && pHit <= 32 && is_user_alive(pHit)) {
        if (cs_get_user_team(pHit) != cs_get_user_team(id)) {
            new mode[24];
            get_cvar_string("ck_mode", mode, charsmax(mode));
            new bool:isZ = (equali(mode, "TERMINATOR") || equali(mode, "nano_d"));
            new Float:dmg;
            if (isHero) {
                dmg = isHeavy ? 65.0 : 25.0;
            } else if (isGunMelee) {
                dmg = (idx >= 0 && g_WpnKnifeDmg[idx] >= 40.0) ? g_WpnKnifeDmg[idx] : 95.0;
                if (isZ) dmg *= 3.5;
            } else {
                dmg = isHeavy
                    ? ((idx >= 0 && g_WpnKnifeDmg2[idx] >= 40.0) ? g_WpnKnifeDmg2[idx] : 160.0)
                    : ((idx >= 0 && g_WpnKnifeDmg[idx] >= 25.0) ? g_WpnKnifeDmg[idx] : 65.0);
                if (isZ) dmg *= 2.8;
            }

            if (isZ && !isHero) {
                new Float:vel[3];
                pev(pHit, pev_velocity, vel);
                new Float:push = isGunMelee ? 300.0 : (isHeavy ? 280.0 : 170.0);
                vel[0] += fwd[0] * push;
                vel[1] += fwd[1] * push;
                vel[2] += isHeavy ? 110.0 : 65.0;
                set_pev(pHit, pev_velocity, vel);
            }

            ExecuteHamB(Ham_TakeDamage, pHit, ent, id, dmg, DMG_SLASH | DMG_NEVERGIB);

            if (isHero) {
                emit_sound(id, CHAN_WEAPON, SND_HERO_HIT, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
            } else if (!isGunMelee && isHeavy && idx >= 0 && g_WpnStabSnd[idx][0]) {
                emit_sound(id, CHAN_WEAPON, g_WpnStabSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
            } else if (idx >= 0 && g_WpnHitSnd[idx][0]) {
                emit_sound(id, CHAN_WEAPON, g_WpnHitSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
            } else if (idx >= 0 && g_WpnStabSnd[idx][0]) {
                emit_sound(id, CHAN_WEAPON, g_WpnStabSnd[idx], VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
            } else {
                emit_sound(id, CHAN_WEAPON, "weapons/knife_hit1.wav", VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
            }

            if (g_BloodSpraySpr > 0 && g_BloodDropSpr > 0) {
                new iHit[3];
                for (new k = 0; k < 3; k++) iHit[k] = floatround(hitPos[k]);
                message_begin(MSG_PVS, SVC_TEMPENTITY, iHit);
                write_byte(TE_BLOODSPRITE);
                write_coord(iHit[0]);
                write_coord(iHit[1]);
                write_coord(iHit[2]);
                write_short(g_BloodSpraySpr);
                write_short(g_BloodDropSpr);
                write_byte(247);
                write_byte(10);
                message_end();
            }
        }
        return;
    }

    if ((pHit <= 0 || pHit > 32) && engfunc(EngFunc_PointContents, hitPos) != CONTENTS_SKY) {
        emit_sound(id, CHAN_WEAPON, "weapons/knife_hitwall1.wav", VOL_NORM, ATTN_NORM, 0, PITCH_NORM);

        new iHit[3];
        for (new k = 0; k < 3; k++) iHit[k] = floatround(hitPos[k]);

        message_begin(MSG_PVS, SVC_TEMPENTITY, iHit);
        write_byte(TE_SPARKS);
        write_coord(iHit[0]);
        write_coord(iHit[1]);
        write_coord(iHit[2]);
        message_end();

        new d = g_ShotDecals[random(5)];
        if (d > 0) {
            message_begin(MSG_BROADCAST, SVC_TEMPENTITY);
            write_byte(TE_WORLDDECAL);
            write_coord(iHit[0]);
            write_coord(iHit[1]);
            write_coord(iHit[2]);
            write_byte(d);
            message_end();
        }
    }
}

public on_playback_event(flags, invoker, eventid, Float:delay, Float:origin[3], Float:angles[3], Float:fparam1, Float:fparam2, iparam1, iparam2, bparam1, bparam2) {
    if (invoker >= 1 && invoker <= 32 && g_PlayerFireIdx[invoker] >= 0) {
        if ((get_gametime() - g_PlayerFireStamp[invoker]) <= 0.15) {
            return FMRES_SUPERCEDE;
        }
    }
    return FMRES_IGNORED;
}

bool:is_player_female(id) {
    new r = g_PlayerRole[id];
    if (r >= 0 && r < g_RoleCount) {
        return g_RoleIsFemale[r] == 1;
    }
    return false;
}

public on_emit_sound(ent, channel, const sample[], Float:volume, Float:attn, flags, pitch) {
    if (!sample[0]) return FMRES_IGNORED;

    // 1. CrossFire grenade bounce & explosion sounds
    if (containi(sample, "weapons/he_bounce") == 0) {
        emit_sound(ent, channel, SND_GRE_DROP, volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }
    if (containi(sample, "weapons/explode") == 0 || containi(sample, "weapons/hegrenade-") == 0) {
        emit_sound(ent, channel, SND_GRE_BOOM, volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }
    if (containi(sample, "weapons/pinpull") == 0) {
        emit_sound(ent, channel, SND_GRE_PIN, volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }

    if (ent < 1 || ent > 32 || !is_user_connected(ent)) return FMRES_IGNORED;

    // 2. Character death sounds (runs even when entity is dead/dying!)
    if (containi(sample, "player/die") == 0 || containi(sample, "player/death") == 0 || containi(sample, "player/pl_die") == 0) {
        new ov = pev(ent, pev_iuser3);
        if (ov == 1) {
            emit_sound(ent, channel, SND_ZOM_DIE, volume, attn, flags, pitch);
        } else if (ov == 2) {
            emit_sound(ent, channel, SND_TRM_DIE, volume, attn, flags, pitch);
        } else if (is_player_female(ent)) {
            emit_sound(ent, channel, SND_ROLE_DIE_F, volume, attn, flags, pitch);
        } else {
            emit_sound(ent, channel, SND_ROLE_DIE_M, volume, attn, flags, pitch);
        }
        return FMRES_SUPERCEDE;
    }

    if (!is_user_alive(ent)) return FMRES_IGNORED;

    // 3. Replace CS 1.6 male pain grunts for female characters
    if (containi(sample, "player/bhit_") == 0) {
        if (pev(ent, pev_iuser3) == 0 && is_player_female(ent)) {
            emit_sound(ent, channel, SND_ROLE_HIT_F, volume, attn, flags, pitch);
            return FMRES_SUPERCEDE;
        }
        return FMRES_IGNORED;
    }

    // 4. Melee sounds (humans & bots)
    if (containi(sample, "weapons/knife_") != 0) return FMRES_IGNORED;
    if (containi(sample, "hitwall") != -1) return FMRES_IGNORED;

    new ov = pev(ent, pev_iuser3);
    new bool:isDeploy = (containi(sample, "deploy") != -1);
    new bool:isHit = (containi(sample, "hit") != -1);
    new bool:isStab = (containi(sample, "stab") != -1);

    if (isDeploy) {
        if (ov == 1 || ov == 2) {
            emit_sound(ent, channel, SND_ZOM_SEL, volume, attn, flags, pitch);
            return FMRES_SUPERCEDE;
        }
        if (ov == 3) {
            emit_sound(ent, channel, SND_HERO_SEL, volume, attn, flags, pitch);
            return FMRES_SUPERCEDE;
        }
        new idx = g_PlayerBag[ent][3];
        if (idx >= 0 && idx < g_Count && g_WpnSelectSnd[idx][0]) {
            emit_sound(ent, channel, g_WpnSelectSnd[idx], volume, attn, flags, pitch);
            return FMRES_SUPERCEDE;
        }
        return FMRES_IGNORED;
    }

    if (ov == 1) {
        emit_sound(ent, channel, isHit ? SND_ZOM_HIT : (isStab ? SND_ZOM_STAB : SND_ZOM_ATK), volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }
    if (ov == 2) {
        emit_sound(ent, channel, isHit ? SND_TRM_HIT : (isStab ? SND_TRM_STAB : SND_TRM_ATK), volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }
    if (ov == 3) {
        emit_sound(ent, channel, isHit ? SND_HERO_HIT : (isStab ? SND_HERO_STAB : SND_HERO_ATK), volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }

    new idx = g_PlayerBag[ent][3];
    if (idx >= 0 && idx < g_Count && g_WpnShootSnd[idx][0]) {
        new snd[96];
        if (isHit && g_WpnHitSnd[idx][0]) copy(snd, charsmax(snd), g_WpnHitSnd[idx]);
        else if (isStab && g_WpnStabSnd[idx][0]) copy(snd, charsmax(snd), g_WpnStabSnd[idx]);
        else if (g_LastKnifeHeavy[ent] == 1 && g_WpnSwingSnd[idx][0]) copy(snd, charsmax(snd), g_WpnSwingSnd[idx]);
        else copy(snd, charsmax(snd), g_WpnShootSnd[idx]);
        emit_sound(ent, channel, snd, volume, attn, flags, pitch);
        return FMRES_SUPERCEDE;
    }
    return FMRES_IGNORED;
}

public on_gun_reload_pre(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id) || is_user_bot(id)) return HAM_IGNORED;

    new idx = resolve_weapon_idx(ent, id);
    if (idx < 0 || idx >= g_Count || g_WpnClip[idx] <= 0) return HAM_IGNORED;

    new clip = cs_get_weapon_ammo(ent);
    new csWpn = cs_get_weapon_id(ent);
    new bp = cs_get_user_bpammo(id, csWpn);
    if (clip >= g_WpnClip[idx] || bp <= 0) return HAM_SUPERCEDE;

    g_PreReloadEnt[id] = ent;
    g_PreReloadWpnIdx[id] = idx;
    g_PoolBeforeReload[id] = clip + bp;
    if (clip >= 6) {
        cs_set_weapon_ammo(ent, 1);
    }
    return HAM_IGNORED;
}

public on_gun_reload_post(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id) || is_user_bot(id)) return HAM_IGNORED;
    if (g_PreReloadEnt[id] != ent) return HAM_IGNORED;

    if (get_pdata_int(ent, 54, 4) == 1) {
        g_PendingReload[id] = 1;
        new idx = g_PreReloadWpnIdx[id];
        if (idx >= 0 && g_WpnReload[idx] >= 0.4) {
            set_pdata_float(id, 83, g_WpnReload[idx], 5);
            set_pdata_float(ent, 48, g_WpnReload[idx] + 0.1, 4);
        }
        if (idx >= 0 && g_WpnReloadSpr[idx] > 0) {
            new spr = (g_WpnReloadSpr[idx] == 2 && g_RedSmokeSpr > 0) ? g_RedSmokeSpr : g_SmokeSpr;
            if (spr > 0) {
                new Float:org[3], Float:vofs[3], Float:ang[3], Float:fwd[3], Float:right[3];
                pev(id, pev_origin, org);
                pev(id, pev_view_ofs, vofs);
                pev(id, pev_v_angle, ang);
                engfunc(EngFunc_MakeVectors, ang);
                global_get(glb_v_forward, fwd);
                global_get(glb_v_right, right);
                message_begin(MSG_ONE_UNRELIABLE, SVC_TEMPENTITY, _, id);
                write_byte(TE_SPRITE);
                write_coord(floatround(org[0] + vofs[0] + fwd[0] * 24.0 + right[0] * 5.0));
                write_coord(floatround(org[1] + vofs[1] + fwd[1] * 24.0 + right[1] * 5.0));
                write_coord(floatround(org[2] + vofs[2] + fwd[2] * 24.0 - 5.0));
                write_short(spr);
                write_byte(3);
                write_byte(195);
                message_end();
            }
        }
    } else if (g_PoolBeforeReload[id] > 0) {
        new csWpn = cs_get_weapon_id(ent);
        new bp = cs_get_user_bpammo(id, csWpn);
        new restored = g_PoolBeforeReload[id] - bp;
        if (restored >= 0) cs_set_weapon_ammo(ent, restored);
        g_PoolBeforeReload[id] = 0;
    }
    return HAM_IGNORED;
}

public on_gun_postframe(ent) {
    if (!pev_valid(ent)) return HAM_IGNORED;
    new id = get_pdata_cbase(ent, 41, 4);
    if (id < 1 || id > 32 || !is_user_alive(id) || is_user_bot(id)) return HAM_IGNORED;
    if ((pev(id, pev_button) & IN_ATTACK2) && try_gun_melee(id, ent)) {
        return HAM_IGNORED;
    }
    if (g_PendingReload[id] != 1 || g_PreReloadEnt[id] != ent) return HAM_IGNORED;

    if (get_pdata_int(ent, 54, 4) == 0) {
        g_PendingReload[id] = 0;
        new idx = g_PreReloadWpnIdx[id];
        new csWpn = cs_get_weapon_id(ent);
        if (idx >= 0 && idx < g_Count && g_PoolBeforeReload[id] > 0) {
            new total = g_PoolBeforeReload[id];
            new newClip = (total > g_WpnClip[idx]) ? g_WpnClip[idx] : total;
            new newBp = total - newClip;
            cs_set_weapon_ammo(ent, newClip);
            cs_set_user_bpammo(id, csWpn, newBp);
            server_print("[WEBHUD] AMMO|%d|%d|%d", id, csWpn, newBp);
        }
        g_PoolBeforeReload[id] = 0;
    }
    return HAM_IGNORED;
}

public on_take_damage(victim, inflictor, attacker, Float:damage, damagebits) {
    if (attacker < 1 || attacker > 32 || !is_user_alive(attacker)) {
        return HAM_IGNORED;
    }
    if (pev(attacker, pev_iuser3) >= 1) return HAM_IGNORED;
    new csWpn = get_user_weapon(attacker);
    if (damagebits & DMG_SLASH) return HAM_IGNORED;
    new slot = slot_from_cs_weapon(csWpn);
    if (slot >= 1 && slot <= 4) {
        new idx = g_PlayerBag[attacker][slot];
        if (idx >= 0 && g_WpnDmg[idx] != 1.0) {
            new mode[24];
            get_cvar_string("ck_mode", mode, charsmax(mode));
            new bool:isZ = (equali(mode, "TERMINATOR") || equali(mode, "nano_d"));
            new Float:mult = g_WpnDmg[idx];
            if (!isZ && mult > 3.2) mult = 3.2;
            if (isZ && slot == 1 && mult < 3.0) mult *= 1.35;
            SetHamParamFloat(4, damage * mult);
            return HAM_HANDLED;
        }
    }
    return HAM_IGNORED;
}

public on_take_damage_post(victim, inflictor, attacker, Float:damage, damagebits) {
    if (victim >= 1 && victim <= 32 && !is_user_bot(victim) && is_user_alive(victim) && damage >= 5.0) {
        new Float:now = get_gametime();
        if (now >= g_NextHurtVoice[victim]) {
            g_NextHurtVoice[victim] = now + 0.85;
            server_print("[WEBHUD] ROLEVOICE|%d|hurt|%d", victim, floatround(damage));
        }
    }
    if (attacker >= 1 && attacker <= 32 && victim >= 1 && victim <= 32 && attacker != victim && is_user_alive(attacker) && damage >= 8.0) {
        new csWpn = get_user_weapon(attacker);
        new slot = slot_from_cs_weapon(csWpn);
        if (slot >= 1 && slot <= 4) {
            new idx = g_PlayerBag[attacker][slot];
            if (idx >= 0 && idx < g_Count && g_WpnIsVip[idx]) {
                new Float:vOrg[3], iPos[3];
                pev(victim, pev_origin, vOrg);
                iPos[0] = floatround(vOrg[0]);
                iPos[1] = floatround(vOrg[1]);
                iPos[2] = floatround(vOrg[2] + 16.0);
                message_begin(MSG_PVS, SVC_TEMPENTITY, iPos);
                write_byte(TE_SPARKS);
                write_coord(iPos[0]);
                write_coord(iPos[1]);
                write_coord(iPos[2]);
                message_end();
            }
        }
    }
    return HAM_IGNORED;
}

public grenade_throw(id, greindex, wId) {
    if (id >= 1 && id <= 32) {
        g_GrePinAnim[id] = 0;
        if (!is_user_bot(id)) {
            message_begin(MSG_ONE_UNRELIABLE, SVC_WEAPONANIM, _, id);
            write_byte(2);
            write_byte(0);
            message_end();
            emit_sound(id, CHAN_WEAPON, SND_GRE_THROW, VOL_NORM, ATTN_NORM, 0, PITCH_NORM);
            new teamNum = (cs_get_user_team(id) == CS_TEAM_T) ? 1 : 2;
            server_print("[WEBHUD] GRETHROW|%d|%d|%d", id, wId, teamNum);
        }
    }
    if (pev_valid(greindex)) {
        new idx = (id >= 1 && id <= 32) ? g_PlayerBag[id][4] : -1;
        if (idx >= 0 && idx < g_Count && g_WpnWorld[idx][0]) {
            engfunc(EngFunc_SetModel, greindex, g_WpnWorld[idx]);
        }
        new r = 255, g = 80, b = 30;
        if (wId == CSW_FLASHBANG) { r = 170; g = 230; b = 255; }
        else if (wId == CSW_SMOKEGRENADE) { r = 120; g = 235; b = 160; }
        set_pev(greindex, pev_renderfx, kRenderFxGlowShell);
        new Float:col[3];
        col[0] = float(r);
        col[1] = float(g);
        col[2] = float(b);
        set_pev(greindex, pev_rendercolor, col);
        set_pev(greindex, pev_rendermode, kRenderNormal);
        set_pev(greindex, pev_renderamt, 8.0);
        if (g_TrailSpr > 0) {
            message_begin(MSG_BROADCAST, SVC_TEMPENTITY);
            write_byte(TE_BEAMFOLLOW);
            write_short(greindex);
            write_short(g_TrailSpr);
            write_byte(18);
            write_byte(6);
            write_byte(r);
            write_byte(g);
            write_byte(b);
            write_byte(225);
            message_end();
        }
    }
}

public on_player_killed(victim, attacker, shouldgib) {
    if (victim >= 1 && victim <= 32) {
        cancel_pending_melee(victim);
    }
    if (victim >= 1 && victim <= 32 && !is_user_bot(victim)) {
        server_print("[WEBHUD] ROLEVOICE|%d|death|0", victim);
    }
    new mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    if (!equali(mode, "td") || !get_pcvar_num(g_CvarTdm)) return HAM_IGNORED;
    if (victim >= 1 && victim <= 32 && is_user_connected(victim)) {
        new Float:delay = get_pcvar_float(g_CvarRespawnDelay);
        if (delay < 0.5) delay = 0.5;
        if (!is_user_bot(victim)) {
            server_print("[WEBHUD] RESPAWN|%d|%.1f", victim, delay);
        }
        remove_task(TASK_RESPAWN + victim);
        set_task(delay, "task_respawn", TASK_RESPAWN + victim);
    }
    return HAM_IGNORED;
}

public task_respawn(taskId) {
    new id = taskId - TASK_RESPAWN;
    if (!is_user_connected(id) || is_user_alive(id)) return;
    new mode[24];
    get_cvar_string("ck_mode", mode, charsmax(mode));
    if (!equali(mode, "td") || !get_pcvar_num(g_CvarTdm)) return;
    new CsTeams:t = cs_get_user_team(id);
    if (t != CS_TEAM_T && t != CS_TEAM_CT) {
        new wantTeam = get_wanted_team(id);
        cs_set_user_team(id, wantTeam == 1 ? CS_TEAM_T : CS_TEAM_CT);
        t = cs_get_user_team(id);
    }
    if (t == CS_TEAM_T || t == CS_TEAM_CT) {
        force_clear_spectator_and_spawn(id);
        if (!is_user_alive(id)) {
            set_task(0.4, "task_respawn", TASK_RESPAWN + id);
        }
    }
}
