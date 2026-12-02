// VERDANT test harness: static server + CDP driver (Node stdlib only).
//   node serve.ts --port 8901 &   (serves game/ on :8901)
//   node tools/drive.mjs <url> <shot.jpg> [eval.js]
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';

const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const [,, url, shotPath, evalPath] = process.argv;
if (!url || !shotPath) { console.error('usage: drive.mjs <url> <shot.jpg> [eval.js]'); process.exit(2); }

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=1280,720', '--remote-debugging-port=9222',
  '--user-data-dir=/home/hatch/workspace/makefun/racing-game-20261202/tools/profile',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, msgId = 0;
const pending = new Map();
const consoleErrors = [];
const failedReqs = [];
const externalReqs = [];

async function send(method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    setTimeout(() => pending.has(id) && pending.delete(id) && reject(new Error('timeout ' + method)), 30000);
  });
}

async function main() {
  let targets = null;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    try { targets = await (await fetch('http://127.0.0.1:9222/json')).json(); break; }
    catch { /* chrome still starting */ }
  }
  if (!targets) throw new Error('devtools endpoint never came up');
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id).resolve(m.result); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 500));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500));
    if (m.method === 'Network.loadingFailed') failedReqs.push(m.params.errorText);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failedReqs.push(`${m.params.response.status} ${m.params.response.url}`);
    if (m.method === 'Network.requestWillBeSent' && m.params.request && !m.params.request.url.startsWith('http://127.0.0.1') && !m.params.request.url.startsWith('data:')) {
      externalReqs.push(m.params.request.url);
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try {
      const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
      if (r.result && r.result.value) { ready = true; break; }
    } catch { /* retry */ }
  }
  if (!ready) await sleep(1500);
  if (evalPath) {
    const code = readFileSync(evalPath, 'utf8');
    const r = await send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true });
    console.log('EVAL:', JSON.stringify(r.result?.value ?? r.result ?? r, null, 1).slice(0, 4000));
    if (r.exceptionDetails) consoleErrors.push('eval exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  }
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log('CONSOLE_ERRORS:', consoleErrors.length ? consoleErrors : 'none');
  console.log('FAILED_REQUESTS:', failedReqs.length ? failedReqs : 'none');
  console.log('EXTERNAL_REQUESTS:', externalReqs.length ? externalReqs : 'none');
  console.log('SHOT_READY:', ready);
  console.log('SAVED:', shotPath);
  ws.close();
  chrome.kill();
  process.exit(0);
}
main().catch((e) => { console.error('DRIVER FAIL:', e.message); chrome.kill(); process.exit(1); });
