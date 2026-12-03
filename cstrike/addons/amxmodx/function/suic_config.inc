// 加载CS系统模块
#include <amxmodx>
#include <fakemeta>
#include <fakemeta_util>
#include <hamsandwich>
#include <cstrike>
#include <xs>
#include <engine>
#include <orpheu>
#include <orpheu_stocks>
#include <orpheu_advanced> 
#include <orpheu_memory>

// 加载CK2.0模块
#include "../function/suic_system.inc"
#include "../function/suic_weapon.inc"
#include "../function/suic_role.inc"
#include "../function/suic_nano.inc"

// 定义参数
#define pluginName "SUIC_SYSTEM"
#define pluginVersion "2.0.0"
#define pluginAuthor "SUIC|ComingDemon"

// 定义杀敌类型
#define kill_knife 1
#define kill_axe 2
#define kill_he 3
#define kill_hs 4
#define kill_hsg 5
#define kill_ws 6
#define kill_whs 7
#define kill_whsg 8
#define kill_c4 9
#define kill_c4d 10

// 定义武器参数属性
#define data_wpn_all 0
#define data_wpn_copyDamage 1
#define data_wpn_knockback 2
#define data_wpn_clip 3
#define data_wpn_moderator 4
#define data_wpn_moveSpeed 5

// 定义不允许加载的武器类型
#define no_wpn_minor 1
#define no_wpn_throw 2
#define no_wpn_rifle 3
#define no_wpn_snipe 4
#define no_wpn_shotgun 5

// 角色配置项文件路径
#define roleConfig "SUIC_CONFIG/SYSTEM/SUIC_ROLE.RC"

// 机器人配置项文件路径
#define botConfig "SUIC_CONFIG/SYSTEM/SUIC_BOT.RC"

// 姓名配置项文件路径
#define nameConfig "SUIC_CONFIG/SYSTEM/SUIC_NAME.RC"

// 武器配置项文件路径
#define mainWeaponConfig "SUIC_CONFIG/SYSTEM/SUIC_WEAPON_MAIN.RC"
#define minorWeaponConfig "SUIC_CONFIG/SYSTEM/SUIC_WEAPON_MINOR.RC"
#define nearWeaponConfig "SUIC_CONFIG/SYSTEM/SUIC_WEAPON_NEAR.RC"
#define throwWeaponConfig "SUIC_CONFIG/SYSTEM/SUIC_WEAPON_THROW.RC"

// 生化角色配置项文件路径
#define nanoConfig "SUIC_CONFIG/SYSTEM/SUIC_NANO.RC"

// 英雄角色配置项文件路径
#define heroConfig "SUIC_CONFIG/SYSTEM/SUIC_HERO.RC"

// 补给箱配置项文件路径
#define supplyConfig "SUIC_CONFIG/SYSTEM/SUIC_SUPPLY.RC"

// 补给箱配置项文件路径
#define skillConfig "SUIC_CONFIG/SYSTEM/SUIC_SKILL.RC"

// 配置项类型
#define dataInt 1
#define dataFloat 2
#define dataString 3
#define dataIntArray 4
#define dataFloatArray 5

// 各项任务通道
#define playerCurBagTask 10010
#define playerCurWpnTask 10086
#define playerCurHandTask 11000
#define playerCurObservableTask 11100
#define playerKillLogTask 11200
#define playerConfigForceTask 11300
#define playerSaveWpnTask 11400
#define playerRespawnTask 11500
#define playerWpnSpawnTask 11600
#define playerRespawnGuardTask 11700
#define playerChangeNameTask 11800
#define playerChangeRoleTask 11900
#define playerChangeAlphaTask 11200
#define playerChangeModelTask 11300
#define playerPlaySoundTask 11400
#define playerPlayNanoTask 11500
#define playerPlaySkillTask 11600
#define playerPlayRadarTask 11700

// 调试输出uid
#define debugUid new message[64];format(message,63,"输出的uid为：%d。",uid);SuicClientPrint(0,message);

// 各项内置通道
#define bombTarget 1 //请保留1-4做为地图标记
#define bombDrop 5
#define supplyBoxChannel 6 //请保留6-18做为补给箱标记

// 枚举传输客户端数据
#define	CLIENT_CROSSADD 0