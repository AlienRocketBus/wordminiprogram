#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
hansen_bug_registry.py —— 贾维斯 · 事故登记册（v1071）

为什么需要这个
==============
产品负责人的要求是：**每一个版本修出来的 bug，都要有贾维斯守着，不许再犯。**

问题在于「记得给每个修复配一道守卫」本身就是一件**靠人记性**的事 ——
而本项目已经证明过六次：**手工维护的东西必然走散**
（任务配置副本 / 成就清单 / 发音音量 / 存档地址算法 / 页面模块接线 / bump 的文件清单），
第七次是流程本身（v1059~v1069 连丢十一版没跑贾维斯）。

所以这里不是再列一张手工清单，而是把它变成**可校验的合同**：

  · 每条事故必须登记：版本 / 一句话症状 / 由谁看守（守卫函数或回归测试）
  · 登记的守卫/测试**必须真实存在** —— 写了名字却没这个文件，立刻报错
  · CHANGELOG 里出现 🔴 标记的版本**必须在册** —— 修了 bug 却没登记，立刻报错

第三条是关键：它让「修了却没加守卫」这件事**在发版闸门处被拦住**，
而不是等下次复发时才发现。
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))

# ── 事故登记册 ────────────────────────────────────────────────
# (版本, 一句话症状, 看守者)
#   看守者写守卫函数名（hansen_guards_v1068.py 里的 guard_xxx）
#   或回归测试文件名（test_xxx.mjs）。二者都会被校验是否真实存在。
REGISTRY = [
    ('v1059', '登录状态两个真源：isSignedIn 只读本地标记，8 处决定点全用了假的那个',
     'guard_single_session_truth'),
    ('v1059', '[object Object] 盖住真错误，跨设备存档空转 40 版',
     'guard_error_visibility'),
    ('v1059', '一个 ?v= 查询串把 CloudBase SDK 劈成两份、两套凭证互不可见',
     'guard_single_sdk_instance'),
    ('v1059', '会话真假与清标记时机（含误登出防线）',
     'test_session_truth_v1059.mjs'),
    ('v1060', 'Math.min(progress, goal) 把越界值顶满 → 改 localStorage 即可白领奖励',
     'guard_no_free_reward'),
    ('v1060', '备份 reward/goal 只校验字段名不校验值，伪造备份可塞 {xp:1000001} / goal:0',
     'test_backup_v942.mjs'),
    ('v1060', '断言写在 process.exit() 之后 → 报「全过」而根本没跑（假绿）',
     'guard_no_dead_assertions'),
    ('v1063', '8 个 Land 页被连续漏了四次（账号/门槛/音量/云恢复）',
     'guard_page_wiring'),
    ('v1063', 'spelling_pk.html 资源戳停在 v1004，SW 一直供旧文件',
     'guard_stamp_uniform'),
    ('v1063', '刚登录 60 秒内被后台探测误判为失效 → 「刚登录成功一转眼又退出」',
     'test_session_truth_v1059.mjs'),
    ('v1065', '抢房先读再写 → 两个人进同一间房',
     'guard_atomic_room_claim'),
    ('v1065', '对战词表必须由种子确定性生成，两台设备结果一致',
     'test_pk_room_v1065.mjs'),
    ('v1068', 'friendly() 用 /登录/ 两字通配，把准确原文改写成误导结论',
     'guard_no_message_clobber'),
    ('v1068', '报错文案二次改写的完整合同',
     'test_friendly_msg_v1068.mjs'),
    ('v1069', 'onclick 字符串里 window.( 非法语法，只在点下去那一刻才炸',
     'guard_inline_onclick_syntax'),
    ('v1069', '守卫钉死一整条 JS 赋值语句，等价改写即误报',
     'guard_behavior_not_literal'),
    ('v1069', 'Lv.3 强制注册关闭后，面板逻辑仍须被守着（将来可恢复）',
     'test_signup_gate_v1030.mjs'),
    ('v1066', '探索列表被后台预热 iframe 的 storage 事件反复整表重建、焦点丢失',
     'test_explore_ui_v945.mjs'),
    ('v1070', '发版流程本身会被忘记：v1059~v1069 连丢十一版没跑贾维斯',
     'jarvis_gate.py'),
    ('v1071', 'v1034 成就扩到 144 时又漏了 8 个 Land 页 → 同账号两套成就清单',
     'guard_land_content_parity'),
    ('v1072', '星海觉醒 8 岛与外面 19 岛没打通：Land 页整套拼写大PK 缺失，玩法少一个',
     'guard_land_content_parity'),
    ('v1073', '治本：Land 页手工维护导致同一件事被漏六次，改为从母版盖章生成',
     'guard_land_generated'),
    ('v1074', '母版未纳入盖戳清单，generate_land 用旧戳母版把刚盖好的戳冲回去',
     'guard_stamp_uniform'),
    ('v1074', '守卫自己坏了会永远显示绿灯，而它该守的 bug 可大摇大摆复发',
     'jarvis_selftest.py'),
    ('v1074', '贾维斯知识库曾落后近七十版而无人察觉',
     'guard_jarvis_not_stale'),
    ('v1075', 'v1057 真凶类别：import 了不存在的文件，静态可查却要用户点下去才暴露',
     'guard_refs_exist'),
    ('v1075', '整份 JS 语法错误不该等用户发现',
     'guard_js_syntax'),
    ('v1075', '写玩家数据的页面若缺账号/云存档/备份，数据不会跟着账号走',
     'guard_data_writer_has_cloud'),
    ('v1075', 'hansen_island_upgrade 内嵌 36 条成就旧副本（第八次两处真源），已彻底拆除',
     'guard_no_divergent_config'),
    ('v1076', '已登录时仍无条件发起匿名登录，冲掉账号凭证 → 刚登录成功一转眼就失效',
     'test_no_anon_clobber_v1076.mjs'),
    ('v1077', '空登录态问一次就判"已过期"且无重试 → 用户陷入"登录成功→被告知过期→重登"死循环',
     'test_session_retry_v1077.mjs'),
    ('v1078', '云端链路只能靠用户截图观察，此前几版都在猜哪一步坏了；改为面板输出完整探测轨迹',
     'test_session_retry_v1077.mjs'),
    ('v1079', '登录成功后不校验 SDK 返回值就写本地标记 → 界面说已登录、云端其实没会话',
     'test_session_retry_v1077.mjs'),
    ('v1080', 'SDK 的 setCredentials 在响应缺 expires_in 时会删掉已存凭证且仍 resolve → 登录"成功"但会话不存在',
     'test_phone_signup_v1057.mjs'),
    ('v1081', '面板不显示版本号 → 连改五版都无法确认用户手机上跑的是哪一版，修了等于白修',
     'test_cloud_diag_v1027.mjs'),
    ('v1082', 'SW 导航超时仅 3 秒，手机网络稍慢就退回旧缓存；HTML 无版本戳被一直复用 → 用户连着几版跑旧代码而双方不知情',
     'test_sw_upgrade_v944.mjs'),
    ('v1083', '「做出来的东西不显示」治本：全站装版本守望者，去服务器比对版本，落后即自动清缓存硬重载',
     'guard_version_watch_everywhere'),
    ('v1084', '守望者在 iframe 里重载只重载子框、外壳仍旧版；相对路径解析错；老内核无 fetch 则完全不工作',
     'guard_version_watch_everywhere'),
    ('v1085', '云端凭证登录后约 2 秒被删且不知是谁删的，已连猜三次未果 → 装凭证生死簿抓现行',
     'test_cred_trap_v1085.mjs'),
    ('v1086', 'SDK 拦截器：任何带凭证的请求回一次 UNAUTHENTICATED 就删掉整个凭证；而开机恢复在登录后 1.2 秒就读库',
     'guard_no_rush_after_login'),
    ('v1087', '生死簿只记本次会话，页面一重载记录全丢 → 用户截图显示"没人动过凭证"，实为工具漏了',
     'test_cred_trap_v1085.mjs'),
    ('v1088', '多个 CloudBase 实例并发刷新同一 refresh_token → invalid_grant → SDK 删掉整个凭证',
     'guard_single_instance_when_signed_in'),
    ('v1089', 'v1088 只堵了云存档，账号模块在子框里照样建实例 —— 口子没堵死',
     'guard_single_instance_when_signed_in'),
    ('v1090', '🎯真凶：备份恢复把旧凭证快照盖回 localStorage → 过期 refresh_token → invalid_grant → SDK 删掉整个凭证',
     'guard_backup_excludes_credentials'),
    ('v1090', 'v1088 只堵云存档没堵账号模块；子框内 hansen_auth 照样建实例',
     'guard_single_instance_when_signed_in'),
    ('v1091', '🔴我造成的事故：v1090 把子框一律拦死，拼写大PK 在 iframe 里跑，用户连登录都点不了',
     'test_iframe_login_v1091.mjs'),
    ('v1092', 'SDK 源码确认：手机号会话刷新失败无兜底直接删凭证（匿名会话才有 anonymousLogin）→ 加影子备份+跨页刷新锁+失败救回',
     'test_cred_guard_v1092.mjs'),
    ('v1093', '🔴v1091 只改了 app() 没改 auth()，子框里 _auth 仍为 null → 报「鉴权不可用」，登录照样点不动',
     'test_iframe_login_v1091.mjs'),
    ('v1094', '🔴我加的诊断/守护键以 hansen_ 开头被备份收录 → 「备份含非法键或非字符串值」，存云端失败',
     'test_backup_v942.mjs'),
    ('v1095', '🎯真凶：hsn_progress:<中文岛名> 键名含中文，备份字符集只许英数 → 「备份含非法键」，存云端永远失败',
     'test_cjk_key_backup_v1095.mjs'),
    ('v1096', '攻坚笔记入库并转化为 7 道守卫，防止六个真凶任何一个重演',
     'guard_campaign_notes_present'),
    ('v1097', '🔴挑刺发现三处漏洞：凭证分数可伪造/笔记写死数字会过时/7 道守卫无人验证',
     'guard_every_guard_has_selftest'),
    ('v1098', '🔴挑刺：闸门从不跑测试(153 个全靠人手动)；4 处恒真断言 ok(true,…) 等于没测',
     'guard_no_always_true_assert'),
    ('v1099', '🔴拼写大PK 的对战屏是自制简陋版(纯输入框)，不是用户熟悉的拼写蜂玩法',
     'test_pk_battle_ui_v1101.mjs'),
    ('v1100', '🔴对战做成了"各自做完一整套题再比分"，而真正的对战是同一个词两人同时拼',
     'test_pk_modes_v1100.mjs'),
    ('v1101', '🔴v1100 只改了底层，对战屏仍是"一次给全部词"；重写为回合制一次一个词',
     'test_pk_battle_ui_v1101.mjs'),
    ('v1102', '🔴拼写对战没有发音——而听音拼词正是拼写比赛的本质；补两种出题形式',
     'test_pk_ask_mode_v1102.mjs'),
    ('v1103', '🔴对战打完什么都不留下——赢了没痕迹，天梯一直"敬请期待"；ELO 算法早写好只缺存状态层',
     'test_pk_record_v1103.mjs'),
    ('v1104', '🔴对手强退/掉线会把人晾到 10 分钟兜底；且只有房主发心跳，客人掉线根本检测不到',
     'test_pk_abandon_v1104.mjs'),
    ('v1105', '🔴没有邀请好友的办法——只能等陌生人开房；补房间码（私密房不进公开列表）',
     'test_pk_room_code_v1105.mjs'),
    ('v1106', '🔴没有好友系统——只能靠房间码；补好友/在线状态/隐身/固定快捷语（禁止自由打字）',
     'test_friends_v1106.mjs'),
    ('v1107', '🔴v1106 只做了好友底层没有界面——功能调不到等于没做',
     'test_friends_ui_v1107.mjs'),
    ('v1108', '🔴天梯功能 v1103 就做好了，按钮却一直是「敬请期待」——做了功能没入口等于没做'
              '（新增 hansen_ladder_ui_v1108.js：实力匹配 + 战绩页）',
     'test_ladder_v1108.mjs'),
    ('v1109', '🔴自查发现三处：新用户看到一屏 0% 很打击人；未登录点排位白等 20 秒才报错；未登录点好友假装"还没有好友"',
     'test_ladder_v1108.mjs'),
    ('v1110', '🔴v1107/v1108 新界面全是写死深色，亮色模式下是一块突兀的黑；且批量替换把变量定义也换了导致自我引用',
     'test_theme_v1110.mjs'),
    ('v1111', '🔴只把背景变量化了、前景写死 #fff —— 亮色下"🟢 在线"选中态白底白字，对比度 1.0',
     'guard_theme_fg_follows_bg'),
    ('v1112', '🔴挑刺三处：关闭按钮 27px 手指点不准；连点开三个僵尸房；战绩存档被写坏会显示"胜 很多"',
     'test_pk_record_v1103.mjs'),
    ('v1113', '🔴并发挑刺两处：两人同时互加好友会各写两条造成重复；天梯页与好友页能同时开着且 z-index 相同',
     'test_friends_v1106.mjs'),
    ('v1114', '🔴安全挑刺三处：能冒充别人发消息、陌生人单方面进孩子好友列表、匹配分数客户端说了算',
     'test_friends_v1106.mjs'),
    ('v1115', '🔴弱网挑刺：请求卡住永不超时界面一直转圈；断网显示 Failed to fetch；超时文案露出内部方法名',
     'test_pk_room_v1065.mjs'),
    ('v1116', '🔴无障碍挑刺五处：图标按钮无文字说明、Esc 关不掉、Tab 跑到浮层后面、背景能滚、焦点不进浮层',
     'test_friends_ui_v1107.mjs'),
    ('v1117', '🔴性能挑刺：favicon.ico 是 384×384 的 PNG 共 215KB，被每页自动请求两次 = 白费 430KB',
     'guard_favicon_small'),
    ('v1118', '🔴对战用系统输入法：中文输入法要先切英文、键盘占半屏挡住对手状态、联想会替玩家拼好单词',
     'test_pk_keyboard_v1118.mjs'),
    ('v1119', '🔴320px 老手机上键盘最窄的键只有 24px，手指点不准（v1112 刚为关闭按钮改过同类问题）',
     'test_pk_keyboard_v1118.mjs'),
    ('v1120', '🔴切后台时倒计时照跑——接个微信消息回来发现这词已超时，而他根本没机会答',
     'test_tap_targets_v1120.mjs'),
    ('v1121', '🔴好友列表逐个查在线：50 个好友 = 51 次数据库读，每 15 秒刷一次，挂一小时烧 12000 次',
     'test_friends_v1106.mjs'),
    ('v1122', '🔴结算还在读 v1099 的旧字段 st.correct（回合制下从没赋值）→ 打完 3 局战绩记 0 局',
     'test_pk_record_v1103.mjs'),
    ('v1123', '🔴两人真实对战根本跑不通：对手被误判掉线、落后一方永远卡在上一词分数恒为 0',
     'test_pk_battle_ui_v1101.mjs'),
    ('v1124', '🔴两人都超时时房间 round 不推进 → 下一词 claim 条件不成立 → 白拼一次、双方彻底脱节',
     'test_pk_modes_v1100.mjs'),
    ('v1125', '🔴被抢走时只显示"对手：正在拼…"，输入框莫名清空——用户不知道发生了什么，也看不到答案',
     'test_pk_modes_v1100.mjs'),
    ('v1126', '🔴切后台暂停倒计时对对手不公平（A 回来还有 9 秒，B 早超时）；且两人开局计时差 6 秒',
     'test_pk_modes_v1100.mjs'),
    ('v1127', '🔴v1126 的共享计时用了陈旧的 roundAt——房间等 2 分钟后一进对战倒计时直接 0 秒',
     'test_pk_battle_ui_v1101.mjs'),
    ('v1128', '🔴输家看不到任何天梯分说明——段位保护住了他但界面一声不吭，用户以为记分坏了',
     'test_pk_record_v1103.mjs'),
    ('v1129', '🔴未登录时竞赛 ID 显示「No.---」，而好友页却让人去那里找 ID——两头都卡住',
     'test_friends_ui_v1107.mjs'),
    ('v1130', '🔴竞赛 ID 本地发号——每台设备第一个用户都是 No.001；云端发号也会并发撞号',
     'test_cid_order_v1130.mjs'),
    ('v1131', '⚠️test_phone_signup 随机失败(测试自身竞态)——改四轮未根治，已如实登记不再耗',
     'test_cid_order_v1130.mjs'),
    ('v1131', '🔴同一个身份条有两套并存实现（29 个岛屿页用模块、PK 页用内联），改一处会漏另一处',
     'guard_no_parallel_pk_panel'),
    ('v1132', '🔴边遍历边读 localStorage：集合被别的模块改动时索引错位，登录成功却扫不到凭证',
     'test_cred_scan_v1132.mjs'),
    ('v1133', '🔴全站还有 13 处"边遍历边读 localStorage"——备份漏键会丢用户数据、凭证守护漏键救不回登录',
     'test_cred_scan_v1132.mjs'),
    ('v1134', '🔴v1122~v1133 挖出的六个坑一个守卫都没有——全部补上并自证会咬人',
     'guard_no_live_ls_iteration'),
    ('v1134', '🔴同步只有三个时机(切后台/关页面/每5分钟)——打完一局直接杀微信，这5分钟的进度就丢了'
              '（新增 hansen_change_notify_v1134.js：数据一变就排队上传）',
     'test_cred_scan_v1132.mjs'),
    ('v1135', '🔴僵尸房攒到 30 个活房就彻底看不到（公开房间完全不可用）；另有自己的房/满员房/死房主房都能点',
     'test_room_match_v1135.mjs'),
    ('v1136', '🔴开房后又进别人的房，自己那间成孤房；房间码不查重，撞了朋友会进陌生人的房',
     'test_room_match_v1135.mjs'),
    ('v1137', '🔴等待屏固定 2 秒轮询(等满 2 分钟烧 60 次云端读)；网络抖一下就中断等待',
     'test_room_match_v1135.mjs'),
    ('v1138', '🔴直接关标签页/切走时房间不会被收 —— 这才是僵尸房的源头（点关闭按钮才会收）',
     'test_room_match_v1135.mjs'),
    ('v1139', '🔴SW 升级门被挤到第二位（"做出来的东西不显示"会复发）；另有一条过期断言长期红着',
     'test_sw_upgrade_v944.mjs'),
    ('v1140', '🔴网页从浏览器打开变成下载 HTML —— 服务端把 HTML 当附件下发，而 SW 兜不住第一次访问',
     'test_download_fix_v1140.mjs'),
    ('v1141', '🔒给「打开变下载」上四道锁：部署配置写死 indexPath、SW 兜底、'
              '页面内联自救（hansen_selfrescue_v1141.js）、守卫盯死',
     'test_download_fix_v1140.mjs'),
    ('v1142', '🔴换账号后还显示上一个人的名字和竞赛 ID，且点了改不了名字（冷却是上个账号留下的）',
     'test_account_switch_v1142.mjs'),
    ('v1143', '🔴换账号后进度/战绩/钱包/好友全是上一个人的——系统不知道"本机这份进度是谁的"',
     'test_account_switch_v1142.mjs'),
    ('v1144', '🔴归属标记会被备份带走(B 恢复 A 的码后自己进度被判成别人的)；且标记打得太早(对账失败也标)',
     'test_account_switch_v1142.mjs'),
    ('v1145', '🔴退出登录前不上传——A 玩完退出、B 登录覆盖本机，A 那段进度直接丢了',
     'test_account_switch_v1142.mjs'),
    ('v1146', '🔴退出前的强制上传有两条会白做：正在同步时被 busy 挡掉；云端卡住时退不出去',
     'test_account_switch_v1142.mjs'),
    ('v1147', '🔴账号变更不跨标签页——旧标签继续写上一个人的进度，被算成新账号的传上去',
     'test_account_switch_v1142.mjs'),
    ('v1148', '🔴跨标签页提示盖上了，但对战还在后台跑——对手干等 60 秒才知道人不在了',
     'test_account_switch_v1142.mjs'),
    ('v1149', '🔴窗口式断言不剥注释——给产品代码加几行注释就假红（v1146/v1148 各撞一次）',
     'test_cid_order_v1130.mjs'),
    ('v1150', '🔴三处断言只匹配注释里的话——注释改个说法就假红、代码改坏却不红，完全是反的',
     'test_account_switch_v1142.mjs'),
    ('v1151', '⚠️闸门跑满要十几分钟——太慢的闸门容易让人想跳过它，那就回到"靠记性"的老路',
     'test_gate_schedule_v1151.mjs'),
    ('v1152', '🔴闸门报"120 个测试 0 失败"是假的——磁盘上 171 个，51 个从没跑过；慢名单切片 bug 让它形同虚设',
     'test_gate_schedule_v1151.mjs'),
    ('v1153', '🔴还有 23 个测试"超时不计失败"被放过——实测它们只要 5~24 秒，全是被并行拖慢的',
     'test_gate_schedule_v1151.mjs'),
    ('v1154', '🔴登录必弹框(本机0词也问你选哪份)；自动上传绕过"本机空不上传"红线，把空白盖到云端',
     'test_login_no_prompt_v1154.mjs'),
    ('v1154b', '🔴"数据一变8秒就同步"从v1134起从未生效：钩子被盖/enabled一直false/防抖被持续写入饿死',
     'test_login_no_prompt_v1154.mjs'),
    ('v1154c', '🔴换账号只覆盖"点退出登录"一条路，直接登新号/刷新/别的标签页都不清资料',
     'test_account_switch_v1142.mjs'),
    ('v1154d', '🔴房间查询带了 guestId/heartbeatAt——字段缺失≠空字符串，老房间全查不出来',
     'test_room_match_v1135.mjs'),
    ('v1154e', '🔴check_resources 11条长期报红：写死缓存号/精确字符串太脆/守着已被淘汰的设计',
     'test_room_match_v1135.mjs'),
    ('v1155', '🔴天梯根本用不了：找不到对手/开房后白屏/对手比分永远0/等交卷无超时/过期数据倒退',
     'test_ladder_v1108.mjs'),
    ('v1156', '🔴加减分一直按「对手1000分」算/换账号战绩不清/三处读旧存档/技术错误原样印屏',
     'test_ladder_board_v1156.mjs'),
    ('v1157', '🔴建房根本不行：对战页从来没引 vocab_all.js——词表空→第0题就finish→删房→'
              '客人看到「房间已经不在了」（表现和根因隔四层）；默认传输层还缺 list 方法',
     'test_pk_room_v1065.mjs'),
    ('v1158', '🔴岛屿页无限刷新（整个App打不开）：版本号散落七处形态各异（常量/下载名/中文名/'
              'npm包版本/SW门字段），按一种模式找永远找不全另一种',
     'test_sw_refresh_v1049.mjs'),
    ('v1162a', '🔴房主永远等不到人：我加「连续三次读不到才认」的宽限时写成 if(n<3) return，'
               '递归轮询的链条当场断掉——提前退出前必须先把下一棒交出去',
     'test_pk_room_v1065.mjs'),
    ('v1162b', '🔴延迟+丢包组合下建房失败：单独测过的两件事组合起来未必还成立；'
               '修它时又差点把「建房失败」换成「一次点击开两间房」——幂等要自己保证',
     'test_room_match_v1135.mjs'),
    ('v1162c', '🔴比分能被刷到999900：传输层加了清洗但UI层直接读原始 room.winners——'
               '一个数据有两条路进来，只堵一条等于没堵',
     'test_pk_battle_ui_v1101.mjs'),
    ('v1160', '🔴app.database is not a function：_app() 返回 Promise 却被三个模块当同步用。'
              '几十轮测试全绿是因为都注入了 _setTransportForTest——'
              '测试桩替换掉的那一段，就是永远不会被验证的那一段',
     'test_pk_room_v1065.mjs'),
    ('v1161', '🔴点天梯完全没反应：pkLadder 被绑了两次 onclick，后绑的覆盖先绑的，'
              '上一版的身份检查修复根本没生效——我改的是那个已经失效的绑定',
     'test_page_wiring_v1063.mjs'),
    ('v1162', '🔴真实原因被「连不上网络」盖住：failed-to-fetch 那条翻译规则太贪，'
              '把「云端会话尚未就绪」也改写了。翻译可以对用户友好，但不能把原话弄丢',
     'test_pk_room_v1065.mjs'),
    ('v1164', '🔴云端 20 个词被本机 4 个词盖掉：登录后的对账和自动上传抢跑，对账还没回来就先把本机的少数据传上去了',
     'test_session_r2_cloud_v1164.mjs'),
    ('v1164', '🔴恢复存档后 1.2 秒内刷新前，页面还在往本机写旧数据，刷新后又把云端恢复的覆盖掉——加「恢复冻结」',
     'test_session_r2_cloud_v1164.mjs'),
    ('v1164', '🔴对战中整页被刷新：只查了「自己这一框」忙不忙，岛里藏着的季节页预热框照样去对账、恢复、刷新外层——'
              '改成查整个标签页的所有框（对战/等人/加入中/建房中/天梯页开着都算忙），跳过的下次再对账',
     'test_reconcile_busy_cloud_v1164.mjs'),
    ('v1164', '🔴房间协议在延迟/丢包/时钟偏差/对手捣乱下的 12 类问题（R1–R12）：6904 局随机对战找出来的，每类都有固定种子回归',
     'test_room_fuzz_regress_cloud_v1164.mjs'),
    ('v1164', '客人没进战场就走了，上一局的「要退出这一局吗？…记一场输」确认框还盖在大厅上',
     'test_battle_ui_r2_cloud_v1164.mjs'),
    ('v1164', '「立即同步」失败时只显示 local-empty-refuse-upload 这种代码，老师和孩子看不懂——改成中文原因 + ⟨原话⟩',
     'test_session_r2_cloud_v1164.mjs'),
    ('v1165', '🔴144 个成就里 107 个永远拿不到；阶梯成就数错了东西（数终身毕业词数，复习完 5 个还是 0）',
     'test_ach_series_v1165.mjs'),
    ('v1165', '🔴结算页写「🪙 +21」、钱包实际 +122：复习奖励没算进结算数',
     'test_round_coins_v1165.mjs'),
    ('v1165', '🔴回首页收起来的岛照样下单词录音（4G 上 20 秒 1.16MB）',
     'test_hidden_island_dl_v1165.mjs'),
    ('v1165', '🔴合并 v1164 后：拼写大PK「先起个名字」框不在返回键的浮层表里，按返回关掉的是后面的大厅',
     'test_pk_name_back_cloud_v1165.mjs'),
    ('v1165', '🔴天梯换房「进房中」点取消（或按返回）：自己先前开的那间还开着、别人列得到（v1164 起就有）',
     'test_pk_back_cloud_v1165.mjs'),
    ('v1166', '🔴进过公开房间再进天梯排位，看门狗仍命中隐藏的 .pr_wrap → 6 秒后误弹「这一步没能打开」盖住正常匹配',
     'test_ladder_hardening_v1166.mjs'),
    ('v1166', '🔴天梯全部段位图标读错字段（t.emoji 永远 undefined → 全显示 🐝）；ELO K 值参数名不一致（games vs gamesPlayed → 永远卡在 40 不递减）',
     'test_ladder_hardening_v1166.mjs'),
    ('v1166', '🔴开机云存档恢复抢跑在 hansen_cloud_save 之前导致永久 skip:unavailable；取消建房后立刻重开导致云端残留 2 间房',
     'test_ladder_hardening_v1166.mjs'),
    ('v1166', '🔴交卷前 settleRound 吞掉断网错误导致少算 60/80 分；交卷等待期不更新对手心跳导致 45 秒后重置静默计时超时',
     'test_ladder_hardening_v1166.mjs'),
    ('v1166', '🔴天梯换房外部关屏幽灵房/死房反复重切、自由房 hostRating=0 漏入低分段排位、bgSettle 绕过 R10、对决成就只读旧键与成就墙点击毛刺',
     'test_ladder_hardening_v1166.mjs'),
    ('v1166', '🔴全应用深检①：建房 3 路并发死锁/claimAbandonWin 失败污缓存、PkRecord 时间戳截断与第 3 局定级赛 K 值偏低、好友 presence 报错吞错致全员降级/陌生人伪造与 $gt 边界重复',
     'test_full_audit_v1166.mjs'),
    ('v1166', '🔴全应用深检②：CredGuard fetch 丢 POST/headers/body、BackupBootstrap 缺 CJK 密匙与 DENY、Restore 取消弹报错与冻结未封顶层、Auth 切号残留外人数据、SW opaqueredirect 异常与漏缓存 spelling_pk',
     'test_full_audit_v1166.mjs'),
    ('v1166', '🔴全应用深检③：钻石商店试用期白嫖永久主题漏洞、战力统计遇到对象成绩变 NaN、字母拼拼乐连点双倍记分、连字符词 T-shirt 在拼写练习与 Boss 打字中卡死、成就钱包去重与备份键误扫',
     'test_full_audit_v1166.mjs'),
    ('v1166', '🔴全应用深检④：装备商店 HP Lv11~16 锁死与 HansenToast 崩溃、Boss 特效离场滞留/管理面板 NaN、亮色背景作用域隔离与 Boss 主题开机写死不跟全局亮暗、TTS 0%→85% 音量不恢复、展示页 undefined 图与地图返回不刷状态',
     'test_full_audit_v1166.mjs'),
    ('v1167', '🔴打 Boss 答错时，答错小课卡在第 1.1 秒固定弹出且 z-index(9991) 压在 Boss 攻击特效层(9980) 之上，直接腰斩 Lv4–Lv20/赛季/大陆所有 1.7~5.9 秒 Boss 终极大招高潮',
     'test_boss_cinema_v1167.mjs'),
    ('v1167', '🔴hansen_boss_lock.js 狂怒终极缩放(boss-rage-final) 误读全局 S.level 而非当前实际关卡 getBossLevel()+1，导致满级复仇 Lv1 误放大、未满级复仇 Lv20 漏放大',
     'test_boss_cinema_v1167.mjs'),
    ('v1167', '🔴hansen_weapon_fx.js 暴击伤害数字描边残留驼棕族 #b45309；hansen_boss_anim.js ambientTick 切后台未跳过 DOM 粒子创建',
     'test_boss_cinema_v1167.mjs'),
    ('v1167', '🔴动画版动态 Boss 立绘(HansenBossAlive 28切片柔体+元素气场) 与好莱坞 Boss 攻击特效 2.0(HansenBossCinema 双层法阵/流光/高潮) 及 7 武器大片特效防回归与防晕防泄漏看守',
     'test_boss_cinema_v1167.mjs'),
    ('v1168', '🔴交卷前后断网超 60 秒及对手抢占基础胜负位（联机压测最后 4 颗种子 faults#28 / sweep#663 / sweep#939 / sweep#942）：resolvePending 超时/异常标 _settleOffline、pollResult 持待定词先补齐后再 reportResult、absorbWins 暴露备位文档立即补抓',
     'test_multiplayer_extreme_cloud_v1168.mjs'),
    ('v1168', '🔴交卷后仍有待定词时点「先离开」：close() 抢先 leaveRoom 见 c.fin 为空误写 endedBy:leave 判离场并拒收后续补分，现移交 bgSettle 补齐满真分再收尾且 leaveRoom 非当前房路径同步合并 c.fin',
     'test_multiplayer_extreme_cloud_v1168.mjs'),
    ('v1168', '🔴HansenLadderUI._fromRoom 接可重试错误时落回首页且无取消键在后台静默重连；findByCode 遇房主钟慢误把已开打私密房报成码输错了；joinOnce 满房 status:away 误报 gone；waitForOpponent 钟差客人轮询偏慢与 submitRound 异常漏入 pendingR',
     'test_multiplayer_extreme_cloud_v1168.mjs'),
    ('v1168', '🔴全屋打通与 27 岛同规格：27 岛次日任务 rollDailyQuests 漏清 allDay 致次日备份与云存档报错、岛内大PK漏挂「👥 我的好友」入口、_frame.html 内 boss_hall/season_showcase/land_map 困人或误跳出壳、首页客厅缺 CloudSave/Backup/Restore、独立页主题/静音/音量/成就/小游戏分/切号清理割裂',
     'test_whole_house_connectivity_v1168.mjs'),
    ('v1169', '🔴3D 动态沉浸宠物伙伴舞台与 Boss 全屏终极大招舞台（hansen_3d_stage_v1169.js）：首页与 27 岛实时 60fps 伙伴舞台（4 阶段 8 形态、亲密抚摸、多态情绪与后台省电休眠）及 4 类元素全屏高潮舞台（零震屏零闪屏）',
     'test_3d_stage_v1169.mjs'),
    ('v1170', '🔴科学学习实验室与首屏性能治理（hansen_learning_lab_v1170.js）：FSRS 间隔重复记忆引擎、自然拼读音节切分、口语跟读室与故事剧场；首屏外部词库按需延迟加载守卫（严禁在首页首屏全量阻塞加载）',
     'test_learning_lab_v1170.mjs'),
    ('v1170', '🔴首页首屏延迟加载合同与零阻塞守卫：确保词库大文件与非首屏渲染脚本不拖慢首页打开与空闲 CPU',
     'test_perf_defer_v1170.mjs'),
    ('v1171', '🔴超级拓展生态与真实双端联机合作 Boss（hansen_world_plus_v1171.js）：接入真实 CloudBase 双手机协作房间（hansen_coop_rooms）、家长海报实读 27 岛+天梯真实战绩并转微信可长按保存 img、全 27 岛 FSRS 词库初始化与词典级音节高亮、MediaRecorder 口语自听录音及缓存账本 HansenCanonical.readRO 规范',
     'test_world_plus_v1171.mjs'),
    ('v1171', '🔴v1171 极致完美全链路回归（含真 CloudBase SDK 双手机合作讨伐 Boss、家长周报长按存图、27 岛词库 FSRS 导入、口语录音自听与故事 5 模板）',
     'test_perfection_v1171.mjs'),
    ('v1172', '🔴v1172 苛刻美学/亮色对比度/人体工学 9 项精修：27 岛 #hsnIslandPetCheer 迁出 76px 圆形 .pet-slot 防压扁头像与误触弹窗、#hsnLabModal/#hsnWorldPlusModal 亮色主题深底白字高对比护盾（阻断 hansen_palette.js 全局文字变暗规则，全 9 页签达 WCAG AA）、Boss 选关界面净场不误现大招条、背景滚穿透锁定、iOS 安全区适配、FSRS 进度条与算法反馈、0.65x 慢速跟读与圆角海报/班级奖牌分享',
     'test_aesthetics_ux_v1172.mjs'),
    ('v1173', '🔴主题 2.0 全面焕新与全站 P0/P1 精修：重塑 8 套深/亮高级氛围色板+全站浮层同色洗底+首页快捷氛围坞+设置页深亮分组预览卡；IMAX 5 场景绘本级重绘+离屏预烘焙去每帧 shadowBlur 与冗余 blur(48px) 极光层+商店 5 档筛选；Boss 晨曦亮底特效切 source-over 不发白隐形；根治 land_map 桌面切 6 岛、亮色 10+ 全局吐司/庆祝弹窗深底暗字、首页三列死 CSS 与卡死 scale(.97)、27 岛深色 .speed-combo 隐形与桌面键盘横溢、抽卡室/宠物页/天梯高亮行/头像窄屏箭头与天梯违规 rotate(±14deg)',
     'test_theme2_and_polish_v1173.mjs'),
    ('v1174', '🔴全站皮肤「一换全换」彻底统一与跨层冲突清零：打通 4 层皮肤互斥（显式切全局8色自动退钻石画布与旧基础主题、切基础主题自动回 cosmos、启用钻石/IMAX隐藏首页3D星空与27岛伪元素星空并分亮暗护盾）、首页↔保活#islandFrame↔_frame.html双向实时穿透同步并清理过期试用条；补齐_frame/land_map/boss_hall/season_showcase/spelling_bee(含aurora/woods与解除单向锁)全部独立页皮肤；实验室/世界扩展/头像/结晶/装备(auto跟随)/错题本/好友天梯对战全面适配8套皮肤；修复新手引导黄底白字、配对绿卡被刷白、大陆卡详情暗底护盾与全站边角对比度',
     'test_total_skin_sync_v1174.mjs'),
]

# CHANGELOG 里从这一版起开始要求登记（更早的版本不追溯）
SINCE = 1059


def _read(name):
    p = os.path.join(ROOT, name)
    try:
        return open(p, encoding='utf-8', errors='replace').read()
    except Exception:
        return ''


def check():
    problems = []

    # ① 登记的看守者必须真实存在
    guards_src = _read('hansen_guards_v1068.py')
    for ver, symptom, keeper in REGISTRY:
        if keeper.endswith('.mjs') or keeper.endswith('.py'):
            if not os.path.exists(os.path.join(ROOT, keeper)):
                problems.append('%s 登记的看守文件不存在: %s' % (ver, keeper))
        else:
            if ('def %s(' % keeper) not in guards_src:
                problems.append('%s 登记的守卫函数不存在: %s' % (ver, keeper))

    # ② CHANGELOG 里带 🔴 的版本必须在册
    #    （🔴 是本项目标记「这是个真事故/关键修复」的约定）
    ch = _read('CHANGELOG.md')
    registered = set(v for v, _, _ in REGISTRY)
    for m in re.finditer(r'^## (v(\d+))[^\n]*\n(.*?)(?=\n## v|\Z)', ch, re.S | re.M):
        ver, num, body = m.group(1), int(m.group(2)), m.group(3)
        if num < SINCE:
            continue
        if '🔴' in body and ver not in registered:
            problems.append(
                '%s 的 CHANGELOG 里有 🔴 关键修复，却没在事故登记册里登记看守者' % ver)

    return problems


def main():
    print('=' * 62)
    print('📒 贾维斯 · 事故登记册   共 %d 条' % len(REGISTRY))
    print('=' * 62)
    problems = check()
    if problems:
        print('\n❌ 登记册发现 %d 个问题:' % len(problems))
        for p in problems:
            print('   - ' + p)
        print('\n   规矩：每修一个 bug，就得在 REGISTRY 里登记「谁来看守」，')
        print('        并确保那个守卫/测试真实存在。靠记性的流程一定会丢。')
        return 1
    print('\n✅ 每一条已登记事故都有真实存在的守卫或回归测试看守')
    print('   （v%d 以来带 🔴 的版本均已登记）' % SINCE)
    return 0


if __name__ == '__main__':
    sys.exit(main())
