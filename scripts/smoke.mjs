import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const child = spawn('node', ['server/index.mjs'], { env: { ...process.env, NODE_ENV: 'production', PORT: '4173' }, stdio: 'ignore' });
try {
  let ready = false;
  for (let i = 0; i < 30; i += 1) {
    try { const response = await fetch('http://127.0.0.1:4173/health'); if (response.ok) { ready = true; break; } } catch {}
    await sleep(250);
  }
  if (!ready) throw new Error('Node server did not become ready');
  for (const path of ['/', '/manus-routes.json', '/manifest.webmanifest', '/sw.js']) {
    const response = await fetch(`http://127.0.0.1:4173${path}`);
    if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  }
  const unauthenticatedAi = await fetch('http://127.0.0.1:4173/api/ai/extract-job', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'A leaking tap in the kitchen', language: 'en' }) });
  if (unauthenticatedAi.status !== 503) throw new Error(`Production AI auth returned ${unauthenticatedAi.status}`);
  console.log('Smoke checks passed: Node health, public assets and production AI auth are reachable.');
} finally {
  child.kill('SIGKILL');
}
