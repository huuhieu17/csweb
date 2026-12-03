// SuicSetPlayerGod
// 目的: 让一个玩家处于无敌状态
// 参数信息:
// uid: 目标玩家实体索引
// god: 是否无敌（0：关闭无敌，1：开启无敌）
native SuicSetPlayerGod(uid,god);

// SuicRespawnPlayer
// 目的: 复活一个玩家
// 参数信息:
// uid: 目标玩家实体索引
// type: 是否随机复活点（0：默认复活点，1：随机复活点）
native SuicRespawnPlayer(uid,type = 0);

// SuicGetPlayerTeam
// 目的: 获取玩家阵营（1为潜伏者，2为保卫者）
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerTeam(uid);

// SuicSetPlayerTeam
// 目的: 设置玩家阵营
// 参数信息:
// uid: 目标玩家实体索引
// team: 需要设定玩家的阵营（1为潜伏者，2为保卫者）
native SuicSetPlayerTeam(uid,team);

// SuicGetRandomPlayer
// 目的: 根据玩家阵营随机取出一个玩家
// 参数信息:
// team: 目标阵营（1为潜伏者，2为保卫者，0为全部阵营）
native SuicGetRandomPlayer(team);

// SuicGetPlayerRoleNow
// 目的: 获取指定玩家当前的角色名等图显相关信息
// 参数信息:
// uid: 目标玩家实体索引
// roleModel: 所用角色模型
// roleName: 所用角色名称
// roleChart: 所用角色图显
native SuicGetPlayerRoleNow(uid,roleModel[],roleName[],roleChart[]);

// SuicSetShowChart
// 目的: 设置玩家是否显示人显
// 参数信息:
// uid: 目标玩家实体索引
// type: 开关（0：不显示，1：显示，默认开启）
native SuicSetShowChart(uid,type);

// SuicGetShowChart
// 目的: 获取玩家是否显示人显
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetShowChart(uid);

// SuicInitShowChart
// 目的: 刷新玩家人显
// 参数信息:
// uid: 目标玩家实体索引
native SuicInitShowChart(uid);

// SuicGetPlayerRoleLang
// 目的: 获取指定玩家当前的角色语种等相关信息
// 参数信息:
// uid: 目标玩家实体索引
// roleLang: 所用角色语种
// roleSex: 所用角色性别
// langDir: 所用角色语音目录
native SuicGetPlayerRoleLang(uid,roleLang[],roleSex[],langDir[]);

// SuicSetPlayerModel
// 目的: 设置玩家模型
// 参数信息:
// uid: 目标玩家实体索引
// model: 需要设定玩家的模型名
native SuicSetPlayerModel(uid,const model[]);

// SuicGetObservId
// 目的: 获取指定玩家当前观察着的玩家id
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetObservId(uid);

// SuicGetPlayerAimer
// 目的: 获取指定玩家当前瞄准着的玩家id
// 参数信息:
// uid: 目标玩家实体索引
// tr: tr句柄（通过create_tr2()函数创建）
native SuicGetPlayerAimer(uid,tr);

// SuicSetPlayerNotAttack
// 目的: 设置一个玩家无法攻击（无法产生伤害）
// 参数信息:
// uid: 目标玩家实体索引
native SuicSetPlayerNotAttack(uid);

// SuicGetPlayerRoleSpeed
// 目的: 获取指定玩家当前的移动速度（坠落等速度）
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerRoleSpeed(uid);

// SuicGetRoundTime
// 目的: 获取本回合剩余时间（秒）
native SuicGetRoundTime();

// SuicGetRoundNum
// 目的: 获取一共设定多少回合结束游戏
native SuicGetRoundNum();

// SuicInitTeamData
// 目的: 重新统计队伍数据情况（特殊情况下需要立刻重置统计）
native SuicInitTeamData();

// SuicGetTeamData
// 目的: 获取队伍数据情况
// 参数信息:
// team: 获取的队伍（1：潜伏者，2：保卫者）
// type: 获取的参数（1：队伍得分（胜利回合），2：队伍总人数，3：队伍活着的人数）
native SuicGetTeamData(team,type);

// SuicGetPlayerData
// 目的: 获取玩家数据情况
// 参数信息:
// uid: 获取的玩家实体索引
// type: 获取的参数（1：杀敌数，2：死亡数）
native SuicGetPlayerData(uid,type);

// SuicGetMaxKiller
// 目的: 获取杀敌数最大的玩家（金色ACE）
// 参数信息:
native SuicGetMaxKiller();

// SuicGetAcePlayer
// 目的: 通过玩家索引获取是否为银色ACE
// 参数信息:
// uid: 获取的玩家实体索引
native SuicGetAcePlayer(uid);

// SuicGetRoundAcePlayer
// 目的: 获取本回合杀敌数最大的玩家
// 参数信息:
native SuicGetRoundAcePlayer();

// SuicGetRevenger
// 目的: 通过玩家索引获取仇人
// 参数信息:
// uid: 获取的玩家实体索引（你要获取谁的仇人，就写谁的uid）
native SuicGetRevenger(uid);

// SuicGetRevengerWeapon
// 目的: 通过玩家索引获取仇人的武器信息
// 参数信息:
// uid: 获取的玩家实体索引
// weaponName：获取仇人的武器名
// weapon: 获取仇人的武器
native SuicGetRevengerWeapon(uid,weaponName[],weapon[]);

// SuicGetBotType
// 目的: 获取BOT类型信息
// 参数信息:
// uid: 获取的BOT实体索引
// typeName: 获取的参数键值（类型名称，即配置项参数的节点名）
native SuicGetBotType(uid,typeName[]);

// SuicGetBotWeapon
// 目的: 获取BOT的武器设置
// 参数信息:
// uid: 获取的BOT实体索引
// wpnType: 需要获取的武器类型
// wpnName: 获取到的武器节点名称（武器模块中武器的模型名称，主键）
native SuicGetBotWeapon(uid,wpnType,wpnName[]);