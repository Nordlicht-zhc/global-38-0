// Fetch the 48 real national squads once; gameplay runs offline from the resulting snapshot.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, 'src/world-cup-data.js'), 'utf8'), context);
const nations = context.G38WorldCupData.nations;
async function main() {
  const squads = {};
  for (let offset = 0; offset < nations.length; offset += 4) {
    const batch = await Promise.all(nations.slice(offset, offset + 4).map(async (nation) => {
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world/teams/${nation.espnId}/roster`;
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`${nation.id}: HTTP ${response.status}`);
      const result = await response.json();
      const roles = { G: 'GK', D: 'DEF', M: 'MID', F: 'FWD' };
      const players = (result.athletes || []).map((p) => ({
        id: `espn-${p.id}`, name: p.displayName, role: roles[p.position?.abbreviation],
        pos: [{ G: 'GK', D: 'CB', M: 'CM', F: 'ST' }[p.position?.abbreviation]]
      }));
      if (players.length < 18 || players.some((p) => !p.role || !p.name)
        || new Set(players.map((p) => p.id)).size !== players.length
        || ['GK', 'DEF', 'MID', 'FWD'].some((role) => players.filter((p) => p.role === role).length < (role === 'GK' ? 1 : 3))) throw new Error(`Invalid roster: ${nation.id}`);
      return [nation.id, { source: url, players }];
    }));
    for (const [id, squad] of batch) squads[id] = squad;
    console.log(`Fetched ${Object.keys(squads).length}/48`);
  }
  const output = { capturedAt: new Date().toISOString(), source: 'ESPN fifa.world national-team rosters; snapshot, not a FIFA-certified final squad list', squads };
  fs.writeFileSync(path.join(root, 'src/world-cup-squads.js'), `// Real national-team roster snapshot. Ratings are assigned separately by the game.\nglobalThis.G38WorldCupSquads = ${JSON.stringify(output, null, 2)};\n`);
  console.log(`Saved ${Object.values(squads).reduce((sum, s) => sum + s.players.length, 0)} real players.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
