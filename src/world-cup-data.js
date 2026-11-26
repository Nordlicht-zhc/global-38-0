(function (root) {
  "use strict";

  // Actual 2026 entrants and draw slots A1-L4; baseline is a gameplay estimate, not a FIFA rating.
  const nations = [
    ["mex", "墨西哥", "Mexico", 203, 77], ["rsa", "南非", "South Africa", 467, 69],
    ["kor", "韩国", "South Korea", 451, 75], ["cze", "捷克", "Czechia", 450, 76],
    ["can", "加拿大", "Canada", 206, 75], ["bih", "波黑", "Bosnia-Herzegovina", 452, 73],
    ["qat", "卡塔尔", "Qatar", 4398, 68], ["sui", "瑞士", "Switzerland", 475, 79],
    ["bra", "巴西", "Brazil", 205, 83], ["mar", "摩洛哥", "Morocco", 2869, 78],
    ["hai", "海地", "Haiti", 2654, 66], ["sco", "苏格兰", "Scotland", 580, 75],
    ["usa", "美国", "United States", 660, 77], ["par", "巴拉圭", "Paraguay", 210, 74],
    ["aus", "澳大利亚", "Australia", 628, 74], ["tur", "土耳其", "Türkiye", 465, 78],
    ["ger", "德国", "Germany", 481, 82], ["cuw", "库拉索", "Curaçao", 11678, 65],
    ["civ", "科特迪瓦", "Ivory Coast", 4789, 76], ["ecu", "厄瓜多尔", "Ecuador", 209, 76],
    ["ned", "荷兰", "Netherlands", 449, 81], ["jpn", "日本", "Japan", 627, 77],
    ["swe", "瑞典", "Sweden", 466, 77], ["tun", "突尼斯", "Tunisia", 659, 71],
    ["bel", "比利时", "Belgium", 459, 80], ["egy", "埃及", "Egypt", 2620, 73],
    ["irn", "伊朗", "Iran", 469, 73], ["nzl", "新西兰", "New Zealand", 2666, 67],
    ["esp", "西班牙", "Spain", 164, 83], ["cpv", "佛得角", "Cape Verde", 2597, 69],
    ["ksa", "沙特阿拉伯", "Saudi Arabia", 655, 70], ["uru", "乌拉圭", "Uruguay", 212, 79],
    ["fra", "法国", "France", 478, 84], ["sen", "塞内加尔", "Senegal", 654, 77],
    ["irq", "伊拉克", "Iraq", 4375, 68], ["nor", "挪威", "Norway", 464, 77],
    ["arg", "阿根廷", "Argentina", 202, 83], ["alg", "阿尔及利亚", "Algeria", 624, 75],
    ["aut", "奥地利", "Austria", 474, 77], ["jor", "约旦", "Jordan", 2917, 66],
    ["por", "葡萄牙", "Portugal", 482, 82], ["cod", "刚果（金）", "Congo DR", 2850, 73],
    ["uzb", "乌兹别克斯坦", "Uzbekistan", 2570, 69], ["col", "哥伦比亚", "Colombia", 208, 78],
    ["eng", "英格兰", "England", 448, 83], ["cro", "克罗地亚", "Croatia", 477, 79],
    ["gha", "加纳", "Ghana", 4469, 73], ["pan", "巴拿马", "Panama", 2659, 68]
  ].map(([id, name, nameEn, espnId, baseline], index) => ({ id, name, nameEn, espnId, baseline, group: "ABCDEFGHIJKL"[Math.floor(index / 4)], aliases: [name, nameEn] }));

  const positionRoles = { GK: "GK", LB: "DEF", CB: "DEF", RB: "DEF", LWB: "DEF", RWB: "DEF", CDM: "MID", CM: "MID", CAM: "MID", LM: "MID", RM: "MID", LW: "FWD", RW: "FWD", CF: "FWD", ST: "FWD" };
  // Every shape adjustment sums to zero: advantages always have a trade-off.
  const formation = (slots, attack = 0, midfield = 0, defense = 0) => ({
    slots: slots.split(" "), positions: slots.split(" ").map((pos) => positionRoles[pos]), attack, midfield, defense
  });

  root.G38WorldCupData = {
    version: 2,
    // Null dates keep the preview open. Set ISO timestamps to schedule the event.
    event: { id: "world-cup-2026-v2", opensAt: null, closesAt: null },
    nations,
    balanceVersion: 2,
    positionRoles,
    positions: ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"],
    formations: {
      "4-3-3": formation("GK LB CB CB RB CM CM CAM LW ST RW", 1, 0, -1),
      "4-4-2": formation("GK LB CB CB RB LM CM CM RM ST ST"),
      "4-2-3-1": formation("GK LB CB CB RB CDM CDM LM CAM RM ST", -0.5, 1, -0.5),
      "3-5-2": formation("GK CB CB CB LM CM CDM CM RM ST ST", 0, 0.5, -0.5),
      "4-5-1": formation("GK LB CB CB RB LM CM CDM CM RM ST", -1, 0, 1),
      "3-4-3": formation("GK CB CB CB LM CM CM RM LW ST RW", 1, -1, 0),
      "5-4-1": formation("GK LB CB CB CB RB LM CM CM RM ST", -2, 0, 2),
      "4-1-2-1-2": formation("GK LB CB CB RB CDM CM CM CAM ST ST", 0.5, -0.5, 0),
      "4-4-1-1": formation("GK LB CB CB RB LM CM CM RM CAM ST", -0.5, 0, 0.5),
      "3-4-1-2": formation("GK CB CB CB LM CM CM RM CAM ST ST", 1, 0, -1),
      "4-2-2-2": formation("GK LB CB CB RB CDM CDM CAM CAM ST ST", 1, -1, 0),
      "5-3-2": formation("GK LB CB CB CB RB CM CDM CM ST ST", 0, -1, 1)
    },
    tactics: [
      { id: "balanced", name: "均衡推进", nameEn: "Balanced", attack: 0, defense: 0, fatigue: 6 },
      { id: "press", name: "高位压迫", nameEn: "High press", attack: 3, defense: -1, fatigue: 11 },
      { id: "counter", name: "防守反击", nameEn: "Counter attack", attack: -1, defense: 3, fatigue: 5 }
    ]
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
