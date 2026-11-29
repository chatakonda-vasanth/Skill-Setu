import { createReadStream, promises as fs } from 'node:fs';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { aiFailure, supportedLanguage } from './contracts.mjs';
import { extractJobWithLlm, transcribeWithSarvam } from './providers.mjs';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const dist = path.join(root, 'dist');
const allowedAudio = new Map([
  ['audio/webm', 'webm'], ['audio/webm;codecs=opus', 'webm'], ['audio/ogg', 'ogg'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/wav', 'wav'], ['audio/x-wav', 'wav'], ['audio/mpeg', 'mp3'], ['audio/mp3', 'mp3'], ['audio/mp4', 'm4a'], ['audio/x-m4a', 'm4a'], ['audio/aac', 'aac'], ['audio/flac', 'flac']
]);
const maxAudioBytes = 10 * 1024 * 1024;
const maxAudioSeconds = 30;
const rateBuckets = new Map();

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

function clientIp(req) { return req.socket.remoteAddress || 'unknown'; }

function rateLimit(req, env) {
  const limit = Number(env.AI_RATE_LIMIT_PER_MINUTE || 10);
  const now = Date.now();
  const key = clientIp(req);
  const recent = (rateBuckets.get(key) || []).filter((time) => now - time < 60_000);
  if (recent.length >= limit) return false;
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

async function readBody(req, maxBytes = 12 * 1024 * 1024) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > maxBytes) throw Object.assign(new Error('Request is too large.'), { status: 413 });
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw Object.assign(new Error('Request is too large.'), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

export function validateAudioInput(input) {
  if (!input || typeof input.audioBase64 !== 'string' || input.audioBase64.length === 0 || input.audioBase64.length > Math.ceil(maxAudioBytes * 1.4)) return { ok: false, failure: aiFailure('malformed', 'Audio is missing or exceeds the request limit.', false, 413) };
  const mimeType = typeof input.mimeType === 'string' ? input.mimeType.toLowerCase().split(';')[0] : '';
  if (!allowedAudio.has(mimeType)) return { ok: false, failure: aiFailure('malformed', 'Unsupported audio format. Use WebM, OGG, WAV, MP3, M4A, AAC or FLAC.', false, 415) };
  if (!supportedLanguage(input.language)) return { ok: false, failure: aiFailure('malformed', 'Language must be English, Telugu or Hindi.', false, 400) };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.audioBase64)) return { ok: false, failure: aiFailure('malformed', 'Audio encoding is invalid.', false, 400) };
  const audioBytes = Buffer.from(input.audioBase64, 'base64');
  if (audioBytes.length === 0 || audioBytes.length > maxAudioBytes) return { ok: false, failure: aiFailure('malformed', 'Audio is empty or exceeds the 10 MB limit.', false, 413) };
  return { ok: true, data: { audioBytes, mimeType, extension: allowedAudio.get(mimeType) } };
}

async function validateDuration(audioBytes, extension) {
  const temporary = path.join(os.tmpdir(), `skillsetu-${crypto.randomUUID()}.${extension}`);
  try {
    await fs.writeFile(temporary, audioBytes, { mode: 0o600 });
    const result = await execFileAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', temporary], { timeout: 4_000, maxBuffer: 1024 });
    const duration = Number.parseFloat(result.stdout.trim());
    if (!Number.isFinite(duration) || duration <= 0) return aiFailure('malformed', 'Audio duration could not be verified.', false, 422);
    if (duration > maxAudioSeconds) return aiFailure('malformed', 'Keep voice recordings to 30 seconds or less.', false, 413);
    return null;
  } catch (error) {
    if (error?.code === 'ENOENT') return aiFailure('unavailable', 'Audio duration validation is not available on this server.', false, 503);
    return aiFailure('malformed', 'Audio duration could not be verified.', false, 422);
  } finally { await fs.rm(temporary, { force: true }).catch(() => undefined); }
}

async function authenticateRequest(req, env) {
  if (env.AI_REQUIRE_AUTH !== 'true') return { ok: true };
  const authorization = req.headers.authorization;
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!authorization?.startsWith('Bearer ')) return { ok: false, failure: aiFailure('provider_error', 'Authentication is required.', false, 401) };
  if (!supabaseUrl || !anonKey) return { ok: false, failure: aiFailure('unavailable', 'Authenticated AI requests are not configured.', false, 503) };
  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, { headers: { Authorization: authorization, apikey: anonKey }, signal: AbortSignal.timeout(4_000) });
    return response.ok ? { ok: true } : { ok: false, failure: aiFailure('provider_error', 'Authentication failed.', false, 401) };
  } catch { return { ok: false, failure: aiFailure('provider_error', 'Authentication service is unavailable.', true, 503) }; }
}

async function handleApi(req, res, env) {
  const auth = await authenticateRequest(req, env);
  if (!auth.ok) return json(res, auth.failure.status, auth.failure.body);
  if (!rateLimit(req, env)) { const failure = aiFailure('rate_limited', 'Too many AI requests. Retry shortly.', true, 429); return json(res, failure.status, failure.body); }
  let body;
  try { body = await readBody(req); } catch (error) { const failure = error.status ? aiFailure('malformed', error.message, false, error.status) : aiFailure('malformed', 'Request could not be read.', false, 400); return json(res, failure.status, failure.body); }

  if (req.url === '/api/ai/transcribe') {
    const audio = validateAudioInput(body);
    if (!audio.ok) return json(res, audio.failure.status, audio.failure.body);
    if (!env.SARVAM_API_KEY?.trim()) { const failure = aiFailure('unavailable', 'Speech transcription is not configured. Continue with browser or typed entry.', false, 503); return json(res, failure.status, failure.body); }
    const durationFailure = await validateDuration(audio.data.audioBytes, audio.data.extension);
    if (durationFailure) return json(res, durationFailure.status, durationFailure.body);
    const result = await transcribeWithSarvam({ ...audio.data, language: body.language }, env);
    return json(res, result.status, result.body);
  }

  if (req.url === '/api/ai/extract-job') {
    if (typeof body?.text !== 'string' || body.text.trim().length < 8 || body.text.length > 5000 || !supportedLanguage(body.language)) { const failure = aiFailure('malformed', 'Transcript and language are invalid.', false, 400); return json(res, failure.status, failure.body); }
    const result = await extractJobWithLlm({ text: body.text.trim(), language: body.language }, env);
    return json(res, result.status, result.body);
  }
  return json(res, 404, { error: { code: 'not_found', message: 'Not found' } });
}

async function serveStatic(req, res) {
  const requested = req.url === '/' ? '/index.html' : new URL(req.url, 'http://localhost').pathname;
  const safePath = path.resolve(dist, `.${requested}`);
  if (!safePath.startsWith(`${dist}${path.sep}`)) return json(res, 404, { error: { code: 'not_found', message: 'Not found' } });
  try { const stat = await fs.stat(safePath); if (stat.isFile()) { res.writeHead(200, { 'Cache-Control': safePath.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable' }); createReadStream(safePath).pipe(res); return; } } catch { /* SPA fallback below */ }
  try { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); createReadStream(path.join(dist, 'index.html')).pipe(res); } catch { json(res, 404, { error: { code: 'not_found', message: 'Not found' } }); }
}

export function createAppServer(env = process.env) {
  return createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true });
      if (req.method === 'POST' && (req.url === '/api/ai/transcribe' || req.url === '/api/ai/extract-job')) return handleApi(req, res, env);
      if (req.method === 'GET') return serveStatic(req, res);
      return json(res, 405, { error: { code: 'method_not_allowed', message: 'Method not allowed' } });
    } catch { return json(res, 500, { error: { code: 'provider_error', message: 'Request failed safely. Retry or continue manually.' } }); }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const port = Number(process.env.PORT || 3000);
  createAppServer().listen(port, '0.0.0.0', () => console.log(`Skill Setu server listening on ${port}`));
}
