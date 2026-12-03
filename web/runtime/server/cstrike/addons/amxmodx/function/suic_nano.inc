// SuicSetPlayerChange
// 目的: 设置玩家是否允许变更
// 参数信息:
// uid: 目标玩家实体索引
// type: 变更类型（1：生化幽灵，2：人类英雄）
// value: 开关（0：不允许，1：允许）
native SuicSetPlayerChange(uid,type,value);

// SuicGetPlayerChange
// 目的: 获取玩家是否允许变更
// 参数信息:
// uid: 目标玩家实体索引
// type: 变更类型（1：生化幽灵，2：人类英雄）
native SuicGetPlayerChange(uid,type);

// SuicSetPlayerNano
// 目的: 让一个玩家成为一个幽灵
// 参数信息:
// uid: 目标玩家实体索引
// nanoName: 幽灵名称
native SuicSetPlayerNano(uid,const nanoName[]);

// SuicSetNanoSkill
// 目的: 是否允许生化幽灵使用技能
// 参数信息:
// type: 0表示不允许，1表示允许（默认为1）
native SuicSetNanoSkill(type = 0);

// SuicGetPlayerNanoSex
// 目的: 获取当前幽灵性别（0表示不是幽灵，1表示是男性，2表示是女性）
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerNanoSex(uid);

// SuicGetPlayerNanoNow
// 目的: 获取指定玩家当前的幽灵名等图显相关信息
// 参数信息:
// uid: 目标玩家实体索引
// nanoModel: 所用幽灵模型
// nanoName: 所用幽灵名称
// nanoChart: 所用幽灵图显
native SuicGetPlayerNanoNow(uid,nanoModel[],nanoName[],nanoChart[]);

// SuicGetNanoWeapon
// 目的: 获取指定生化幽灵的武器
// 参数信息:
// uid: 目标玩家实体索引
// nanoModel: 幽灵模型
// nanoWeapon: 获取到的武器名称
native SuicGetNanoWeapon(nanoModel[],nanoWeapon[]);

// SuicSetPlayerHuman
// 目的: 让一个玩家变回人类
// 参数信息:
// uid: 目标玩家实体索引
native SuicSetPlayerHuman(uid);

// SuicSetPlayerHero
// 目的: 让一个玩家成为一个英雄
// 参数信息:
// uid: 目标玩家实体索引
// heroName: 英雄名称
native SuicSetPlayerHero(uid,const heroName[]);

// SuicGetPlayerHeroSex
// 目的: 获取当前英雄性别（0表示不是英雄，1表示是男性，2表示是女性）
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerHeroSex(uid);

// SuicGetPlayerHeroNow
// 目的: 获取指定玩家当前的英雄名等图显相关信息
// 参数信息:
// uid: 目标玩家实体索引
// heroModel: 所用英雄模型
// heroName: 所用英雄名称
// heroChart: 所用英雄图显
native SuicGetPlayerHeroNow(uid,heroModel[],heroName[],heroChart[]);

// SuicSetPlayerCloth
// 目的: 设置玩家拥有防化服
// 参数信息:
// uid: 目标玩家实体索引
// num: 防化服数量
native SuicSetPlayerCloth(uid,num = 1);

// SuicGetPlayerCloth
// 目的: 获取玩家拥有防化服
// 参数信息:
// uid: 目标玩家实体索引
native SuicGetPlayerCloth(uid);

// SuicCreateSupplyBox
// 目的: 随机创建一个补给箱
// 参数信息:
// isSound: 是否播放音效（创建时会出现飞机声那玩意儿，默认为1）
native SuicCreateSupplyBox(isSound = 1);

// SuicRemoveSupplyBox()
// 目的: 销毁所有补给箱
native SuicRemoveSupplyBox();