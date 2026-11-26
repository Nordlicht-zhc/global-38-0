const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/fifa-ranking.js'), 'utf8'), context);
const ranking = context.G38FifaRanking;
// Synthetic fixtures only, not real FIFA rankings.
const releases = [
  { date: '2026-06-01', source: 'test-fixture', ranks: { a: 3, b: 3, c: 10 } },
  { date: '2026-04-01', source: 'test-fixture', ranks: { a: 4, b: 2, c: 9 } }
];
assert(ranking.validate(releases, ['a', 'b', 'c']));
assert(ranking.compare(releases, 'a', 'c') < 0);
assert(ranking.compare(releases, 'a', 'b') > 0);
assert.equal(ranking.compare(releases, 'a', 'a'), 0);
assert.equal(ranking.compare(releases, 'a', 'b'), -ranking.compare(releases, 'b', 'a'));
assert.equal(ranking.validate([...releases].reverse(), ['a', 'b', 'c']), false);
assert.equal(ranking.validate(releases, ['a', 'b', 'missing']), false);
assert.equal(ranking.validate([releases[0]], ['a', 'b']), false);
assert.throws(() => ranking.compare([releases[0]], 'a', 'b'), /Earlier FIFA ranking/);
assert.throws(() => ranking.compare(releases, 'a', 'missing'), /Missing FIFA ranking/);
console.log('PASS: ranking order, previous-release ties, coverage, source/date ordering and missing-data rejection. Synthetic fixtures only.');
