import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const child = spawn('pnpm', ['preview', '--host', '127.0.0.1', '--port', '4173'], { stdio: 'ignore' });
try {
  let ready = false;
  for (let i = 0; i < 30; i += 1) {
    try { const response = await fetch('http://127.0.0.1:4173/'); if (response.ok) { ready = true; break; } } catch {}
    await sleep(250);
  }
  if (!ready) throw new Error('Preview server did not become ready');
  for (const path of ['/', '/manus-routes.json', '/manifest.webmanifest', '/sw.js']) {
    const response = await fetch(`http://127.0.0.1:4173${path}`);
    if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  }
  console.log('Smoke checks passed: preview and public assets are reachable.');
} finally {
  child.kill('SIGKILL');
}
