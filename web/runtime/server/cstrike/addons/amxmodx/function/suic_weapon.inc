// SuicSetWeaponStatus
// 目的: 启动游戏时不允许加载的武器类型（在plugin_precache()中载入）
// 参数信息:
// weaponType: 拒绝载入的武器类型（1：手枪，2：投掷，3：步枪，4：狙击枪，5：霰弹枪）
native SuicSetWeaponStatus(weaponType);

// SuicSetKillLogDamageMax
// 目的: 设置战术统计上最大的伤害值
// 参数信息:
// damage: 系统默认为100，函数执行默认为0（不限制）
native SuicSetKillLogDamageMax(damage = 0);

// SuicSetShowMultiKill
// 目的: 是否显示连杀图标（图标和语音，不包含右上角提示）
// 参数信息:
// show: 系统默认为1，函数执行默认为0（不显示）
native SuicSetShowMultiKill(show = 1);

// SuicSetKillMsgColor
// 目的: 设置右上角杀敌滚播文字颜色
// 参数信息:
// team: 1：潜伏者，2：保卫者
// type: 参考suic_system.inc中的右上角filp颜色定义
// （1为潜伏者在前，2为潜伏者在后，3为前后都是潜伏者，4为前后都是保卫者,5为人类在前，6为人类在后，7为前后都是人类）
native SuicSetKillMsgColor(team,type);

// SuicGetPlayerBagCur
// 目的: 获取指定玩家当前的是否允许换背包
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerBagCur(uid);

// SuicSetPlayerBagCur
// 目的: 设置指定玩家当前的是否允许换背包
// 参数信息:
// uid: 目标玩家实体索引
// status: 为0表示禁止，为1表示允许
native SuicSetPlayerBagCur(uid,status);

// SuicSetPlayerBuyZone
// 目的: 设置指定玩家允许全图换背包
// 参数信息:
// uid: 目标玩家实体索引
// status: 为0表示禁止，为1表示允许
native SuicSetPlayerBuyZone(uid,status);

// SuicGetPlayerBagNow
// 目的: 获取指定玩家当前的背包号
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerBagNow(uid);

// SuicStripWpn
// 目的: 让指定玩家的武器丢失
// 参数信息:
// uid: 目标玩家实体索引
// slot: 需要丢到的武器槽位，为0表示全部丢失
native SuicStripWpn(uid,slot);

// SuicChangeWpnData
// 目的: 改变玩家武器参数
// 参数信息:
// uid: 目标玩家实体索引
// type: 需要变更的武器属性类型，为0表示所有类型（1：攻击力，2：击退力，3：弹夹数量，4：黏性，5：移动速度）
// multiple: 需要变更的武器属性倍率
native SuicChangeWpnData(uid,type,Float:multiple = 1.0);

// SuicSetIsKnockback
// 目的: 是否允许武器击退
// 参数信息:
// type: 默认为0，0表示不启动，1表示启动，参数默认为1
native SuicSetIsKnockback(type = 1);

// SuicGetWpnSlot
// 目的: 根据武器名称获取武器槽位
// 参数信息:
// wpn: 武器模型名称
native SuicGetWpnSlot(wpn[]);

// SuicGiveWpn
// 目的: 让指定玩家拥有一把武器
// 参数信息:
// uid: 目标玩家实体索引
// wpn: 武器模型名称
native SuicGiveWpn(uid,wpn[]);

// SuicSetNoWpnTeam
// 目的: 让队伍无法捡起地面上的武器
// 参数信息:
// team: 目标队伍（0：全部，1：潜伏者，2：保卫者，其他值表示取消该设定，当type为1时，这里输入玩家UID）
// type: 设置的类型（0：队伍，1：玩家UID，当type = 2时，表示取消玩家的限制设定）
native SuicSetNoWpnTeam(team,type = 0);
native SuicSetNoDamageTeam(team,type = 0);
native SuicSetPlayStarTeam(team,type = 0);

// SuicGetNoWpnTeam
// 目的: 获取无法捡起地面武器的队伍（0：全部，1：潜伏者，2：保卫者）
// 参数信息:
// type: 获取的类型（0：队伍，1：玩家UID）
native SuicGetNoWpnTeam(type = 0);
native SuicGetNoDamageTeam(type = 0);
native SuicGetPlayStarTeam(type = 0);

// SuicGetPlayerWpnSave
// 目的: 获取指定玩家当前的身上的武器
// 参数信息:
// uid: 目标玩家实体索引
// nowWpn_1: 玩家当前主要武器
// nowWpn_2: 玩家当前次要武器
// nowWpn_3: 玩家当前近战武器
// nowWpn_4: 玩家当前投掷武器
// nowWpn_5: 玩家当前爆破武器
native SuicGetPlayerWpnSave(uid,nowWpn_1[],nowWpn_2[],nowWpn_3[],nowWpn_4[],nowWpn_5[]);

// SuicGetPlayerWpnNow
// 目的: 获取指定玩家当前的手上的武器
// 参数信息:
// uid: 目标玩家实体索引
// nowWpn: 玩家当前武器模型
// nowName: 玩家当前武器名
native SuicGetPlayerWpnNow(uid,nowWpn[],nowName[]);

// SuicGetKillWpn
// 目的: 获取指定玩家杀敌的模型名和中文名
// 参数信息:
// uid: 目标玩家实体索引
// killWpn: 玩家杀敌的武器模型
// killWpnName: 玩家杀敌的武器名称
// killType: 获取武器类型，手雷为4，其他类型不填
native SuicGetKillWpn(uid,killWpn[],killWpnName[],killType = 1);

// SuicGetC4Id
// 目的: 获取C4实体id
native SuicGetC4Id();

// SuicIsObstacle
// 目的: 获取2个实体之间是否有障碍物，注意返回0才表示有障碍物
// 参数信息:
// uid1: 目标1玩家实体索引
// uid2: 目标2玩家实体索引
native SuicIsObstacle(uid1,uid2);

// SuicIsViewCone
// 目的: 获取指定实体在玩家的二维朝向角度（返回0-180度角度，0表示对着实体，180表示背对着实体）
// 参数信息:
// uid1: 目标1玩家实体索引
// uid2: 目标2玩家实体索引
native SuicIsViewCone(uid1,uid2);

// SuicGetWpnName
// 目的: 根据武器模型查找武器名称
// 参数信息:
// szModel: 需要查找的武器模型
// szName: 返回的武器名称
native SuicGetWpnName(szModel[],szName[]);

// SuicGetWeaponId
// 目的: 根据武器原型名称获取武器id（仅用于CS原型）
// 参数信息:
// uid: 目标玩家实体索引
// weaponName: 武器原型名称
native SuicGetWeaponId(const weaponName[]);

// SuicGetPlayerDamageData
// 目的: 获取玩家1给玩家2造成的损伤
// 参数信息:
// uid1: 目标1玩家实体索引
// damager: 目标2玩家实体索引
native SuicGetPlayerDamageData(uid,damager);

// SuicSetPlayerDamageData
// 目的: 设置玩家1给玩家2造成的损伤（仅用于查看损伤日志）
// 参数信息:
// uid1: 目标1玩家实体索引
// damager: 目标2玩家实体索引
// damage: 损伤值
native SuicSetPlayerDamageData(uid,damager,damage);

// SuicGetPlayerDamageType
// 目的: 获取玩家1给玩家2造成的损伤类型（0：没杀死，1：普通击杀，2：爆头击杀，3：近身击杀）
// 参数信息:
// uid1: 目标1玩家实体索引
// damager: 目标2玩家实体索引
native SuicGetPlayerDamageType(uid,damager);

// SuicSetPlayerDamageType
// 目的: 设置玩家1给玩家2造成的损伤类型（仅用于查看损伤日志）
// 参数信息:
// uid1: 目标1玩家实体索引
// damager: 目标2玩家实体索引
// type: 损伤类型（0：没杀死，1：普通击杀，2：爆头击杀，3：近身击杀）
native SuicSetPlayerDamageType(uid,damager,type);