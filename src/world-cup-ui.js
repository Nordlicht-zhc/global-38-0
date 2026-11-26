(() => {
  "use strict";

  const core = window.G38WorldCup;
  const data = window.G38WorldCupData;
  const saveKey = "g38-world-cup-2026-v2";
  const historyKey = "g38-world-cup-history-2026-v2";
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const text = (zh, en) => document.documentElement.lang.startsWith("en") ? en : zh;
  const name = (team) => text(team.name, team.nameEn);
  const button = (label, action, className = "btn btn-primary") => {
    const node = el("button", className, label);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  };
  let state = null;
  let teams = null;
  let choosing = false;
  let selectedId = "arg";
  let selectedFormation = "4-3-3";
  let standingsGroup = null;
  let saveError = false;
  let corruptSave = false;
  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
  };
  const persist = () => {
    try {
      localStorage.setItem(saveKey, JSON.stringify(state));
      saveError = false;
    } catch { saveError = true; }
  };
  const getTeam = (id) => state.teams.find((team) => team.id === id);
  const stageName = (stage) => stage < 3 ? text(`小组赛 · 第 ${stage + 1} 轮`, `Group stage · Matchday ${stage + 1}`)
    : [text("32 强赛", "Round of 32"), text("16 强赛", "Round of 16"), text("八强赛", "Quarter-finals"), text("半决赛", "Semi-finals"), text("三四名决赛", "Third-place play-off"), text("决赛", "Final")][stage - 3];

  const banner = el("section", "wc-banner");
  banner.dataset.g38Localized = "true";
  document.querySelector(".setup-hero").after(banner);
  const dialog = el("dialog", "wc-dialog");
  dialog.dataset.g38Localized = "true";
  dialog.id = "worldCupDialog";
  dialog.setAttribute("aria-labelledby", "worldCupTitle");
  document.body.appendChild(dialog);

  function renderBanner() {
    banner.replaceChildren();
    const copy = el("div", "wc-banner-copy");
    copy.append(el("span", "wc-tag", text("限时赛事 · 试玩开放", "Limited event · Preview")), el("h2", "", text("世界杯征程", "World Cup journey")),
      el("p", "", text("2026 世界杯，48 队全部登场。选择阵型，走过八场比赛，争夺一座奖杯。", "All 48 teams of World Cup 2026. Choose your formation. Eight matches to lift the trophy.")));
    const open = button(text("进入世界杯", "Enter World Cup"), () => {
      const stored = read(saveKey);
      try { corruptSave = Boolean(localStorage.getItem(saveKey) && !core.valid(stored)); } catch { corruptSave = false; }
      state = saveError && core.valid(state) ? state : core.valid(stored) ? stored : null;
      choosing = !state;
      standingsGroup = null;
      try {
        teams = core.buildTeams(SEASON_PLAYERS["2025-26"].clubs);
      } catch (error) {
        console.error(error);
        dialog.replaceChildren(el("p", "", text("球员库加载失败，请刷新后重试。", "Player data could not load. Refresh and try again.")), button(text("关闭", "Close"), () => dialog.close()));
        dialog.showModal();
        return;
      }
      render();
      dialog.showModal();
    }, "btn wc-enter");
    open.id = "worldCupOpenBtn";
    banner.append(copy, open);
  }

  function render() {
    dialog.replaceChildren();
    const header = el("header", "wc-header");
    const titles = el("div");
    const title = el("h2", "", text("世界杯征程", "World Cup journey"));
    title.id = "worldCupTitle";
    titles.append(el("span", "wc-tag", text("2026 世界杯 · 48 队 · 104 场", "World Cup 2026 · 48 teams · 104 matches")), title);
    const actions = el("div", "wc-actions");
    actions.append(button(text("English", "中文"), () => {
      document.getElementById("langToggle").click();
      render();
    }, "btn btn-ghost"), button(text("返回主页", "Back to home"), () => dialog.close(), "btn btn-ghost"));
    header.append(titles, actions);
    dialog.appendChild(header);
    const body = el("div", "wc-body");
    dialog.appendChild(body);
    if (saveError) {
      const warning = el("p", "wc-warning", text("本地保存失败，请保持页面打开；可重试保存。", "Local save failed. Keep this page open and retry saving."));
      warning.setAttribute("role", "alert");
      warning.append(button(text("重试保存", "Retry save"), () => { persist(); render(); }, "btn btn-ghost"));
      body.appendChild(warning);
    }
    if (choosing) renderSelection(body);
    else renderTournament(body);
    // Keep keyboard progression useful when the button that triggered a render was removed.
    if (dialog.open) dialog.querySelector("[data-primary-action]")?.focus({ preventScroll: true });
  }

  function renderSelection(body) {
    const selectionSummary = el("span", "wc-muted");
    const updateSummary = () => { selectionSummary.textContent = `${name(teams.find((t) => t.id === selectedId))} · ${selectedFormation}`; };
    updateSummary();
    body.append(el("h3", "wc-section-title", text("这一次，为你的国家队而战。", "This time, lead your nation.")),
      el("p", "wc-muted", text("采用 2026 年实际 48 队与 A～L 分组：各组前两名及最佳 8 个第三名晋级 32 强，包含三四名决赛，共 104 场。", "The actual 48 entrants and groups A–L: top two in each group plus the eight best third-placed teams reach the round of 32. Includes the third-place play-off, 104 matches in total.")),
      el("p", "wc-muted", text("真实球员名单来自 ESPN 国家队快照。核心球员补充了 FC 26 参考评分，其余沿用现有库或明确标注「估」。12 种阵型区分具体位置，对手也会选阵和轮换；评分更新只用于新征程。", "Real players from an ESPN national-team snapshot. Core players have reviewed FC 26 references; remaining ratings use the club pool or are marked ~. All 12 formations use specific positions, and opponents adapt and rotate. Rating updates apply to new journeys.")));
    const status = core.availability();
    const event = data.event;
    body.appendChild(el("p", "wc-event-note", status === "upcoming" ? text("活动尚未开始，已开启的征程仍可继续。", "The event has not started. Existing journeys remain playable.")
      : status === "closed" ? text("新征程入口已关闭，已有征程仍可继续。", "New entries are closed. Existing journeys remain playable.")
        : event.closesAt ? text(`开放至 ${new Date(event.closesAt).toLocaleString("zh-CN")}；已开启的征程可在结束后继续。`, `Open until ${new Date(event.closesAt).toLocaleString("en-GB")}; existing journeys remain playable afterward.`)
          : text("当前为开放试玩，暂未设置截止时间。进度独立保存在此浏览器。", "Open preview with no closing date set. Progress is saved separately in this browser.")));
    if (corruptSave) body.appendChild(el("p", "wc-warning", text("上次世界杯存档无法读取，可以重新开始。", "The previous World Cup save could not be read. You can start again.")));
    if (read("g38-world-cup-preview-v1")) body.appendChild(el("p", "wc-muted", text("旧版 16 队试玩存档已保留；2026 世界杯使用独立的新征程。", "Your old 16-team preview save is retained. World Cup 2026 starts a separate journey.")));
    const formationField = el("label", "wc-formation-field");
    formationField.appendChild(el("span", "", text("出征阵型", "Starting formation")));
    const formationSelect = el("select");
    formationSelect.id = "worldCupSetupFormation";
    Object.keys(data.formations).forEach((id) => {
      const option = el("option", "", id);
      option.value = id;
      option.selected = selectedFormation === id;
      formationSelect.appendChild(option);
    });
    formationSelect.addEventListener("change", () => { selectedFormation = formationSelect.value; updateSummary(); });
    formationField.appendChild(formationSelect);
    body.appendChild(formationField);
    const grid = el("div", "wc-nations");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", text("选择国家队", "Choose a nation"));
    const updateSelection = () => {
      updateSummary();
      grid.querySelectorAll("button").forEach((node) => {
        const selected = node.dataset.nation === selectedId;
        node.classList.toggle("selected", selected);
        node.setAttribute("aria-pressed", String(selected));
      });
    };
    teams.forEach((team) => {
      const card = button("", () => { selectedId = team.id; updateSelection(); }, "wc-nation");
      card.dataset.nation = team.id;
      card.append(el("span", "wc-code", `${team.group} · ${team.id.toUpperCase()}`), el("strong", "", name(team)),
        el("span", "wc-muted", text(`参考实力 ${team.strength} · ${team.players.length} 人`, `Strength ${team.strength} · ${team.players.length} players`)));
      grid.appendChild(card);
    });
    updateSelection();
    body.appendChild(grid);
    const actions = el("div", "wc-actions wc-selection-actions");
    const start = button(state ? text("替换当前征程并开赛", "Replace current journey and start") : text("带队出征", "Start journey"), () => {
      if (core.availability() !== "open") { render(); return; }
      state = core.create(teams, selectedId, crypto.getRandomValues(new Uint32Array(1))[0], selectedFormation);
      standingsGroup = null;
      choosing = false;
      corruptSave = false;
      persist();
      render();
    }, "btn wc-enter");
    start.disabled = status !== "open";
    start.dataset.primaryAction = "true";
    actions.append(selectionSummary, start);
    if (state) actions.appendChild(button(text("返回当前征程", "Return to current journey"), () => { choosing = false; render(); }, "btn btn-ghost"));
    body.appendChild(actions);
    renderHistory(body);
  }

  function renderTournament(body) {
    const team = getTeam(state.nationId);
    const upcoming = core.fixtures(state);
    const userMatch = upcoming.find((pair) => pair.includes(state.nationId));
    const active = !state.finished && Boolean(userMatch);
    const hero = el("section", "wc-matchday");
    const detail = el("div");
    detail.appendChild(el("p", "wc-tag", state.finished ? text("本届征程已完成", "Journey complete") : stageName(state.round)));
    detail.appendChild(el("h3", "", state.finished ? text(`冠军：${name(getTeam(state.champion))}`, `Champions: ${name(getTeam(state.champion))}`)
      : userMatch ? `${name(getTeam(userMatch[0]))}  vs  ${name(getTeam(userMatch[1]))}`
        : state.round === 7 && state.finalPair.includes(team.id) ? text("决赛席位已锁定，先见证三四名决赛。", "Your final awaits. Follow the third-place play-off first.")
          : text("你的球队已出局，继续见证冠军诞生。", "Your team is out. Follow the race to the trophy.")));
    detail.appendChild(el("p", "wc-muted", text(`${name(team)} · 首发实力 ${Math.round(core.profile(state, team.id).overall)} · 已完成 ${state.results.filter((m) => [m.home, m.away].includes(team.id)).length} 场`, `${name(team)} · XI strength ${Math.round(core.profile(state, team.id).overall)} · ${state.results.filter((m) => [m.home, m.away].includes(team.id)).length} matches played`)));
    hero.appendChild(detail);
    const actions = el("div", "wc-actions");
    if (!state.finished) {
      const play = button(active ? text("开始本轮比赛", "Play matchday") : text("模拟下一轮", "Simulate next round"), () => {
        core.advance(state);
        persist();
        if (state.finished) recordHistory();
        render();
        dialog.querySelector(".wc-latest")?.scrollIntoView({ block: "nearest" });
      }, "btn wc-enter");
      play.dataset.primaryAction = "true";
      actions.appendChild(play);
    }
    actions.appendChild(button(text("另选球队", "Choose another nation"), () => { choosing = true; render(); }, "btn btn-ghost"));
    hero.appendChild(actions);
    body.appendChild(hero);
    if (userMatch) {
      const opponentId = userMatch.find((id) => id !== team.id);
      const plan = core.planAi(state, opponentId, team.id);
      const tactic = data.tactics.find((t) => t.id === plan.tactic);
      body.appendChild(el("p", "wc-opponent", text(`对手预计首发：${name(getTeam(opponentId))} · ${plan.formation} · ${name(tactic)} · 平均体能 ${Math.round(plan.averageFitness)}`, `Expected opponent lineup: ${name(getTeam(opponentId))} · ${plan.formation} · ${name(tactic)} · Average fitness ${Math.round(plan.averageFitness)}`)));
    }
    if (state.finished) {
      const matches = state.results.filter((m) => [m.home, m.away].includes(team.id));
      const wins = matches.filter((m) => m.winner === team.id).length;
      const draws = matches.filter((m) => !m.winner).length;
      const finish = state.champion === team.id ? text("冠军纪念", "Champion's honour") : state.finalPair.includes(team.id) ? text("亚军", "Runners-up")
        : state.third === team.id ? text("季军", "Third place") : matches.at(-1).stage === 7 ? text("第四名", "Fourth place") : stageName(matches[matches.length - 1].stage);
      body.appendChild(el("p", "wc-recap", text(`${name(team)}的征程：${finish}，${wins} 胜 ${draws} 平 ${matches.length - wins - draws} 负。成绩已留在世界杯纪念册。`, `${name(team)}: ${finish}, ${wins} wins, ${draws} draws, ${matches.length - wins - draws} losses. Saved to your World Cup journal.`)));
    }
    const columns = el("div", "wc-columns");
    const squad = el("section", "wc-squad");
    squad.appendChild(el("h3", "wc-section-title", text("首发与战术", "Lineup & tactics")));
    const formationField = el("label", "wc-formation-field");
    formationField.appendChild(el("span", "", text("比赛阵型", "Match formation")));
    const formationSelect = el("select");
    formationSelect.id = "worldCupFormation";
    formationSelect.disabled = state.finished || (!active && !(state.round === 7 && state.finalPair.includes(team.id)));
    Object.keys(data.formations).forEach((id) => {
      const option = el("option", "", id);
      option.value = id;
      option.selected = state.formation === id;
      formationSelect.appendChild(option);
    });
    formationSelect.addEventListener("change", () => {
      core.changeFormation(state, formationSelect.value);
      persist();
      render();
      dialog.querySelector("#worldCupFormation")?.focus({ preventScroll: true });
    });
    formationField.appendChild(formationSelect);
    squad.appendChild(formationField);
    const pitch = el("div", "wc-formation-pitch");
    pitch.setAttribute("aria-label", text(`${state.formation} 首发布局`, `${state.formation} starting lineup`));
    const lines = [1, ...state.formation.split("-").map(Number)];
    let offset = 0;
    const pitchLines = lines.map((count) => {
      const row = el("div", "wc-pitch-line");
      state.lineup.slice(offset, offset + count).forEach((id) => {
        const player = team.players.find((p) => p.id === id);
        const item = el("span", "wc-pitch-player");
        item.append(el("strong", "", `${player.estimated ? "~" : ""}${player.rate}`), el("small", "", player.name));
        row.appendChild(item);
      });
      offset += count;
      return row;
    });
    pitch.append(...pitchLines.reverse());
    squad.appendChild(pitch);
    squad.appendChild(el("p", "wc-muted", text("压迫提升进攻但消耗更多体能；替补每轮恢复 12 点。体能会影响实力。", "Pressing boosts attack but costs more fitness. Reserves recover 12 per round. Fitness affects strength.")));
    const tactics = el("div", "wc-tactics");
    data.tactics.forEach((tactic) => {
      const node = button(`${name(tactic)} · ${text("消耗", "cost")} ${tactic.fatigue}`, () => { state.tactic = tactic.id; persist(); render(); }, "btn btn-ghost");
      node.setAttribute("aria-pressed", String(state.tactic === tactic.id));
      node.disabled = !active;
      tactics.appendChild(node);
    });
    squad.appendChild(tactics);
    const recommend = button(text("按位置和体能推荐首发", "Pick fit starters"), () => {
      state.lineup = core.selectLineup(team, state.formation, [], state.fitness);
      persist();
      render();
    }, "btn btn-ghost");
    recommend.id = "worldCupRecommendLineup";
    recommend.disabled = !active;
    squad.appendChild(recommend);
    core.slots(state.formation).forEach((position, index) => {
      const label = el("label", "wc-player-row");
      label.appendChild(el("span", "wc-position", position));
      const select = el("select");
      select.setAttribute("aria-label", text(`首发位置 ${index + 1}，${position}`, `Starting slot ${index + 1}, ${position}`));
      select.disabled = !active;
      team.players.filter((p) => Number.isFinite(core.fitPenalty(p, position))).sort((a, b) => core.fitPenalty(a, position) - core.fitPenalty(b, position) || b.rate - a.rate).forEach((p) => {
        const penalty = core.fitPenalty(p, position);
        const option = el("option", "", `${p.name} · ${p.estimated ? text("估", "~") : ""}${p.rate} · ${text("体能", "fitness")} ${state.fitness[p.id]}${penalty ? text(` · 适配 -${penalty}`, ` · fit -${penalty}`) : ""}`);
        option.title = p.ratingSource?.edition ? `${p.ratingSource.edition} · ${p.ratingSource.type === "ea" ? "EA" : text("社区资料复核", "Community reference")} · ${p.ratingSource.url}` : p.estimated ? text("游戏估算评分", "Estimated game rating") : text("现有俱乐部球员库评分", "Existing club-pool rating");
        option.value = p.id;
        option.selected = state.lineup[index] === p.id;
        select.appendChild(option);
      });
      select.addEventListener("change", () => {
        const previous = state.lineup[index];
        const occupied = state.lineup.indexOf(select.value);
        if (occupied >= 0) state.lineup[occupied] = previous;
        state.lineup[index] = select.value;
        persist();
        render();
        dialog.querySelectorAll(".wc-player-row select")[index]?.focus();
      });
      label.appendChild(select);
      squad.appendChild(label);
    });
    squad.appendChild(el("p", "wc-muted", text("换阵保留适配首发并自动补位；相近位置扣 2 点，同类客串扣 4 点，跨线客串扣 6～12 点。只有粗略位置资料的球员按位置大类处理，门将不能与外场互换。", "Formation changes retain suitable starters. Adjacent positions cost 2 rating points, same-role cover costs 4, and cross-role cover costs 6–12. Players with broad position data use role-level fit. Goalkeepers cannot swap with outfield players.")));
    columns.appendChild(squad);
    const progress = el("section", "wc-progress");
    progress.appendChild(el("h3", "wc-section-title", text("小组积分", "Group standings")));
    const rankingDate = (state.fifaRankingReleases || window.G38WorldCupRankings)[0].date;
    progress.appendChild(el("p", "wc-muted", text(`同分优先比较相互战绩，再比较净胜球、进球及模拟公平竞赛分；最终采用 ${rankingDate} 的 FIFA 排名，名次越小越优先。`, `Points ties use head-to-head results, then goal difference, goals and simulated conduct. Final ties use the FIFA ranking dated ${rankingDate}; lower ranks take priority.`)));
    const groupField = el("label", "wc-formation-field");
    groupField.appendChild(el("span", "", text("查看分组", "View group")));
    const groupSelect = el("select");
    groupSelect.id = "worldCupGroup";
    const chosenGroup = standingsGroup || team.group;
    ["all", ..."ABCDEFGHIJKL"].forEach((group) => {
      const option = el("option", "", group === "all" ? text("全部 12 组", "All 12 groups") : text(`${group} 组`, `Group ${group}`));
      option.value = group;
      option.selected = group === chosenGroup;
      groupSelect.appendChild(option);
    });
    groupSelect.addEventListener("change", () => { standingsGroup = groupSelect.value; render(); dialog.querySelector("#worldCupGroup")?.focus({ preventScroll: true }); });
    groupField.appendChild(groupSelect);
    progress.appendChild(groupField);
    state.groups.forEach((group, index) => {
      if (chosenGroup !== "all" && chosenGroup !== "ABCDEFGHIJKL"[index]) return;
      const table = el("table", "wc-table");
      table.appendChild(el("caption", "", text(`${"ABCDEFGHIJKL"[index]} 组`, `Group ${"ABCDEFGHIJKL"[index]}`)));
      const head = el("thead");
      const row = el("tr");
      [text("球队", "Team"), text("赛", "P"), text("净胜", "GD"), text("积分", "Pts")].forEach((label) => {
        const cell = el("th", "", label);
        cell.scope = "col";
        row.appendChild(cell);
      });
      head.appendChild(row);
      table.appendChild(head);
      const tbody = el("tbody");
      core.table(state, group).forEach((entry, rank) => {
        const tr = el("tr", entry.id === team.id ? "wc-user" : "");
        [`${rank + 1}. ${name(getTeam(entry.id))}`, entry.played, entry.gf - entry.ga, entry.points].forEach((value) => tr.appendChild(el("td", "", value)));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      progress.appendChild(table);
    });
    progress.appendChild(el("h3", "wc-section-title", text("最佳第三名", "Best third-placed teams")));
    progress.appendChild(el("p", "wc-muted", state.round < 3 ? text("暂列前八名处于晋级区，小组赛结束后确定。", "The provisional top eight occupy qualifying places, confirmed after the group stage.") : text("前八名晋级 32 强，对阵按 FIFA 495 种组合表分配。", "The top eight advance to the round of 32, allocated using FIFA's 495-combination table.")));
    const thirdTable = el("table", "wc-table wc-thirds");
    const thirdHead = el("thead");
    const thirdHeader = el("tr");
    [text("排名／球队", "Rank / Team"), text("净胜", "GD"), text("积分", "Pts")].forEach((label) => {
      const cell = el("th", "", label);
      cell.scope = "col";
      thirdHeader.appendChild(cell);
    });
    thirdHead.appendChild(thirdHeader);
    thirdTable.appendChild(thirdHead);
    const thirdBody = el("tbody");
    core.thirdPlaces(state).forEach((entry, rank) => {
      const row = el("tr", `${rank < 8 ? "wc-qualifier" : ""}${entry.id === team.id ? " wc-user" : ""}`);
      [`${rank + 1}. ${entry.group} ${name(getTeam(entry.id))}`, entry.gf - entry.ga, entry.points].forEach((value) => row.appendChild(el("td", "", value)));
      thirdBody.appendChild(row);
    });
    thirdTable.appendChild(thirdBody);
    progress.appendChild(thirdTable);
    columns.appendChild(progress);
    body.appendChild(columns);
    const latest = el("section", "wc-latest");
    latest.setAttribute("aria-live", "polite");
    latest.appendChild(el("h3", "wc-section-title", text("赛程与战报", "Fixtures & results")));
    if (upcoming.length) {
      latest.appendChild(el("h4", "", stageName(state.round)));
      upcoming.forEach(([a, b]) => latest.appendChild(el("p", "wc-fixture", `${name(getTeam(a))}  vs  ${name(getTeam(b))}`)));
    }
    for (let stage = state.round - 1; stage >= 0; stage -= 1) {
      latest.appendChild(el("h4", "", stageName(stage)));
      state.results.filter((m) => m.stage === stage).forEach((m) => {
        const score = `${name(getTeam(m.home))}  ${m.gf} : ${m.ga}  ${name(getTeam(m.away))}`;
        const extra = m.penalties ? text(`（加时后，点球 ${m.penalties.join(":")}）`, ` (a.e.t., pens ${m.penalties.join(":")})`) : m.extra ? text("（加时）", " (a.e.t.)") : "";
        const fixture = el("p", `wc-fixture${[m.home, m.away].includes(team.id) ? " wc-user" : ""}`, score + extra);
        if (m.setups && [m.home, m.away].includes(team.id)) {
          fixture.appendChild(el("small", "wc-match-setup", m.setups.map((setup, index) => `${name(getTeam(index ? m.away : m.home))} ${setup.formation} / ${name(data.tactics.find((t) => t.id === setup.tactic))}`).join(" · ")));
        }
        latest.appendChild(fixture);
      });
    }
    body.appendChild(latest);
    if (state.finished) renderHistory(body);
  }

  function recordHistory() {
    const previous = read(historyKey);
    const history = Array.isArray(previous) ? previous : [];
    const entry = { seed: state.seed, nationId: state.nationId, champion: state.champion, date: new Date().toISOString() };
    try {
      localStorage.setItem(historyKey, JSON.stringify([entry, ...history.filter((item) => item.seed !== entry.seed)].slice(0, 10)));
    } catch { saveError = true; }
  }

  function renderHistory(body) {
    const history = read(historyKey);
    if (!Array.isArray(history) || !history.length) return;
    const section = el("section", "wc-history");
    section.appendChild(el("h3", "wc-section-title", text("世界杯纪念册", "World Cup journal")));
    history.forEach((entry) => {
      const nation = data.nations.find((n) => n.id === entry.nationId);
      const champion = data.nations.find((n) => n.id === entry.champion);
      if (!nation || !champion) return;
      section.appendChild(el("p", "wc-muted", `${name(nation)} · ${text("冠军", "Champions")}: ${name(champion)} · ${String(entry.date).slice(0, 10)}`));
    });
    body.appendChild(section);
  }

  new MutationObserver(() => { renderBanner(); if (dialog.open) render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  renderBanner();
})();
