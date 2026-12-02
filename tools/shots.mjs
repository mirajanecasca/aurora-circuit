// Take every screenshot in shots.json into screenshots/ (Node stdlib only).
//   node tools/shots.mjs
// Serves game/ on :8901 if nothing is listening there yet.
import { spawn, execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PORT = 8901;
const shots = JSON.parse(readFileSync(new URL('../shots.json', import.meta.url), 'utf8'));

let server = null;
try {
  execSync(`curl -s -o /dev/null http://127.0.0.1:${PORT}/index.html`, { stdio: 'ignore' });
} catch {
  server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
}

for (const shot of shots) {
  const out = new URL(`../screenshots/${shot.name}`, import.meta.url).pathname;
  execSync(`node tools/drive.mjs "http://127.0.0.1:${PORT}/${shot.query}" "${out}"`, { stdio: 'inherit' });
}
if (server) server.kill();
console.log('ALL SHOTS DONE');
