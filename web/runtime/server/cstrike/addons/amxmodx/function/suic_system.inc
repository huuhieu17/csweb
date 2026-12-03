// SuicSetMode
// 目的: 设置当前模式
// 参数信息:
// mode: 需要设置的模式名称
native SuicSetMode(const mode[]);

// SuicGetMode
// 目的: 获取当前模式
// 参数信息:
// mode: 获取模式名称后存储的字符串
native SuicGetMode(const mode[]);

// SuicDebug
// 目的: 在控制台进行输出
// 参数信息:
// text: 输出内容
native SuicDebug(const text[]);

// SuicAlert
// 目的: 在windows系统上进行弹窗
// 参数信息:
// uid: 目标玩家实体索引
// title: 弹窗标题
// content: 弹窗内容
native SuicAlert(uid,const title[],const content[]);

// SuicGetConfigParam
// 目的: 读配置项文件
// 参数信息:
// lpNodeName: 配置节名
// lpKeyName: 配置项名
// lpDefault: 默认值 (读取失败时使用此字符串)
// lpFileName: 文件名
// lpType: 参数类型（1：数字，2：浮点，3：字符串，4：数字数组，5：浮点数组）
native SuicGetConfigParam(const lpNodeName[],const lpKeyName[],const lpDefault[],const lpFileName[],lpType,any:...);

// SuicPlayWav
// 目的: 播放音效
// 参数信息:
// uid: 目标玩家实体索引
// file: 音效文件，需要加.wav后缀（请先自行缓存，可以往官方提供的缓存配置里面追加内容）
// type: 播放类型（1和2，如果需要一次性播放2个音效，请分开，防止冲突，默认为1）
native SuicPlayWav(uid,const file[],type = 1);

// SuicPlayMp3
// 目的: 播放音乐
// 参数信息:
// uid: 目标玩家实体索引
// file: 音效文件，需要加.mp3后缀（无需缓存）
// loop: 是否循环播放（默认为0，写1表示循环播放，写2表示终止播放[这时候参数2写空值即可]）
native SuicPlayMp3(uid,const file[],loop = 0);

// SuicEntityWav
// 目的: 实体播放音效
// 参数信息:
// entity: 目标实体索引
// file: 音效文件，需要加.wav后缀（请先自行缓存，可以往官方提供的缓存配置里面追加内容）
// volume: 音效音量（1-100）
// attenuation: 范围衰减（1-300）
// channel: 通道（1为武器通道，2为无线电通道，3为道具通道，4为实体通道，指该音效通过什么通道播放给玩家，默认为4）
native SuicEntityWav(entity,const file[],volume,attenuation,channel = 4);

// SuicDrawMessageBox
// 目的: 在屏幕上右上角绘制一个提示框
// 参数信息:
// uid: 目标玩家实体索引
// message: 提示内容（换行请用^n，最多支持2行，否则会溢出，内容请勿过长）
// isSound: 是否播放提示音（默认为0，表示不播放，写1表示播放：嘀嘀~）
native SuicDrawMessageBox(uid,const message[],isSound = 0);

// SuicDrawChatMsg
// 目的: 绘制左下角聊天信息（只支持2段内容，不支持换行）
// 参数信息:
// uid: 目标玩家实体索引
// name：发信息者名称
// nameColor: 名称颜色（0：默认，1：系统黄，2：系统蓝，3：系统紫，4：浅灰，5：灰色，6：明灰，7：纯红，8：保卫蓝，9：潜伏赭）
// message：发送的消息内容
// messageColor: 消息颜色（0：默认，1：系统黄，2：系统蓝，3：系统紫，4：浅灰，5：灰色，6：明灰，7：纯红，8：保卫蓝，9：潜伏赭）
native SuicDrawChatMsg(uid,const name[],nameColor,const message[],messageColor);

// SuicClientPrint
// 目的: 绘制左下角系统信息
// 参数信息:
// uid: 目标玩家实体索引
// message：传输的消息内容
// messageColor: 消息颜色（0：默认，1：系统黄，2：系统蓝，3：系统紫，4：浅灰，5：灰色，6：明灰，7：纯红，8：保卫蓝，9：潜伏赭）
native SuicClientPrint(uid,const message[],messageColor = 0);

// SuicShowRadar
// 目的: 显示战术雷达
// 参数信息:
// uid: 目标玩家实体索引
native SuicShowRadar(uid);

// SuicHideRadar
// 目的: 隐藏战术雷达
// 参数信息:
// uid: 目标玩家实体索引
native SuicHideRadar(uid);

// SuicDrawRadarPlayer
// 目的: 在战术雷达上标记玩家
// 参数信息:
// uid: 目标玩家实体索引
// iTeam: 目标玩家所在队伍
// playerId: 标记玩家实体索引
// playerTeam: 标记玩家所在队伍（目标玩家和标记玩家的队伍相同时才会被显示）
// file：显示图片（请放置OVERVIEW目录下，不需要加.tif后缀）
// r,g,b,alpha: 红/绿/蓝/不透明度, 范围 0~255
// holdTime: 标记显示时间，0表示永久显示
native SuicDrawRadarPlayer(uid,iTeam,playerId,playerTeam,const file[],r,g,b,alpha,Float:holdTime);

// SuicDrawRadarAll
// 目的: 在战术雷达上标记队伍玩家
// 参数信息:
// uid: 目标玩家实体索引
// iTeam: 玩家队伍，写0表示显示所有人
native SuicDrawRadarAll(uid,iTeam = 0);

// SuicRemoveRadarPlayer
// 目的: 在战术雷达上移除玩家
// 参数信息:
// uid: 目标玩家实体索引
// playerId: 标记玩家实体索引
native SuicRemoveRadarPlayer(uid,playerId);

// SuicDrawRadarEntity
// 目的: 在战术雷达上标记实体
// 参数信息:
// uid: 目标玩家实体索引
// x,y: 分别对应在雷达上的平面坐标
// file：显示图片（请放置OVERVIEW目录下，不需要加.tif后缀）
// r,g,b,alpha: 红/绿/蓝/不透明度, 范围 0~255
// holdTime: 标记显示时间，0表示永久显示
// channel: 取值范围为 1~16
native SuicDrawRadarEntity(uid,x,y,const file[],r,g,b,alpha,Float:holdTime,cancel);

// SuicRemoveRadarEntity
// 目的: 在战术雷达上移除实体
// 参数信息:
// uid: 目标玩家实体索引
// cancel: 需要移除的实体标记通道
native SuicRemoveRadarEntity(uid,cancel);

// SuicDrawCenterMessage
// 目的: 在屏幕上中间绘制全局文字提示
// 参数信息:
// uid: 目标玩家实体索引
// message：文本内容（换行请用^n，最多支持3行，内容请勿过长）
// r: 文本R颜色值
// g：文本G颜色值
// b: 文本B颜色值
// holdTime: 文字的显示时间（单位：秒。选填，不写则表示4秒）
native SuicDrawCenterMessage(uid,const message[],r,g,b,Float:holdTime = 4.0);

// SuicDrawCenterTips
// 目的: 在屏幕上方绘制文字提示（大字）
// 参数信息:
// uid: 目标玩家实体索引
// message：文本内容
// y：文本的Y轴坐标
// r,g,b：文本的RGB色值
// channel：文本的通道（1-10）
// holdTime: 文字的显示时间（单位：秒。选填，不写则表示3秒）
native SuicDrawCenterTips(uid,const message[],y,r,g,b,channel,Float:holdTime = 3.0);

// SuicDrawCenterHelp
// 目的: 在屏幕上方绘制文字提示（小字）
// 参数信息:
// uid: 目标玩家实体索引
// message：文本内容
// y：文本的Y轴坐标
// r,g,b：文本的RGB色值
// channel：文本的通道（1-10）
// holdTime: 文字的显示时间（单位：秒。选填，不写则表示3秒）
native SuicDrawCenterHelp(uid,const message[],y,r,g,b,channel,Float:holdTime = 3.0);

// SuicDrawCenterTif
// 目的: 在屏幕上中间绘制全局图片提示
// 参数信息:
// uid: 目标玩家实体索引
// file：显示图片（请放置HELP目录下，不需要加.tif后缀）
// holdTime: 图片的显示时间（单位：秒。选填，不写则表示4秒）
native SuicDrawCenterTif(uid,const file[],Float:holdTime = 4.0);

// SuicDrawMvp
// 目的: 在屏幕上中间绘制本场MVP显示
// 参数信息:
// uid: 目标玩家实体索引
// file：显示图片（请放置HELP目录下，不需要加.tif后缀）
// showName：MVP人的名字
// holdTime: 图片的显示时间（单位：秒。选填，不写则表示4秒）
native SuicDrawMvp(uid,const file[],const showName[],Float:holdTime = 4.0);

// SuicDrawText
// 目的: 在屏幕上绘制文字
// 参数信息:
// uid: 目标玩家实体索引
// x,y: 分别对应水平位置和垂直位置（像素）
// text: 要绘制的文字
// r,g,b,alpha: 红/绿/蓝/不透明度, 范围 0~255
// size: 文字字号，(以windows的字号为准，72为最大号)
// style: 字体风格，0没有风格，1为加粗，2为斜体，3为斜体加粗，4为下划线，8为删除线，9为描边
// trace: 是否描边，0不描边，1为描边
// holdTime: 文字显示时间，0表示永久显示
// action: 动画效果，0为没有动画；1为渐隐动画；2为渐现动画
// actionTime: 动画效果的持续时间
// center: 居中，1为X轴居中，2为Y轴居中，3为全部居中
// channel: 取值范围为 0~512
native SuicDrawText(uid,x,y,const text[],r,g,b,alpha,size,style,trace,Float:holdTime,action,Float:actionTime,center,channel);

// SuicRemoveText
// 目的: 销毁一个已经绘制的文字
// 参数信息:
// uid: 目标玩家实体索引
// channel: 需要销毁的文字通道
native SuicRemoveText(uid,channel);

// SuicDrawTif
// 目的: 在屏幕上绘制tif图片
// 参数信息:
// uid: 目标玩家实体索引
// x,y: 分别对应水平位置和垂直位置（像素）
// file: 图片名称（无需带.tif后缀）
// r,g,b,alpha: 红/绿/蓝/不透明度, 范围 0~255
// holdTime: 图片显示时间，0表示永久显示
// action: 动画效果，0为没有动画；1为渐隐动画；2为渐现动画
// actionTime: 动画效果的持续时间
// center: 居中，1为X轴居中，2为Y轴居中，3为全部居中
// style: 0为默认，1为纵向拉伸，2为横向拉伸，3为纵横拉伸
// channel: 取值范围为 0~512
native SuicDrawTif(uid,x,y,const file[],r,g,b,alpha,Float:holdTime,action,Float:actionTime,center,style,channel);

// SuicRemoveTif
// 目的: 销毁一个已经绘制的图片
// 参数信息:
// uid: 目标玩家实体索引
// channel: 需要销毁的图片通道
native SuicRemoveTif(uid,channel);

// SuicDrawSprite
// 目的: 在屏幕上绘制帧动画
// 参数信息:
// uid: 目标玩家实体索引
// x,y: 分别对应水平位置和垂直位置（像素）
// file: 图片名称（无需带.tif后缀）
// channel: 取值范围为 0~16
native SuicDrawSprite(uid,x,y,const file[],channel);

// SuicRemoveSprite
// 目的: 销毁一个已经绘制的动画
// 参数信息:
// uid: 目标玩家实体索引
// channel: 需要销毁的动画通道
native SuicRemoveSprite(uid,channel);

// SuicDrawPlayerChart
// 目的: 在屏幕上绘制人物图显
// 参数信息:
// uid: 目标玩家实体索引
// file: 绘制的人显图片（请放置PLAYMAIN目录下，不需要加.tif后缀）
// hp: 生命值
// ac: 护甲值
native SuicDrawPlayerChart(uid,const file[],hp,ac);

// SuicRemovePlayerChart
// 目的: 销毁人物图显
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemovePlayerChart(uid);

// SuicDrawWeaponChart
// 目的: 在屏幕上绘制武器图显
// 参数信息:
// uid: 目标玩家实体索引
// file: 绘制的枪显图片（请放置AMMOICON/ICON目录下，不需要加.tif后缀）
// name: 武器名称
// ammo: 子弹数量
// cilp: 弹夹数量
// type: 是否英雄武器，0为正常，1为英雄武器，2为近战武器，3为投掷武器和C4
// red: 是否变红，1为变红，0为不变红
native SuicDrawWeaponChart(uid,const chart[],const name[],ammo,cilp,type,red = 0);

// SuicRemoveWeaponChart
// 目的: 销毁武器图显
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveWeaponChart(uid);

// SuicDrawScoreChart
// 目的: 在屏幕上绘制标准记分牌图显
// 参数信息:
// uid: 目标玩家实体索引
// mod: 记分牌模式，0为其他模式，1为团队模式，（注：团队模式隐藏人数图标）
// file: 记分牌tif图片（请放置在SCOREICON目录下，无需带.tif后缀）
// score_left: 左边的数字
// score_right: 右边的数字
// score_center: 中间的数字
// bl_max: 潜伏者总人数
// bl_alive: 潜伏者活着的人数
// gr_max: 保卫者总人数
// gr_alive: 保卫者活着的人数
// time: 倒计时时间（秒）
// filp: 反转人物数量统计（0为左BL，1为右BL）
native SuicDrawScoreChart(uid,mod,const file[],score_left,score_right,score_center,bl_max,bl_alive,gr_max,gr_alive,time,filp);

// SuicRemoveScoreChart
// 目的: 销毁记分牌
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveScoreChart(uid);

// SuicPlayWeaponAnim
// 目的: 播放手中武器动画
// 参数信息:
// uid: 目标玩家实体索引
// frame: 需要播放的动作序列
// isKnife: 是不是刀子（有特殊处理）
native SuicPlayWeaponAnim(uid,frame,isKnife = 0);

// SuicSetViewModelAlpha
// 目的: 设置玩家第一人称视角武器透明度
// 参数信息:
// uid: 目标玩家实体索引
// alpha: 透明度（0-255）
native SuicSetViewModelAlpha(uid,alpha);

// SuicSetViewModelShell
// 目的: 设置玩家第一人称视角武器发光外壳
// 参数信息:
// uid: 目标玩家实体索引
// r,g,b: 设置光效颜色
native SuicSetViewModelShell(uid,r,g,b);

// SuicRemoveViewModelShell
// 目的: 移除玩家第一人称视角武器发光外壳
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveViewModelShell(uid);

// SuicSetPlayerShell
// 目的: 设置玩家第三人称模型发光外壳
// 参数信息:
// uid: 目标玩家实体索引
// r,g,b: 设置光效颜色
native SuicSetPlayerShell(uid,r,g,b);

// SuicRemovePlayerShell
// 目的: 移除玩家第三人称模型发光外壳
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemovePlayerShell(uid);

// SuicSetModelHide
// 目的: 隐藏玩家第一人称视角模型
// 参数信息:
// uid: 目标玩家实体索引
// status: 隐藏状态，0为不隐藏，1为隐藏
native SuicSetModelHide(uid,status);

// SuicAddKillMsg
// 目的: 让指定玩家追加一个杀敌数（画底部图标）
// 参数信息:
// uid: 目标玩家实体索引
// type: 杀敌类型，1为普通杀敌，2为普通爆头，3为黄金爆头，4为刀杀
native SuicAddKillMsg(uid,type = 1);

// SuicCleanKillMsg
// 目的: 让指定玩家清除杀敌数（清空数据）
// 参数信息:
// uid: 目标玩家实体索引
native SuicCleanKillMsg(uid);

// SuicRemoveKillMsg
// 目的: 让指定玩家隐藏杀敌数（画底部图标）
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveKillMsg(uid);

// SuicShowKillMsg
// 目的: 让指定玩家显示杀敌数（画底部图标）
// 参数信息:
// uid: 目标玩家实体索引
native SuicShowKillMsg(uid);

// SuicChangeWeaponChart
// 目的: 绘制右侧切枪图片滑动效果
// 参数信息:
// uid: 目标玩家实体索引
// nowWpn_1: 主武器的名字
// nowWpn_2: 副武器的名字
// nowWpn_3: 近战武器的名字
// nowWpn_4: 投掷武器的名字
// nowWpn_5: C4的名字
// changeWpn: 当前切换的顺序（1-5），抽出哪一个？
// type: 是否为英雄武器，0为不是，1为是（默认为0）
native SuicChangeWeaponChart(uid,const nowWpn_1[],const nowWpn_2[],const nowWpn_3[],const nowWpn_4[],const nowWpn_5[],changeWpn,type=0);

// SuicKillMsgChart
// 目的: 绘制右上角击杀消息滚播
// 参数信息:
// uid: 目标玩家实体索引
// killerName: 杀敌者名称
// victimName: 死亡者名称
// weaponTif: 武器名称
// addTif: 附加图标
// iconTif1: 最左侧图标（一般放连杀和首杀等内容）
// tif1Width：最左侧图标宽度
// iconTif2: 左侧图标（一般放穿射和爆头等内容）
// tif2Width：左侧图标宽度
// type: 武器类型（1为主要武器，2为次要武器，3为近战武器，4为投掷武器，0表示自杀或者其他）
// filp: 反转名称颜色（1为潜伏者在前，2为潜伏者在后，3为前后都是潜伏者，4为前后都是保卫者,5为人类在前，6为人类在后，7为前后都是人类）
native SuicKillMsgChart(uid,const killerName[],const victimName[],const weaponTif[],const addTif[],const iconTif1[],tif1Width,const iconTif2[],tif2Width,type,filp);

// SuicDrawDeathChart
// 目的: 绘制死亡后显示观察信息
// 参数信息:
// uid: 目标玩家实体索引
// bgImg: 背景图片（无需加.tif后缀）
// weaponName: 被观察者当前持有的武器名
// playerName: 被观察者的名称
// hp: 被观察者的剩余生命值
native SuicDrawDeathChart(uid,const bgImg[],const weaponName[],const playerName[],hp);

// SuicRemoveDeathChart
// 目的: 销毁死亡后显示观察信息
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveDeathChart(uid);

// SuicDrawPlayerName
// 目的: 在准星下方绘制瞄准的对方玩家名称
// 参数信息:
// uid: 目标玩家实体索引
// name: 显示名称
// r: 名称颜色r值
// g: 名称颜色g值
// b: 名称颜色b值
native SuicDrawPlayerName(uid,const name[],r,g,b);

// SuicRemovePlayerName
// 目的: 销毁准星下方绘制瞄准的对方玩家名称
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemovePlayerName(uid);

// SuicDrawHaveC4
// 目的: 绘制拥有C4的图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicDrawHaveC4(uid);

// SuicRemoveHaveC4
// 目的: 销毁拥有C4的图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveHaveC4(uid);

// SuicDrawDangerC4
// 目的: 绘制安放C4后的图标（图标颜色和透明度仅针对底色）
// 参数信息:
// uid: 目标玩家实体索引
// r: 图标颜色r色值
// g: 图标颜色g色值
// b: 图标颜色b色值
// alpha: 图标透明度
native SuicDrawDangerC4(uid,r,g,b,alpha);

// SuicRemoveDangerC4
// 目的: 销毁安放C4后的图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveDangerC4(uid);

// SuicDrawBag
// 目的: 绘制背包图标
// 参数信息:
// uid: 目标玩家实体索引
// num: 背包号（1-7）
native SuicDrawBag(uid,num);

// SuicRemoveBag
// 目的: 销毁背包图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveBag(uid);

// SuicDrawAceIcon
// 目的: 绘制ACE图标
// 参数信息:
// uid: 目标玩家实体索引
// type：1表示活着的玩家左下角，2表示死亡后观察者左下角
// gold: 是否金色（1：金色，2：银色）
native SuicDrawAceIcon(uid,type,gold);

// SuicRemoveAceIcon
// 目的: 销毁ACE图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveAceIcon(uid);

// SuicDrawScreenFade
// 目的: 绘制屏幕颜色渲染
// 参数信息:
// uid: 目标玩家实体索引
// r: 渲染R色值
// g: 渲染G色值
// b: 渲染B色值
// alpha: 渲染透明度
// inTime: 渲染持续时间
// outTime: 渲染淡出时间（为0表示无淡出，直接渲染结束）
native SuicDrawScreenFade(uid,r,g,b,alpha,Float:inTime,Float:outTime);

// SuicRemoveScreenFade
// 目的: 销毁屏幕渲染
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveScreenFade(uid);

// SuicDrawScreenScope
// 目的: 绘制视野图片（狙击枪开镜等）
// 参数信息:
// uid: 目标玩家实体索引
// r: 图片R色值
// g: 图片G色值
// b: 图片B色值
// alpha: 图片透明度
// file: 图片文件（请放置CROSSHAIR目录下，不需要加.tif后缀）
native SuicDrawScreenScope(uid,r,g,b,alpha,const file[]);
native SuicDrawTetina(uid,r,g,b,alpha,const file[],channel=0);

// SuicRemoveScreenScope
// 目的: 销毁视野图片
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveScreenScope(uid);
native SuicRemoveTetina(uid,channel=0);

// SuicDrawMultiKill
// 目的: 绘制连杀帧动画
// 参数信息:
// uid: 目标玩家实体索引
// num: 连杀数量
native SuicDrawMultiKill(uid,num);

// SuicDrawSpecialKill
// 目的: 绘制特殊杀敌帧动画
// 参数信息:
// uid: 目标玩家实体索引
// type: 特殊杀敌类型（1为刀杀，2为斧杀，3为雷杀，4为爆头，5为黄金爆头，6为穿杀，7为穿杀爆头，8为穿杀黄金爆头，9为安放C4，10为解除C4）
native SuicDrawSpecialKill(uid,type);

// SuicDrawRevengeKill
// 目的: 绘制复仇杀敌帧动画
// 参数信息:
// uid: 目标玩家实体索引
native SuicDrawRevengeKill(uid);

// SuicDrawRoundKill
// 目的: 绘制回合杀敌帧动画
// 参数信息:
// uid: 目标玩家实体索引
// type: 绘制类型（1为率先杀敌，2为最终杀敌）
native SuicDrawRoundKill(uid,type);

// SuicDrawCustomKill
// 目的: 绘制自定义杀敌帧动画
// 参数信息:
// uid: 目标玩家实体索引
// file: 绘制的帧动画（在MARK目录下）
native SuicDrawCustomKill(uid,const file[]);

// SuicCreateTextMenu
// 目的: 创建玩家的文本菜单
// 参数信息:
// uid: 目标玩家实体索引
// title: 菜单标题
native SuicCreateTextMenu(uid,const title[]);

// SuicSetTextMenuItem
// 目的: 设置玩家的文本菜单选项
// 参数信息:
// uid: 目标玩家实体索引
// item: 选项编号（0-9）
// name: 菜单名称
native SuicSetTextMenuItem(uid,item,const name[]);

// SuicCheckTextMenu
// 目的: 检查玩家的文本菜单是否被打开
// 参数信息:
// uid: 目标玩家实体索引
// title: 菜单标题
native SuicCheckTextMenu(uid);

// SuicRemoveTextMenu
// 目的: 关闭玩家的文本菜单
// 参数信息:
// uid: 目标玩家实体索引
// title: 菜单标题
native SuicRemoveTextMenu(uid);

// SuicDrawGauge
// 目的: 绘制进度条
// 参数信息:
// uid: 目标玩家实体索引
// boxFile: 底层图片
// typeFile: 进度条类型图片
// effectFile: 进度条开始时特效图片
// maxWidth: 进度条满时宽度
// maxTime: 一共多长时间会满
// message: 上面显示的提示文字，默认为空可以不写
// y: Y轴偏移
native SuicDrawGauge(uid,const boxFile[],const typeFile[],const effectFile[],maxWidth,Float:maxTime,const message[] = "",y=0);

// SuicRemoveGauge
// 目的: 销毁进度条
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveGauge(uid);

// SuicGetClientConfig
// 目的: 获取指定玩家当前客户端配置项（仅SUIC框架配置项，不包含自定义或CS引擎默认值）
// 参数信息:
// uid: 目标玩家实体索引
// configName: 配置项名称
// configResult: 配置项查询结果
native SuicGetClientConfig(uid,configName[],configResult[]);

// SuicChangeClientParam
// 目的: 变更客户端参数
// 参数信息:
// uid: 目标玩家实体索引
// paramId: 参数ID，详情请看config.inc中的枚举类
// paramVaule: 变更后的值
// paramType: 参数类型（1：数字，2：浮点，3：字符串）
native SuicChangeClientParam(uid,paramId,const paramVaule[],paramType = 1);

// SuicCreateDecal
// 目的: 创建一个纹理
// 参数信息:
// uid: 目标玩家实体索引
// x,y,z: 纹理的三维坐标
// file：显示图片（请放置FX目录下，不需要加.tif后缀）
// holdTime: 该纹理显示多长时间（单位：秒）
native SuicCreateDecal(uid,Float:x,Float:y,Float:z,const file[],Float:holdTime);

// SuicCreateLightCircle
// 目的: 根据坐标和大小绘制一个圆形光圈
// 参数信息:
// origin: 绘制的三维坐标点
// r,g,b,brightness: 红/绿/蓝/亮度, 范围 25~255
// life: 生命扩散周期
native SuicCreateLightCircle(Float:x,Float:y,Float:z,size,r,g,b,brightness,life);

// SuicScoreBoradUpdate
// 目的: 更新记分板内容
// 参数信息:
// uid: 目标玩家实体索引
// type: 更新的类型（1为得分数，2为死亡数）
// num: 更新的数值（想减少请用负数）
native SuicScoreBoradUpdate(uid,type,num);

// SuicScoreBoradGet
// 目的: 获取记分板内容
// 参数信息:
// uid: 目标玩家实体索引
// type: 获取的类型（1为得分数，2为死亡数）
native SuicScoreBoradGet(uid,type);

// SuicScoreBoradClear
// 目的: 重置记分板内容
// 参数信息:
// uid: 目标玩家实体索引
native SuicScoreBoradClear(uid);

// SuicScoreBoradDrawIcon
// 目的: 设置记分板玩家图标
// 参数信息:
// uid: 目标玩家实体索引
// file: 图标文件（请放置在SCOREBOARD目录下，无需加.tif后缀）
native SuicScoreBoradDrawIcon(uid,const file[]);

// SuicScoreBoradRemoveIcon
// 目的: 移除记分板玩家图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicScoreBoradRemoveIcon(uid);

// SuicSignPlayerIcon
// 目的: 标记玩家图标
// 参数信息:
// uid: 目标玩家实体索引
// playerid: 需要标记的玩家实体编号
// y: 图标的位置
// file: 图标的文件（请放置在OVERVIEW目录下，无需加.tif后缀）
// channel: 图标的通道（1-32）
native SuicSignPlayerIcon(uid,playerid,y,const file[],channel);
native SuicSignPlayerText(uid,playerid,y,const text[],team,channel);
native SuicSignEntityIcon(uid,x,y,z,const file[],offset_x,offset_y,channel);
native SuicSignEntityText(uid,x,y,z,const text[],offset_x,offset_y,channel);

// SuicRemovePlayerIcon
// 目的: 移除玩家图标
// 参数信息:
// uid: 目标玩家实体索引
// channel: 图标的通道（1-32）
native SuicRemovePlayerIcon(uid,channel);
native SuicRemovePlayerText(uid,channel);
native SuicRemoveEntityIcon(uid,channel);
native SuicRemoveEntityText(uid,channel);

// SuicCreatPlayerSpr
// 目的: 播放玩家SPR动画
// 参数信息:
// uid: 目标玩家实体索引
// sprIndex: SPR实体索引（缓存时的值）
native SuicCreatPlayerSpr(uid,sprIndex);

// SuicPlayPlayerSpr
// 目的: 播放玩家SPR动画
// 参数信息:
// uid: 目标玩家实体索引
// type: 播放的SPR类型（参考config.inc中的定义）
native SuicPlayPlayerSpr(uid,type = 1);

// SuicDrawNanoEvolve
// 目的: 绘制生化模式右侧进化图标
// 参数信息:
// uid: 目标玩家实体索引
// num: 需要绘制的进化等级
native SuicDrawNanoEvolve(uid,num);

// SuicRemoveNanoEvolve
// 目的: 移除生化模式右侧进化图标
// 参数信息:
// uid: 目标玩家实体索引
native SuicRemoveNanoEvolve(uid);

// SuicGetRandomSpawnMax
// 目的: 取出本地图复活点总数
native SuicGetRandomSpawnMax();

// SuicInitRandomSpawnPoint
// 目的: 初始化一个随机复活点
native SuicInitRandomSpawnPoint();

// SuicGetRandomSpawnPoint
// 目的: 取出一个随机坐标点
// 参数信息:
// type: 取出随机坐标的值（0：X轴，1：Y轴，2：Z轴，3：坐标索引）
native SuicGetRandomSpawnPoint(type);

// SuicShowNanoGui
// 目的: 显示选择生化幽灵界面
// 参数信息:
// uid: 目标玩家实体索引
// cmd: 回调参数
native SuicShowNanoGui(uid,cmd[]);

// SuicHideNanoGui
// 目的: 隐藏选择生化幽灵界面
// 参数信息:
// uid: 目标玩家实体索引
native SuicHideNanoGui(uid);

// SuicDrawNanoRecover
// 目的: 生化幽灵回复图标效果
// 参数信息:
// uid: 目标玩家实体索引
native SuicDrawNanoRecover(uid);

// SuicSetBrightness
// 目的: 地图亮度定义
// 参数信息:
// style: 目标亮度(a-z，a表示最暗，z表示最亮)
native SuicSetBrightness(const style[]);