const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const context = {};
vm.createContext(context);
const root = path.resolve(__dirname, '..');
for (const file of ['season-players', 'simulation-core', 'world-cup-data', 'world-cup-squads', 'world-cup-third-place', 'fifa-ranking', 'world-cup-rankings', 'world-cup-player-ratings', 'world-cup-core']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'src', `${file}.js`), 'utf8'), context);
}
const core = context.G38WorldCup;
const data = context.G38WorldCupData;
const clubs = vm.runInContext('SEASON_PLAYERS["2025-26"].clubs', context);
const teams = core.buildTeams(clubs);
const clone = (value) => JSON.parse(JSON.stringify(value));
const player = (nation, id) => teams.find((t) => t.id === nation).players.find((p) => p.id === id);
for (const [id, reference] of Object.entries(context.G38WorldCupPlayerRatings.players)) {
  const p = player(reference.nationId, id);
  assert(p, `missing reviewed identity ${id}`);
  assert.equal(p.rate, reference.rate);
  assert.equal(p.estimated, false);
  assert(p.ratingSource.url && p.ratingSource.edition === 'FC 26');
}
assert.equal(player('arg', 'espn-45843').rate, 86);
assert.equal(player('por', 'espn-22774').rate, 85);
assert.equal(player('bra', 'espn-132948').rate, 83);
assert.equal(player('fra', 'espn-173556').rate, 85);
assert.equal(player('fra', 'espn-233621').rate, 84);
assert.equal(player('por', 'espn-176399').rate, 84);
const uruguayMartinez = teams.find((t) => t.id === 'uru').players.find((p) => p.name === 'Emiliano Martínez');
assert(uruguayMartinez.estimated && uruguayMartinez.role !== 'GK', 'do not borrow the Argentine goalkeeper rating for a Uruguayan namesake');
const natCounts = Object.fromEntries(['eng', 'esp', 'ita', 'ger', 'fra'].map((league) => [league, clubs.filter((c) => c.league === league).length]));
assert.deepEqual(natCounts, { eng: 20, esp: 20, ita: 20, ger: 18, fra: 18 });
assert.equal(new Set(teams.flatMap((t) => t.players.map((p) => p.id))).size, 1247);

const uniform = clone(teams);
uniform.forEach((t) => t.players.forEach((p) => { p.rate = 80; p.positionsDetailed = false; }));
const shapes = Object.keys(data.formations).map((formation) => {
  const s = core.create(uniform, 'fra', 1, formation);
  const p = core.profile(s, 'fra');
  assert(Math.abs(p.attack + p.midfield + p.defense - 240) < 1e-8, `${formation}: free phase bonuses`);
  return { formation, p };
});
for (const a of shapes) for (const b of shapes) {
  if (a === b) continue;
  const keys = ['attack', 'midfield', 'defense'];
  assert(!(keys.every((key) => a.p[key] >= b.p[key] - 1e-8) && keys.some((key) => a.p[key] > b.p[key] + 1e-8)), `strictly dominated shape ${b.formation}`);
}
const fullBack = { role: 'DEF', pos: ['LB'], positionsDetailed: true };
assert.equal(core.fitPenalty(fullBack, 'LB'), 0);
assert.equal(core.fitPenalty(fullBack, 'RB'), 4);
assert.equal(core.fitPenalty(fullBack, 'GK'), Infinity);
assert.equal(core.fitPenalty({ role: 'MID', pos: ['CDM'], positionsDetailed: true }, 'CM'), 2);
const specific = clone(teams.find((t) => t.id === 'fra'));
specific.players.forEach((p) => { p.rate = 60; p.positionsDetailed = false; });
const defenders = specific.players.filter((p) => p.role === 'DEF');
defenders[0].rate = 99; defenders[0].pos = ['CB']; defenders[0].positionsDetailed = true;
defenders[1].rate = 80; defenders[1].pos = ['LB']; defenders[1].positionsDetailed = true;
defenders[2].rate = 80; defenders[2].pos = ['RB']; defenders[2].positionsDetailed = true;
const xi = core.selectLineup(specific, '4-4-2');
assert.equal(xi[1], defenders[1].id, 'assignment keeps the natural LB');
assert(xi.slice(2, 4).includes(defenders[0].id), 'best CB remains at centre-back');

const mismatch = clone(teams);
mismatch.forEach((t) => t.players.forEach((p) => { p.rate = t.id === 'fra' ? 95 : t.id === 'cuw' ? 50 : 75; p.positionsDetailed = false; }));
const strong = core.create(mismatch, 'cuw', 7);
assert.equal(core.planAi(strong, 'fra', 'cuw').tactic, 'press');
const weak = core.create(mismatch, 'fra', 7);
assert.equal(core.planAi(weak, 'cuw', 'fra').tactic, 'counter');
assert.equal(core.planAi(weak, 'mex', 'can').tactic, 'balanced');
const ai = strong.teams.find((t) => t.id === 'fra');
const initial = core.planAi(strong, 'fra', 'cuw');
initial.lineup.forEach((id) => { ai.fitness[id] = 45; });
const rotated = core.planAi(strong, 'fra', 'cuw');
assert(rotated.lineup.some((id) => !initial.lineup.includes(id)), 'AI rotates tired starters');
assert(rotated.averageFitness > initial.lineup.reduce((sum, id) => sum + ai.fitness[id], 0) / 11);
assert.deepEqual(clone(core.planAi(strong, 'fra', 'cuw')), clone(rotated), 'AI planning is pure and deterministic');

const legacy = core.create(teams, 'fra', 9);
delete legacy.balanceVersion;
legacy.teams.forEach((t) => { delete t.fitness; delete t.tactic; t.players.forEach((p) => { delete p.positionsDetailed; delete p.ratingSource; }); });
const ratingsBefore = legacy.teams.map((t) => t.players.map((p) => p.rate));
assert(core.valid(legacy));
core.advance(legacy);
assert(core.valid(legacy));
assert.deepEqual(legacy.teams.map((t) => t.players.map((p) => p.rate)), ratingsBefore, 'legacy squad ratings stay unchanged');
assert(legacy.teams.filter((t) => t.id !== legacy.nationId).every((t) => t.fitness && t.tactic));
const saved = clone(legacy);
core.advance(legacy);
core.advance(saved);
assert.equal(JSON.stringify(legacy), JSON.stringify(saved), 'AI resumes exactly after reload');
const setups = legacy.results.flatMap((m) => m.setups);
assert(new Set(setups.map((s) => s.formation)).size > 1, 'AI chooses multiple shapes');
assert(new Set(setups.map((s) => s.tactic)).size > 1, 'AI chooses multiple tactics');
assert(setups.every((s) => new Set(s.lineup).size === 11));
assert(legacy.teams.every((t) => !t.fitness || Object.values(t.fitness).every((f) => f >= 45 && f <= 100)));
console.log('PASS: 12 identity-bound FC 26 references; namesake protection; 12 shapes without free dominance; specific-position fit and global assignment; adaptive AI, rotation, fitness, legacy saves and deterministic reload.');
