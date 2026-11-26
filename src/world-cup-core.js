(function (root) {
  "use strict";

  const data = root.G38WorldCupData;
  const sim = root.G38SimulationCore;
  const letters = "ABCDEFGHIJKL";
  const normalize = (name) => String(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\u3400-\u9fff]/gi, "").toLowerCase();
  const positions = (formation = "4-3-3") => data.formations[formation]?.positions;
  const slots = (formation = "4-3-3") => data.formations[formation]?.slots;
  const adjacentPositions = { LB: ["LWB"], RB: ["RWB"], LWB: ["LB", "LM"], RWB: ["RB", "RM"], LW: ["LM"], RW: ["RM"], LM: ["LW", "LWB"], RM: ["RW", "RWB"], CM: ["CDM", "CAM"], CDM: ["CM"], CAM: ["CM", "CF"], ST: ["CF"], CF: ["ST", "CAM"] };
  const fitPenalty = (player, slot) => {
    const targetRole = data.positionRoles[slot] || slot;
    if (player.role === "GK" || targetRole === "GK") return player.role === targetRole ? 0 : Infinity;
    if (!player.positionsDetailed || !data.positionRoles[slot]) return player.role === targetRole ? 0 : player.role === "MID" || targetRole === "MID" ? 6 : 12;
    if (player.pos.includes(slot)) return 0;
    if (player.pos.some((pos) => adjacentPositions[slot]?.includes(pos))) return 2;
    if (player.pos.some((pos) => (data.positionRoles[pos] || player.role) === targetRole)) return 4;
    return player.role === "MID" || targetRole === "MID" ? 6 : 12;
  };

  function selectLineup(team, formation, previous = [], fitness = {}) {
    const formationSlots = slots(formation);
    if (!formationSlots) throw new Error("Unknown formation");
    const used = new Set();
    const lineup = Array(11).fill(null);
    formationSlots.forEach((slot, index) => {
      const existing = previous.map((id) => team.players.find((p) => p.id === id))
        .find((p) => p && fitPenalty(p, slot) <= 2 && !used.has(p.id));
      if (existing) { lineup[index] = existing.id; used.add(existing.id); }
    });
    // Rectangular assignment maximizes the entire XI, rather than spending the
    // best centre-back on the first full-back slot encountered by a greedy loop.
    const open = formationSlots.map((slot, index) => ({ slot, index })).filter((item) => !lineup[item.index]);
    if (!open.length) return lineup;
    const candidates = team.players.filter((p) => !used.has(p.id)).sort((a, b) => a.id.localeCompare(b.id));
    const n = open.length;
    const m = candidates.length;
    if (n > m) throw new Error("Insufficient squad: " + team.id);
    const costs = open.map(({ slot }) => candidates.map((p) => {
      const penalty = fitPenalty(p, slot);
      return Number.isFinite(penalty) ? 100 - p.rate + penalty + (100 - (fitness[p.id] ?? 100)) * 0.16 : 10000;
    }));
    const u = Array(n + 1).fill(0);
    const v = Array(m + 1).fill(0);
    const assigned = Array(m + 1).fill(0);
    const way = Array(m + 1).fill(0);
    for (let row = 1; row <= n; row += 1) {
      assigned[0] = row;
      let column = 0;
      const minimum = Array(m + 1).fill(Infinity);
      const visited = Array(m + 1).fill(false);
      do {
        visited[column] = true;
        const current = assigned[column];
        let delta = Infinity;
        let next = 0;
        for (let j = 1; j <= m; j += 1) {
          if (visited[j]) continue;
          const cost = costs[current - 1][j - 1] - u[current] - v[j];
          if (cost < minimum[j]) { minimum[j] = cost; way[j] = column; }
          if (minimum[j] < delta) { delta = minimum[j]; next = j; }
        }
        for (let j = 0; j <= m; j += 1) {
          if (visited[j]) { u[assigned[j]] += delta; v[j] -= delta; }
          else minimum[j] -= delta;
        }
        column = next;
      } while (assigned[column] !== 0);
      do {
        const previousColumn = way[column];
        assigned[column] = assigned[previousColumn];
        column = previousColumn;
      } while (column !== 0);
    }
    for (let j = 1; j <= m; j += 1) {
      if (!assigned[j]) continue;
      if (costs[assigned[j] - 1][j - 1] >= 10000) throw new Error("Insufficient squad: " + team.id);
      lineup[open[assigned[j] - 1].index] = candidates[j - 1].id;
    }
    return lineup;
  }

  function buildTeams(clubs) {
    const clubPlayers = new Map();
    clubs.forEach((club) => club.players.forEach((p) => {
      const key = normalize(p.name);
      if (Number.isFinite(p.rate) && p.rate >= 40 && p.rate <= 99) {
        if (!clubPlayers.has(key)) clubPlayers.set(key, []);
        clubPlayers.get(key).push(p);
      }
    }));
    return data.nations.map((nation) => {
      const snapshot = root.G38WorldCupSquads.squads[nation.id];
      if (!snapshot?.players?.length) throw new Error("Missing national squad: " + nation.id);
      const players = snapshot.players.map((p) => {
        const aliases = { ned: ["Holland"], tur: ["Turkey"], kor: ["Korea Republic"], usa: ["USA"], cze: ["Czech Republic"], civ: ["Côte d'Ivoire", "Ivory Coast"], cod: ["DR Congo", "Congo DR"], bih: ["Bosnia and Herzegovina"], ksa: ["沙特"], cpv: ["Cape Verde Islands"] };
        const acceptedNations = [...nation.aliases, ...(aliases[nation.id] || [])].map(normalize);
        const known = (clubPlayers.get(normalize(p.name)) || []).filter((candidate) => acceptedNations.includes(normalize(candidate.nat)))
          .sort((a, b) => b.rate - a.rate)[0];
        const reviewed = root.G38WorldCupPlayerRatings?.players[p.id];
        const reference = reviewed?.nationId === nation.id ? reviewed : null;
        const rate = reference?.rate ?? known?.rate ?? Math.max(40, Math.min(90, nation.baseline + sim.hashSeed(nation.id + ":" + p.id) % 9 - 8));
        const playerPositions = reference?.pos || known?.pos || p.pos;
        return { ...p, pos: [...playerPositions], role: reference || known ? data.positionRoles[playerPositions[0]] || p.role : p.role,
          positionsDetailed: Boolean(reference || known), rate, estimated: !reference && !known,
          ratingSource: reference ? { edition: "FC 26", url: reference.source, type: reference.sourceType } : known ? { type: "club-pool" } : { type: "estimate" } };
      });
      const team = { ...nation, players, source: snapshot.source, formation: "4-3-3", tactic: "balanced", fitness: Object.fromEntries(players.map((p) => [p.id, 100])) };
      team.lineup = selectLineup(team, team.formation);
      team.strength = Math.round(lineupProfile(team, team.formation, team.lineup, team.fitness, team.tactic).overall);
      return team;
    });
  }

  function availability(now = Date.now()) {
    const event = data.event;
    if (event.opensAt && now < Date.parse(event.opensAt)) return "upcoming";
    if (event.closesAt && now >= Date.parse(event.closesAt)) return "closed";
    return "open";
  }

  function create(teams, nationId, seed, formation = "4-3-3") {
    if (availability() !== "open") throw new Error("Event unavailable");
    const selected = teams.find((team) => team.id === nationId);
    if (!selected || teams.length !== 48) throw new Error("Incomplete World Cup field");
    return {
      version: data.version, eventId: data.event.id, seed: seed >>> 0, nationId,
      balanceVersion: data.balanceVersion,
      groups: [...letters].map((group) => data.nations.filter((n) => n.group === group).map((n) => n.id)),
      teams: JSON.parse(JSON.stringify(teams)), formation, lineup: selectLineup(selected, formation),
      fifaRankingReleases: JSON.parse(JSON.stringify(root.G38WorldCupRankings)),
      fitness: Object.fromEntries(selected.players.map((p) => [p.id, 100])), tactic: "balanced",
      round: 0, results: [], bracket: [], finalPair: [], finished: false, champion: null, third: null
    };
  }

  function changeFormation(state, formation) {
    const team = state.teams.find((t) => t.id === state.nationId);
    const lineup = selectLineup(team, formation, state.lineup, state.fitness);
    state.formation = formation;
    state.lineup = lineup;
  }

  function rowsFor(state, ids) {
    const rows = Object.fromEntries(ids.map((id) => [id, { id, played: 0, points: 0, gf: 0, ga: 0, conduct: 0 }]));
    state.results.filter((m) => m.stage < 3 && rows[m.home] && rows[m.away]).forEach((m) => {
      const a = rows[m.home];
      const b = rows[m.away];
      a.played += 1; b.played += 1;
      a.gf += m.gf; a.ga += m.ga; b.gf += m.ga; b.ga += m.gf;
      a.points += m.gf > m.ga ? 3 : m.gf === m.ga ? 1 : 0;
      b.points += m.ga > m.gf ? 3 : m.gf === m.ga ? 1 : 0;
      a.conduct += m.conduct?.[0] || 0; b.conduct += m.conduct?.[1] || 0;
    });
    return Object.values(rows);
  }

  const partition = (items, key) => {
    const groups = [];
    items.forEach((item) => {
      const last = groups.at(-1);
      if (last && key(last[0]) === key(item)) last.push(item);
      else groups.push([item]);
    });
    return groups;
  };
  function fallback(state, a, b) {
    return (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || b.conduct - a.conduct
      || root.G38FifaRanking.compare(state.fifaRankingReleases || root.G38WorldCupRankings, a.id, b.id);
  }
  function headToHead(state, tied) {
    if (tied.length < 2) return tied;
    const mini = rowsFor(state, tied.map((r) => r.id));
    const key = (r) => r.points + "/" + (r.gf - r.ga) + "/" + r.gf;
    mini.sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
    const blocks = partition(mini, key);
    if (blocks.length === 1) return [...tied].sort((a, b) => fallback(state, a, b));
    return blocks.flatMap((block) => headToHead(state, block.map((r) => tied.find((t) => t.id === r.id))));
  }
  function table(state, group) {
    const rows = rowsFor(state, group).sort((a, b) => b.points - a.points);
    return partition(rows, (r) => r.points).flatMap((tied) => headToHead(state, tied));
  }
  function thirdPlaces(state) {
    return state.groups.map((group, index) => ({ ...table(state, group)[2], group: letters[index] }))
      .sort((a, b) => b.points - a.points || fallback(state, a, b));
  }

  function roundOf32(state) {
    const ranks = Object.fromEntries(state.groups.map((g, i) => [letters[i], table(state, g)]));
    const thirds = thirdPlaces(state).slice(0, 8);
    const key = thirds.map((r) => r.group).sort().join("");
    const mapping = root.G38WorldCupThirdPlace[key];
    if (!mapping) throw new Error("Missing third-place allocation");
    const thirdFor = Object.fromEntries([..."ABDEGIKL"].map((group, i) => [group, mapping[i]]));
    const slots = [["2A", "2B"], ["1E", "3E"], ["1F", "2C"], ["1C", "2F"],
      ["1I", "3I"], ["2E", "2I"], ["1A", "3A"], ["1L", "3L"],
      ["1D", "3D"], ["1G", "3G"], ["2K", "2L"], ["1H", "2J"],
      ["1B", "3B"], ["1J", "2H"], ["1K", "3K"], ["2D", "2G"]];
    return slots.map((pair) => pair.map((slot) => slot[0] === "3" ? ranks[thirdFor[slot[1]]][2].id : ranks[slot[1]][Number(slot[0]) - 1].id));
  }

  function fixtures(state) {
    if (state.finished) return [];
    if (state.round >= 3) return state.bracket;
    const schedules = [[[0, 1], [2, 3]], [[0, 2], [3, 1]], [[3, 0], [1, 2]]];
    return state.groups.flatMap((group) => schedules[state.round].map(([a, b]) => [group[a], group[b]]));
  }

  function teamFitness(state, team) {
    if (team.id === state.nationId) return state.fitness;
    if (team.fitness) return team.fitness;
    // Legacy saves only tracked AI starters' cumulative fatigue.
    const played = state.results.filter((m) => m.home === team.id || m.away === team.id).length;
    return Object.fromEntries(team.players.map((p) => [p.id, team.lineup.includes(p.id) ? Math.max(45, 100 - played * 6) : 100]));
  }

  function lineupProfile(team, formation, lineup, fitness, tacticId) {
    const formationSlots = slots(formation);
    const roles = positions(formation);
    const players = lineup.map((playerId, i) => {
      const p = team.players.find((p) => p.id === playerId);
      return { slot: roles[i], effective: p.rate - fitPenalty(p, formationSlots[i]) - (100 - fitness[p.id]) * 0.16 };
    });
    const average = (slot) => {
      const selected = players.filter((p) => !slot || p.slot === slot);
      return selected.reduce((sum, p) => sum + p.effective, 0) / selected.length;
    };
    const tactic = data.tactics.find((t) => t.id === tacticId);
    const shape = data.formations[formation];
    // Distributing ten outfield players trades attack, midfield and defense equally.
    const manpower = (role, baseline) => (roles.filter((s) => s === role).length - baseline) * 1.2;
    return { attack: average("FWD") + tactic.attack + shape.attack + manpower("FWD", 2),
      midfield: average("MID") + shape.midfield + manpower("MID", 4),
      defense: average("DEF") + tactic.defense + shape.defense + manpower("DEF", 4), goalkeeper: average("GK"), overall: average() };
  }

  function profile(state, id) {
    const team = state.teams.find((t) => t.id === id);
    const user = id === state.nationId;
    return lineupProfile(team, user ? state.formation : team.formation, user ? state.lineup : team.lineup,
      teamFitness(state, team), user ? state.tactic : team.tactic || "balanced");
  }

  function planAi(state, id, opponentId) {
    const team = state.teams.find((t) => t.id === id);
    const fitness = teamFitness(state, team);
    const opponentStrength = profile(state, opponentId).overall;
    const best = selectLineup(team, "4-3-3", [], fitness);
    const reference = lineupProfile(team, "4-3-3", best, fitness, "balanced").overall;
    const difference = reference - opponentStrength;
    const fresh = best.reduce((sum, playerId) => sum + fitness[playerId], 0) / 11 >= 84;
    const tactic = difference < -3 ? "counter" : difference > 4 && fresh && state.round < 3 ? "press" : "balanced";
    const weights = difference < -3 ? [0.25, 0.3, 0.45] : difference > 4 ? [0.42, 0.3, 0.28] : [0.34, 0.33, 0.33];
    return Object.keys(data.formations).map((formation) => {
      const lineup = selectLineup(team, formation, [], fitness);
      const phases = lineupProfile(team, formation, lineup, fitness, tactic);
      const score = sim.teamStrength(phases) * 0.8
        + (phases.attack * weights[0] + phases.midfield * weights[1] + phases.defense * weights[2]) * 0.2;
      return { formation, lineup, tactic, score, averageFitness: lineup.reduce((sum, playerId) => sum + fitness[playerId], 0) / 11 };
    }).sort((a, b) => b.score - a.score || a.formation.localeCompare(b.formation))[0];
  }

  function recoverFitness(players, fitness, lineup, tacticId) {
    const fatigue = data.tactics.find((t) => t.id === tacticId).fatigue;
    players.forEach((p) => {
      fitness[p.id] = lineup.includes(p.id) ? Math.max(45, fitness[p.id] - fatigue) : Math.min(100, fitness[p.id] + 12);
    });
  }

  function advance(state) {
    if (state.finished) return;
    // Add new AI fields lazily, without changing completed games or player ratings.
    state.teams.filter((team) => team.id !== state.nationId).forEach((team) => {
      team.fitness = teamFitness(state, team);
      team.tactic = team.tactic || "balanced";
    });
    const rng = sim.makeRng(sim.hashSeed(state.seed + ":round:" + state.round));
    const starts = [1, 25, 49, 73, 89, 97, 101, 103, 104];
    const matches = fixtures(state).map(([home, away], index) => {
      // Plan both sides before applying either plan, so ordering cannot affect selection.
      const plans = [home, away].map((id, side) => id === state.nationId ? null : planAi(state, id, side ? home : away));
      [home, away].forEach((id, side) => {
        if (!plans[side]) return;
        const team = state.teams.find((t) => t.id === id);
        team.formation = plans[side].formation;
        team.lineup = plans[side].lineup;
        team.tactic = plans[side].tactic;
      });
      const a = profile(state, home);
      const b = profile(state, away);
      const result = sim.simulateLeagueResult(a, b, rng, home, undefined, undefined, { neutral: true });
      const match = { id: starts[state.round] + index, home, away, gf: result.gf, ga: result.ga, stage: state.round, winner: null, extra: false, penalties: null };
      match.setups = [home, away].map((id) => {
        const team = state.teams.find((t) => t.id === id);
        return { formation: id === state.nationId ? state.formation : team.formation, tactic: id === state.nationId ? state.tactic : team.tactic,
          lineup: [...(id === state.nationId ? state.lineup : team.lineup)] };
      });
      if (state.round >= 3 && match.gf === match.ga) {
        match.extra = true;
        match.gf += Number(rng() < Math.max(0.08, Math.min(0.5, 0.23 + (a.attack - b.defense) * 0.01)));
        match.ga += Number(rng() < Math.max(0.08, Math.min(0.5, 0.23 + (b.attack - a.defense) * 0.01)));
        if (match.gf === match.ga) {
          const homeWins = rng() < 0.5;
          const losing = 2 + Math.floor(rng() * 3);
          match.penalties = homeWins ? [losing + 1, losing] : [losing, losing + 1];
          match.winner = homeWins ? home : away;
        }
      }
      if (!match.winner && match.gf !== match.ga) match.winner = match.gf > match.ga ? home : away;
      // Simulated discipline points, not real tournament card data.
      match.conduct = [-Math.floor(rng() * 5), -Math.floor(rng() * 5)];
      return match;
    });
    state.results.push(...matches);
    matches.forEach((match) => [match.home, match.away].forEach((id) => {
      const team = state.teams.find((t) => t.id === id);
      const user = id === state.nationId;
      recoverFitness(team.players, user ? state.fitness : team.fitness, user ? state.lineup : team.lineup, user ? state.tactic : team.tactic);
    }));
    state.balanceVersion = data.balanceVersion;
    const winner = (id) => state.results.find((m) => m.id === id).winner;
    const pairs = (ids) => ids.map(([a, b]) => [winner(a), winner(b)]);
    if (state.round === 2) state.bracket = roundOf32(state);
    else if (state.round === 3) state.bracket = pairs([[74, 77], [73, 75], [76, 78], [79, 80], [83, 84], [81, 82], [86, 88], [85, 87]]);
    else if (state.round === 4) state.bracket = pairs([[89, 90], [93, 94], [91, 92], [95, 96]]);
    else if (state.round === 5) state.bracket = pairs([[97, 98], [99, 100]]);
    else if (state.round === 6) {
      state.finalPair = matches.map((m) => m.winner);
      state.bracket = [matches.map((m) => m.winner === m.home ? m.away : m.home)];
    } else if (state.round === 7) { state.third = matches[0].winner; state.bracket = [[...state.finalPair]]; }
    else if (state.round === 8) { state.champion = matches[0].winner; state.finished = true; state.bracket = []; }
    state.round += 1;
  }

  function valid(state) {
    try {
      if (!state || state.version !== data.version || state.eventId !== data.event.id || !Number.isInteger(state.seed)
        || !Number.isInteger(state.round) || state.round < 0 || state.round > 9 || state.teams?.length !== 48 || !positions(state.formation)) return false;
      const ids = new Set(state.teams.map((t) => t.id));
      if (!root.G38FifaRanking.validate(state.fifaRankingReleases || root.G38WorldCupRankings, [...ids])) return false;
      if (ids.size !== 48 || data.nations.some((n) => !ids.has(n.id)) || !ids.has(state.nationId) || state.groups?.length !== 12
        || state.groups.some((g, i) => g.length !== 4 || g.some((id, j) => data.nations[i * 4 + j].id !== id))) return false;
      const validLineup = (team, lineup, formation) => lineup?.length === 11 && new Set(lineup).size === 11
        && lineup.every((id, i) => {
          const p = team.players.find((p) => p.id === id);
          return p && Number.isFinite(fitPenalty(p, slots(formation)[i]));
        });
      if (!data.tactics.some((t) => t.id === state.tactic) || state.teams.some((t) => !positions(t.formation) || !Array.isArray(t.players)
        || new Set(t.players.map((p) => p.id)).size !== t.players.length
        || t.players.some((p) => !p.name || !Number.isFinite(p.rate) || p.rate < 40 || p.rate > 99 || !["GK", "DEF", "MID", "FWD"].includes(p.role))
        || (t.fitness && t.players.some((p) => !Number.isFinite(t.fitness[p.id]) || t.fitness[p.id] < 45 || t.fitness[p.id] > 100))
        || (t.tactic && !data.tactics.some((tactic) => tactic.id === t.tactic))
        || !validLineup(t, t.lineup, t.formation))) return false;
      const team = state.teams.find((t) => t.id === state.nationId);
      if (!validLineup(team, state.lineup, state.formation) || team.players.some((p) => !Number.isFinite(state.fitness[p.id]) || state.fitness[p.id] < 45 || state.fitness[p.id] > 100)) return false;
      const expected = [0, 24, 48, 72, 88, 96, 100, 102, 103, 104][state.round];
      if (state.results?.length !== expected || new Set(state.results.map((m) => m.id)).size !== expected || state.results.some((m) => !ids.has(m.home) || !ids.has(m.away) || m.home === m.away
        || !Number.isInteger(m.gf) || !Number.isInteger(m.ga) || m.gf < 0 || m.ga < 0 || !Number.isInteger(m.stage) || m.stage < 0 || m.stage >= state.round
        || (m.stage >= 3 && ![m.home, m.away].includes(m.winner)))) return false;
      if (state.finished !== (state.round === 9) || (state.finished && state.champion !== state.results.at(-1).winner)
        || (state.round >= 8 && state.third !== state.results.find((m) => m.id === 103)?.winner)) return false;
      const size = [0, 0, 0, 16, 8, 4, 2, 1, 1, 0][state.round];
      return state.bracket?.length === size && new Set(state.bracket.flat()).size === size * 2
        && state.bracket.every((pair) => pair.length === 2 && pair.every((id) => ids.has(id)))
        && (state.round < 7 || (state.finalPair?.length === 2 && new Set(state.finalPair).size === 2 && state.finalPair.every((id) => ids.has(id))));
    } catch { return false; }
  }

  root.G38WorldCup = { buildTeams, availability, create, table, thirdPlaces, roundOf32, fixtures, profile, advance, valid, positions, slots, fitPenalty, selectLineup, changeFormation, planAi };
})(typeof globalThis !== "undefined" ? globalThis : this);
