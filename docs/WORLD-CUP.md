# 2026 世界杯征程 / World Cup 2026 journey

首页「世界杯征程」提供实际 48 支参赛队和 A～L 分组。每组四队单循环，前两名和成绩最好的八个第三名晋级 32 强；随后进行 32 强、16 强、八强、半决赛、三四名决赛和决赛，共 104 场。冠军出场八次，三四名决赛与决赛分开模拟，决赛球队会显示等待决赛提示。

The actual 48 entrants and groups A–L play a 104-match tournament. Group winners, runners-up and the eight best third-placed teams reach the round of 32. A separate third-place play-off precedes the final; champions play eight matches.

赛制及淘汰赛路径依据 [FIFA 官方规程](https://digitalhub.fifa.com/m/636f5c9c6f29771f/original/FWC2026_regulations_EN.pdf) 第 12～14 条和附录 C；第三名对阵采用全部 495 种组合，不临时抽签。小组同分先比较相互战绩，并对仍同分的子集重新比较；然后比较整体净胜球、进球和模拟纪律分。最后一级采用 2026-06-11 的 FIFA 排名，名次数字越小越优先，仍并列时比较更早一期排名。该期 48 支参赛队排名各不相同，无需追加更早一期。模拟赛果与纪律分均不代表真实比赛结果。

Knockout routes and all 495 third-place allocations follow FIFA regulations. Group ties prioritize head-to-head results and reapply those criteria to still-tied subsets, then overall goal difference, goals and simulated conduct. Final ties use the FIFA ranking released on 2026-06-11, with lower ranks taking priority. Shared ranks fall back to earlier releases; all 48 entrants have distinct ranks in this snapshot.

排名快照保存在 src/world-cup-rankings.js，记录了日期、[FIFA 官方用途说明](https://ar.fifa.com/fifa-rankings/world-ranking/men/news/argentina-reclaim-top-spot-mens-world-ranking-fifa-coca-cola)、[MLS 完整 48 队排名表](https://www.mlssoccer.com/competitions/fifa-world-cup/news/fifa-world-rankings-every-team-at-the-world-cup)和 Wildstat 交叉核对来源。新存档保存排名快照；旧版 v2 存档采用固定的赛前排名，不重赛、不改写已经生成的淘汰赛对阵。运行 node docs/fifa-ranking-check.cjs 可检查排名比较与往期回退规则。

支持 12 种阵型：4-3-3、4-4-2、4-2-3-1、3-5-2、4-5-1、3-4-3、5-4-1、4-1-2-1-2、4-4-1-1、3-4-1-2、4-2-2-2、5-3-2。区分边后卫、中卫、后腰、前腰、边中场、边锋与中锋；详细位置可核对时按适配扣分，相近位置 2 点、同类客串 4 点、跨线 6～12 点，只有 ESPN 粗略位置的球员仍按大类处理。阵型额外加成的攻防中场之和为零，人数调整也保持总和为零，避免相同阵容下出现无代价优势。换阵保留适配首发；「按位置和体能推荐首发」会重新计算整套最优分配，避免把最佳中卫先占到边后卫位置。门将与外场球员不能互换。

All twelve formations use specific positions where data supports them, with 2/4/6–12 point fit penalties. Broad-only players retain role-level fit. Shape bonuses and manpower adjustments each sum to zero across attack, midfield and defense. Formation changes retain suitable starters; the fit-starters action optimizes the full XI by rating, fit and fitness using a rectangular assignment algorithm. No duplicate starters or goalkeeper/outfield swaps are allowed.

国家队真实姓名及位置来自 ESPN 的 fifa.world 球员接口，离线快照为 2026-10-26，记录于 src/world-cup-squads.js 的 capturedAt/source 字段。共 1,247 条球员记录，47 队各 26 人、奥地利 25 人，未编造缺失球员，也不声称这份快照经过 FIFA 官方最终名单认证。评分尽量匹配现有俱乐部库；未匹配球员采用确定性的游戏估算评分，界面以「估」或 ~ 标明。原联赛和赛季数据库未修改。

Real names and broad positions come from ESPN's fifa.world roster endpoints, saved offline on 2026-10-26 with capture and source metadata. The snapshot contains 1,247 player records: 47 squads of 26 and Austria with 25. No missing players are fabricated; the snapshot is not claimed to be a FIFA-certified final squad list. Club ratings require a normalized name and compatible nationality; remaining ratings are marked ~.

2026-10-28 首批补充 12 条以 ESPN ID 和国家队双重绑定的 FC 26 评分参考，保存在 src/world-cup-player-ratings.js。梅西 86、C 罗 85、内马尔 83、坎特 85，另包括孙兴慜、马赫雷斯、布努、德保罗、鲁本·内维斯、马内、特奥和坎塞洛。11 条来自可确认 FC 26 版本的 EA 资料；内马尔使用 FUT.GG 与 FIFA Index 两份社区资料交叉核对，单独标记 community，不能称为 EA 官方核验。EA 链接可能随时间切换新版本，记录中的 edition 固定为 FC 26，不自动追随 FC 27。全部 1,247 条生成记录中仍有 830 条估算评分；本批没有宣称核验所有球员。队内及全体球员 ID 重复数为零，无效评分为零，五大联赛仍为 20/20/20/18/18 队，原赛季球员文件未修改。

The first reviewed batch binds twelve FC 26 references to ESPN player IDs plus national-team IDs. Eleven use EA FC 26 references; Neymar uses independently cross-checked community references, explicitly marked community. Editions are fixed rather than following links that may now show FC 27. 830 of the 1,247 generated player records remain estimates. IDs are unique and ratings valid; original season data and league sizes are unchanged.

世界杯使用独立 localStorage 键 g38-world-cup-2026-v2 与 g38-world-cup-history-2026-v2，不写入俱乐部生涯、主模式历史或成就。旧 16 队试玩存档与纪念册保留原键，不覆盖、不强行转换为新赛制。存档保存完整球队快照、阵型、首发、体能和赛程；名单更新不会改变已开局的球队。

World Cup 2026 uses separate versioned save and journal keys. The old 16-team preview keys are retained without forcing incompatible migration. Saves snapshot squads, formation, starters, fitness and fixtures independently of club careers.

src/world-cup-data.js 的 event.opensAt、event.closesAt 接受带时区的 ISO 时间，null 表示不限制对应边界。窗口仅限制新开局，已有征程可继续。目前保持开放试玩。均衡、压迫、反击分别消耗 6、11、5 点体能，替补每轮恢复 12 点；AI 首发也累积疲劳。

Timezone-qualified event boundaries limit new entries; existing journeys remain playable. Null boundaries keep the preview open. Balanced, press and counter tactics cost 6, 11 and 5 fitness; reserves recover 12 per round. AI teams now track individual fitness with the same rules, evaluate all twelve formations using full-XI fit, and choose balanced/press/counter tactics based on relative strength and freshness. Their plans are deterministic, previewed before the match, and recorded with starters in match setups.

评分修订只影响新建征程。旧存档保留全部球员评分快照、已完成赛果和已有淘汰赛对阵；下一轮比赛开始时补齐 AI 体能字段，从旧首发的已出场次数推算疲劳，此后使用新选阵轮换逻辑。该迁移不重写球员评分，也不重赛。详细位置规则与阵型平衡参数会用于后续比赛。

运行 node docs/world-cup-balance-check.cjs 检查评分身份、同名保护、12 种阵型无无代价优势、具体位置、整体最优首发、AI 战术与轮换、旧存档迁移和确定性。node docs/world-cup-check.cjs 覆盖所有球队与阵型切换、495 行分配表、48 届完整杯赛（每个可选国家各一届）以及赛程和存档。先启动独立 Chromium 测试资料目录的 9339 调试端口，再运行 node docs/world-cup-browser-check.cjs <截图目录>，检查双语、对手预告与实际首发一致、推荐首发、换阵、104 场流程、刷新恢复与手机布局；脚本自行启动并关闭 8019 预览服务。刷新名单可运行 node docs/update-world-cup-squads.cjs，需要网络；正常游戏无需联网加载名单。
