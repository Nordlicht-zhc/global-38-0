// Requires an isolated Chromium CDP session at :9339; starts its own local preview.
// node docs/world-cup-browser-check.cjs <screenshot-directory>
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(process.argv[2] || 'output/world-cup-check');
fs.mkdirSync(output, { recursive: true });
const pending = new Map();
let counter = 0;
const errors = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const root = path.resolve(__dirname, '..');
  const server = require('node:http').createServer((request, response) => {
    const file = path.resolve(root, '.' + decodeURIComponent(request.url.split('?')[0]));
    if (!file.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
    fs.readFile(file, (error, bytes) => {
      if (error) { response.writeHead(404); response.end(); return; }
      response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      response.end(bytes);
    });
  });
  await new Promise((resolve) => server.listen(8019, '127.0.0.1', resolve));
  const target = await (await fetch('http://127.0.0.1:9339/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    if (message.id) {
      const promise = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) promise.reject(new Error(JSON.stringify(message.error)));
      else promise.resolve(message.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++counter;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const clickText = async (label) => {
    assert(await evaluate(`(() => { const node = [...document.querySelectorAll('.wc-dialog button')].find(n => n.textContent === ${JSON.stringify(label)}); if (!node || node.disabled) return false; node.click(); return true; })()`), `button missing: ${label}`);
    await sleep(100);
  };
  const screenshot = async (file) => {
    const result = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(output, file), Buffer.from(result.data, 'base64'));
  };
  try {
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'http://127.0.0.1:8019/global%2038-0.html' });
    await sleep(2500);
    assert(await evaluate('Boolean(document.querySelector("#worldCupOpenBtn"))'));
    await evaluate('if (document.documentElement.lang === "en") document.querySelector("#langToggle").click()');
    await evaluate('localStorage.removeItem("g38-world-cup-2026-v2"); localStorage.removeItem("g38-world-cup-history-2026-v2"); document.querySelector("#worldCupOpenBtn").click()');
    await sleep(200);
    assert.equal(await evaluate('document.querySelectorAll(".wc-nation").length'), 48);
    await screenshot('selection-zh.png');
    await clickText('English');
    assert.equal(await evaluate('document.documentElement.lang'), 'en');
    assert(await evaluate('document.querySelector("#worldCupTitle").textContent === "World Cup journey"'));
    await screenshot('selection-en.png');
    await evaluate('document.querySelector("[data-nation=fra]").click()');
    await evaluate('document.querySelector("#worldCupSetupFormation").value = "4-3-3"; document.querySelector("#worldCupSetupFormation").dispatchEvent(new Event("change"))');
    await clickText('Start journey');
    assert(await evaluate('document.querySelector(".wc-opponent").textContent.includes("Expected opponent lineup")'));
    assert(await evaluate('[...document.querySelectorAll(".wc-position")].every(n => !["DEF", "MID", "FWD"].includes(n.textContent))'));
    await clickText('Pick fit starters');
    assert(await evaluate('document.querySelector(".wc-progress").textContent.includes("FIFA ranking dated 2026-06-11")'));
    assert.equal(await evaluate('document.querySelectorAll(".wc-player-row").length'), 11);
    assert.equal(await evaluate('document.querySelector("#worldCupFormation").value'), '4-3-3');
    for (const formation of ['5-4-1', '3-5-2', '4-2-3-1', '3-4-3', '4-4-2']) {
      await evaluate(`(() => { const select = document.querySelector('#worldCupFormation'); select.value = '${formation}'; select.dispatchEvent(new Event('change')); })()`);
      assert.equal(await evaluate('document.querySelector("#worldCupFormation").value'), formation);
      assert.equal(await evaluate('document.querySelectorAll(".wc-pitch-player").length'), 11);
      assert(await evaluate('G38WorldCup.valid(JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")))'));
    }
    const snapshot = await evaluate('localStorage.getItem("g38-world-cup-2026-v2")');
    await evaluate(`(() => { const sel = document.querySelectorAll('.wc-player-row select')[1]; sel.value = sel.options[1].value; sel.dispatchEvent(new Event('change', {bubbles: true})); })()`);
    assert(await evaluate('new Set(JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")).lineup).size === 11'));
    await clickText('High press · cost 11');
    const opponentPlan = await evaluate(`(() => {
      const state = JSON.parse(localStorage.getItem('g38-world-cup-2026-v2'));
      const pair = G38WorldCup.fixtures(state).find(p => p.includes(state.nationId));
      const opponent = pair.find(id => id !== state.nationId);
      const plan = G38WorldCup.planAi(state, opponent, state.nationId);
      return { opponent, formation: plan.formation, tactic: plan.tactic, lineup: plan.lineup };
    })()`);
    await clickText('Play matchday');
    const actualOpponent = await evaluate(`(() => {
      const state = JSON.parse(localStorage.getItem('g38-world-cup-2026-v2'));
      const match = state.results.find(m => m.home === state.nationId || m.away === state.nationId);
      return match.setups[match.home === ${JSON.stringify(opponentPlan.opponent)} ? 0 : 1];
    })()`);
    assert.equal(actualOpponent.formation, opponentPlan.formation);
    assert.equal(actualOpponent.tactic, opponentPlan.tactic);
    assert.deepEqual(actualOpponent.lineup, opponentPlan.lineup);
    assert(await evaluate('document.querySelectorAll(".wc-match-setup").length === 1'));
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")).round'), 1);
    assert(await evaluate('JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")).results.length === 24'));
    await evaluate('document.querySelector(".wc-dialog").scrollTop = 0');
    await screenshot('matchday-en.png');
    await clickText('中文');
    assert(await evaluate('document.querySelector(".wc-opponent").textContent.includes("对手预计首发")'));
    assert(await evaluate('document.querySelector(".wc-progress").textContent.includes("2026-06-11 的 FIFA 排名")'));
    await evaluate('document.querySelector(".wc-dialog").scrollTop = 0');
    await screenshot('matchday-zh.png');
    assert.equal(await evaluate('document.querySelectorAll(".wc-thirds tbody tr").length'), 12);
    await evaluate('document.querySelector("#worldCupGroup").value = "all"; document.querySelector("#worldCupGroup").dispatchEvent(new Event("change"))');
    assert.equal(await evaluate('document.querySelectorAll(".wc-progress table:not(.wc-thirds)").length'), 12);
    const saved = await evaluate('localStorage.getItem("g38-world-cup-2026-v2")');
    await send('Page.reload');
    await sleep(1800);
    await evaluate('document.querySelector("#worldCupOpenBtn").click()');
    assert.equal(await evaluate('localStorage.getItem("g38-world-cup-2026-v2")'), saved);
    assert.equal(await evaluate('document.querySelector("#worldCupFormation").value'), '4-4-2');
    assert.equal(await evaluate('document.querySelectorAll(".wc-player-row").length'), 11);
    await clickText('另选球队');
    await clickText('返回当前征程');
    assert.equal(await evaluate('localStorage.getItem("g38-world-cup-2026-v2")'), saved);
    for (let i = 0; i < 8; i += 1) {
      await evaluate('document.querySelector(".wc-dialog [data-primary-action]").click()');
      await sleep(100);
    }
    assert(await evaluate('JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")).finished'));
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")).results.length'), 104);
    assert(await evaluate('Boolean(JSON.parse(localStorage.getItem("g38-world-cup-2026-v2")).third)'));
    assert(await evaluate('document.querySelector("#worldCupFormation").disabled'));
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("g38-world-cup-history-2026-v2")).length'), 1);
    await evaluate('document.querySelector(".wc-dialog").scrollTop = 0');
    await screenshot('recap-zh.png');
    await clickText('English');
    await screenshot('recap-en.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await evaluate('document.querySelector(".wc-dialog").scrollTop = 0');
    await screenshot('mobile-recap-en.png');
    assert(await evaluate('document.querySelector(".wc-dialog").scrollWidth <= document.querySelector(".wc-dialog").clientWidth + 1'));
    await clickText('Choose another nation');
    await evaluate('document.querySelector(".wc-dialog").scrollTop = 0');
    await screenshot('mobile-selection-en.png');
    assert(await evaluate('document.querySelector(".wc-dialog").scrollWidth <= document.querySelector(".wc-dialog").clientWidth + 1'));
    await evaluate('document.querySelector("[data-nation=cuw]").click(); document.querySelector("#worldCupSetupFormation").value = "5-4-1"; document.querySelector("#worldCupSetupFormation").dispatchEvent(new Event("change"))');
    await clickText('Replace current journey and start');
    assert.equal(await evaluate('document.querySelector("#worldCupFormation").value'), '5-4-1');
    await evaluate('document.querySelector(".wc-dialog").scrollTop = 0');
    await screenshot('mobile-formation-en.png');
    await evaluate('G38WorldCupData.event.closesAt = "2020-01-01T00:00:00Z"');
    await clickText('Play matchday');
    await clickText('Choose another nation');
    assert(await evaluate('[...document.querySelectorAll(".wc-dialog button")].find(n => n.textContent === "Replace current journey and start").disabled'));
    await clickText('Return to current journey');
    await clickText('Back to home');
    // Existing classic/dynasty controls still render and respond after closing the event.
    assert(await evaluate('!document.querySelector(".wc-dialog").open && !document.querySelector("#setupView").classList.contains("hidden")'));
    await evaluate('document.querySelector("[data-play-mode=dynasty]").click()');
    await sleep(150);
    assert(await evaluate('document.querySelector("[data-play-mode=dynasty]").classList.contains("active")'));
    await evaluate('document.querySelector("[data-play-mode=classic]").click()');
    await sleep(150);
    assert(await evaluate('document.querySelector("[data-play-mode=classic]").classList.contains("active")'));
    await evaluate('localStorage.setItem("g38-world-cup-2026-v2", "{broken"); document.querySelector("#worldCupOpenBtn").click()');
    assert.equal(await evaluate('document.querySelectorAll(".wc-nation").length'), 48);
    await evaluate(`G38WorldCupData.event.closesAt = null; localStorage.setItem('g38-world-cup-2026-v2', ${JSON.stringify(snapshot)})`);
    assert.equal(errors.length, 0, JSON.stringify(errors));
    console.log('PASS: all 48 entrants, setup and match formations, lineup swap, bilingual UI, all 12 groups, third-place standings, 104-match tournament, reload/resume, mobile layout, event closure and mode navigation.');
    console.log(`Screenshots: ${output}`);
  } finally {
    server.close();
    socket.close();
    await fetch(`http://127.0.0.1:9339/json/close/${target.id}`);
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
