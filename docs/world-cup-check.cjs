// Run with: node docs/world-cup-check.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const context = {};
vm.createContext(context);
for (const file of ['season-players', 'simulation-core', 'world-cup-data', 'world-cup-squads', 'world-cup-third-place', 'fifa-ranking', 'world-cup-rankings', 'world-cup-player-ratings', 'world-cup-core']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'src', `${file}.js`), 'utf8'), context);
}
const clubs = vm.runInContext('SEASON_PLAYERS["2025-26"].clubs', context);
const core = context.G38WorldCup;
const data = context.G38WorldCupData;
const teams = core.buildTeams(clubs);
console.log('2026 squads:', teams.map((t) => `${t.group}/${t.id}:${t.players.length}/${t.strength}`).join(', '));
assert.equal(teams.length, 48);
assert.equal(new Set(teams.map((t) => t.id)).size, 48);
assert.equal(teams.reduce((sum, t) => sum + t.players.length, 0), 1247);
console.log('Roster audit:', JSON.stringify({
  records: teams.flatMap((t) => t.players).length,
  estimatedRatings: teams.flatMap((t) => t.players).filter((p) => p.estimated).length,
  duplicateIds: teams.flatMap((t) => t.players).length - new Set(teams.flatMap((t) => t.players).map((p) => p.id)).size,
  invalidRatings: teams.flatMap((t) => t.players).filter((p) => !Number.isFinite(p.rate) || p.rate < 40 || p.rate > 99).length
}));
for (const team of teams) {
  assert.equal(new Set(team.players.map((p) => p.id)).size, team.players.length);
  assert(team.players.every((p) => p.rate >= 40 && p.rate <= 99));
  for (const formation of Object.keys(data.formations)) {
    const state = core.create(teams, team.id, 44, formation);
    assert(core.valid(state), `invalid ${team.id}/${formation}`);
    const changed = core.profile(state, team.id);
    assert(Object.values(changed).every(Number.isFinite));
    for (const next of Object.keys(data.formations)) {
      core.changeFormation(state, next);
      assert(core.valid(state), `invalid transition to ${team.id}/${next}`);
    }
  }
}
const allocations = context.G38WorldCupThirdPlace;
assert.equal(Object.keys(allocations).length, 495);
assert.equal(allocations.EFGHIJKL, 'EJIFHGLK'); // Official Annexe C, option 1.
assert.equal(allocations.ABCDEFGH, 'HGBCAFDE'); // Official Annexe C, option 495.
const allowed = ['CEFHI', 'EFGIJ', 'BEFIJ', 'ABCDF', 'AEHIJ', 'CDFGH', 'DEIJL', 'EHIJK'];
for (const [key, mapping] of Object.entries(allocations)) {
  assert.equal([...mapping].sort().join(''), key);
  assert.equal(new Set(mapping).size, 8);
  [...mapping].forEach((group, index) => assert(allowed[index].includes(group)));
}
assert.equal(core.availability(), 'open');
for (let seed = 1; seed <= 48; seed += 1) {
  const state = core.create(teams, teams[seed % 48].id, seed, Object.keys(data.formations)[seed % 12]);
  const replay = JSON.parse(JSON.stringify(state));
  const initialFitness = { ...state.fitness };
  let previous = 0;
  for (let round = 0; round < 9; round += 1) {
    assert(core.valid(state), `invalid state before round ${round}, seed ${seed}`);
    const fixtures = core.fixtures(state);
    assert.equal(new Set(fixtures.flat()).size, fixtures.length * 2);
    core.advance(state);
    core.advance(replay);
    assert.equal(JSON.stringify(state), JSON.stringify(replay), 'deterministic reload');
    assert(core.valid(JSON.parse(JSON.stringify(state))), `invalid state after round ${round}`);
    assert(state.results.length > previous);
    previous = state.results.length;
    if (round === 0) assert(state.lineup.every((id) => state.fitness[id] < initialFitness[id]));
    if (round === 2) {
      assert.equal(state.results.length, 72);
      assert.equal(state.bracket.length, 16);
      for (const group of state.groups) {
        const table = core.table(state, group);
        assert(table.every((row) => row.played === 3));
        const groupMatches = state.results.filter((m) => group.includes(m.home));
        assert.equal(new Set(groupMatches.map((m) => [m.home, m.away].sort().join(':'))).size, 6);
        assert.equal(table.reduce((sum, row) => sum + row.gf - row.ga, 0), 0);
        assert(state.bracket.flat().includes(table[0].id));
        assert(state.bracket.flat().includes(table[1].id));
      }
      const thirds = core.thirdPlaces(state);
      assert(thirds.slice(0, 8).every((r) => state.bracket.flat().includes(r.id)));
      assert(thirds.slice(8).every((r) => !state.bracket.flat().includes(r.id)));
      for (const pair of state.bracket) {
        assert(!state.groups.some((g) => g.includes(pair[0]) && g.includes(pair[1])), 'R32 group rematch');
      }
    }
  }
  assert(state.finished);
  assert.equal(state.champion, state.results.at(-1).winner);
  assert.equal(state.results.length, 104);
  assert.equal(state.third, state.results.find((m) => m.id === 103).winner);
  const championsMatches = state.results.filter((m) => [m.home, m.away].includes(state.champion));
  assert.equal(championsMatches.length, 8);
  assert(!championsMatches.some((m) => m.id === 103));
  const finalists = state.results.find((m) => m.id === 104);
  const bronze = state.results.find((m) => m.id === 103);
  assert.equal(new Set([finalists.home, finalists.away, bronze.home, bronze.away]).size, 4);
  const snapshot = JSON.stringify(state);
  core.advance(state);
  assert.equal(JSON.stringify(state), snapshot);
  const damaged = JSON.parse(snapshot);
  damaged.lineup[0] = damaged.lineup[1];
  assert.equal(core.valid(damaged), false);
}
const state = core.create(teams, 'fra', 42);
assert(context.G38FifaRanking.validate(context.G38WorldCupRankings, teams.map((t) => t.id)));
assert.equal(Object.keys(context.G38WorldCupRankings[0].ranks).length, 48);
const fullyTied = core.create(teams, 'mex', 8);
fullyTied.teams.forEach((t) => { t.strength = t.id === 'rsa' ? 99 : 40; });
assert.equal(core.table(fullyTied, fullyTied.groups[0]).map((r) => r.id).join(','), 'mex,kor,cze,rsa');
fullyTied.seed = 9999;
assert.equal(core.table(fullyTied, fullyTied.groups[0]).map((r) => r.id).join(','), 'mex,kor,cze,rsa');
const thirds = core.thirdPlaces(fullyTied);
for (let index = 1; index < thirds.length; index += 1) {
  assert(context.G38WorldCupRankings[0].ranks[thirds[index - 1].id] < context.G38WorldCupRankings[0].ranks[thirds[index].id]);
}
const legacySave = JSON.parse(JSON.stringify(fullyTied));
delete legacySave.fifaRankingReleases;
assert(core.valid(legacySave), 'existing v2 save accepts verified default FIFA release');
assert.equal(core.table(legacySave, legacySave.groups[0]).map((r) => r.id).join(','), 'mex,kor,cze,rsa');
const damagedRankings = JSON.parse(JSON.stringify(fullyTied));
delete damagedRankings.fifaRankingReleases[0].ranks.mex;
assert.equal(core.valid(damagedRankings), false);
const headToHead = core.create(teams, 'mex', 42);
const group = headToHead.groups[0];
const match = (home, away, gf, ga) => ({ home: group[home], away: group[away], gf, ga, stage: 0 });
headToHead.results = [match(0, 1, 1, 0), match(0, 2, 0, 4), match(0, 3, 2, 0), match(1, 2, 4, 0), match(1, 3, 4, 0), match(2, 3, 0, 1)];
assert.equal(core.table(headToHead, group)[0].id, group[0], 'head-to-head outranks overall GD');
headToHead.results = [match(0, 1, 1, 0), match(1, 2, 2, 1), match(2, 0, 1, 0), match(0, 3, 1, 0), match(1, 3, 1, 0), match(2, 3, 10, 0)];
assert.equal(core.table(headToHead, group).map((r) => r.id).join(','), [group[1], group[2], group[0], group[3]].join(','), 'reapply head-to-head to remaining tied subset');
const baseline = core.profile(state, 'fra');
state.tactic = 'press';
assert(core.profile(state, 'fra').attack > baseline.attack);
assert(core.profile(state, 'fra').defense < baseline.defense);
state.lineup.forEach((id) => { state.fitness[id] = 50; });
assert(core.profile(state, 'fra').overall < baseline.overall);
data.event.closesAt = '2020-01-01T00:00:00Z';
assert.equal(core.availability(), 'closed');
assert.throws(() => core.create(teams, 'fra', 42));
core.advance(state); // Existing journeys survive closure.
assert.equal(state.round, 1);
data.event.opensAt = '2099-01-01T00:00:00Z';
data.event.closesAt = null;
assert.equal(core.availability(), 'upcoming');
data.event.opensAt = null;
console.log('PASS: 48 squads, all 12 formations and transitions, 495 allocation rows, 48 full 104-match tournaments, bronze play-off, deterministic saves, fitness, tactics and event boundaries.');
