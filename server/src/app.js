import crypto from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { SECTIONS, MEDIA } from './store.js';
import { links } from './cloud.js';

const scrypt = promisify(crypto.scrypt), sha = s => crypto.createHash('sha256').update(s).digest('hex');
const DAY = 86400e3, COOKIE = 'kp_admin';
class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }
const text = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
export const youtubeId = u => { u = String(u || '').trim(); return /^[\w-]{11}$/.test(u) ? u : (u.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || ''; };

const forWeb = x => {
  const o = { id: x.id, section: x.section, title: x.title, youtube: x.youtube || '' };
  for (const k of MEDIA) o[k] = links(x[k]);
  return o;
};
const settingsForWeb = s => ({ ...s, id: undefined, showreel: links(s.showreel), showreelCover: links(s.showreelCover) });
const showable = x => x.visible && (x.youtube || x.full || (x.before && x.after));

function base({ production, connect = [] }) {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
  const cdn = 'https://res.cloudinary.com';
  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:', cdn, 'https://i.ytimg.com'], mediaSrc: ["'self'", 'blob:', cdn], connectSrc: ["'self'", ...connect], frameSrc: ['https://www.youtube-nocookie.com'], frameAncestors: ["'none'"], upgradeInsecureRequests: null } },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, crossOriginEmbedderPolicy: false, strictTransportSecurity: production,
  }));
  return app;
}
function finish(app, dist, media) {
  if (media) app.use('/media', express.static(media, { maxAge: '1h', fallthrough: false }));
  app.use('/api', (q, r) => r.status(404).json({ error: 'Not found' }));
  if (dist) {   // on Vercel there is none: Vercel serves the pages itself
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(dist));
  app.use((q, r) => fs.existsSync(path.join(dist, 'index.html')) ? r.sendFile(path.join(dist, 'index.html')) : r.status(503).send('Run "npm run build" first.'));
  }
  app.use((e, q, r, next) => {
    const invalid = e.name === 'ValidationError', status = e.status || (invalid ? 400 : 500);
    if (status >= 500) console.error(e);
    if (r.headersSent) return next(e);
    r.status(status).json({ error: e instanceof Oops ? e.message : status === 404 ? 'Not found' : invalid ? 'Please check what you typed.' : status < 500 ? 'That request was not understood.' : 'Something went wrong on the server.' });
  });
  return app;
}

/** Site 1: what visitors see. It can only read. */
export function publicApp({ store, dist, media, production = false }) {
  const app = base({ production });
  app.get('/api/site', async (q, r) => {
    const [items, s] = await Promise.all([store.items(), store.settings()]);
    r.set('Cache-Control', 'public, max-age=30, s-maxage=30, stale-while-revalidate=60').json({ settings: settingsForWeb(s), sections: Object.fromEntries(SECTIONS.map(k => [k, items.filter(x => x.section === k && showable(x)).map(forWeb)])) });
  });
  return finish(app, dist, media);
}

/** Site 2: the private one, where Kunal adds and edits videos. */
export function adminApp({ store, cloud, dist, media, production = false, practice = false, maxMB = 100, uploadOrigin = 'https://api.cloudinary.com' }) {
  const app = base({ production, connect: [uploadOrigin] }), api = express.Router();
  app.use('/api', api);
  api.use((q, r, next) => { r.set('Cache-Control', 'no-store'); next(); });
  // Changes must come as JSON from this same site, so other websites cannot trigger them.
  api.use((q, r, next) => {
    if (q.method === 'GET') return next();
    const site = q.get('sec-fetch-site');
    if (!q.is('application/json') || (site && site !== 'same-origin')) throw new Oops(403, 'Request blocked.');
    next();
  });
  api.use(express.json({ limit: '100kb' }));

  /* ---- signing in ---- */
  const WINDOW = 15 * 60e3, who = k => sha('try ' + k);
  const tries = store.addTry && { increment: async k => { const t = await store.addTry(who(k), WINDOW); return { totalHits: t.hits, resetTime: t.expires }; }, decrement: k => store.removeTry(who(k)), resetKey: k => store.clearTries(who(k)) };
  const slow = rateLimit({ ...(tries && { store: tries }), windowMs: WINDOW, limit: 10, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many tries. Wait 15 minutes and try again.' } });
  const token = q => (q.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  const signedIn = async q => { const t = token(q); return !!t && !!await store.session(sha(t)); };
  const cookie = (r, t, maxAge) => r.cookie(COOKIE, t, { httpOnly: true, sameSite: 'strict', secure: production, maxAge, path: '/' });
  const begin = async r => { const t = crypto.randomBytes(32).toString('hex'); await store.addSession(sha(t), new Date(Date.now() + 7 * DAY)); cookie(r, t, 7 * DAY); };
  const hash = async p => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: (await scrypt(p, salt, 64)).toString('hex') }; };
  const matches = async (p, a) => crypto.timingSafeEqual(await scrypt(p, a.salt, 64), Buffer.from(a.hash, 'hex'));
  const pass = p => { if (typeof p !== 'string' || p.length < 10 || p.length > 200) throw new Oops(400, 'Use a password of at least 10 characters.'); return p; };
  // The first password can only be made on this computer, never over the internet.
  const here = q => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(q.socket.remoteAddress) && !q.headers['x-forwarded-for'] && !q.headers.forwarded && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(q.headers.host || '');

  api.get('/me', async (q, r) => {
    const admin = await store.admin();
    r.json({ signedIn: await signedIn(q), setup: !admin, canSetup: !admin && here(q) });
  });
  api.post('/setup', slow, async (q, r) => {
    if (!here(q)) throw new Oops(403, 'Create the password on your own computer first.');
    if (await store.admin()) throw new Oops(409, 'A password already exists. Sign in instead.');
    await store.createAdmin(await hash(pass(q.body?.password)));
    await begin(r); r.json({ ok: true });
  });
  api.post('/login', slow, async (q, r) => {
    const admin = await store.admin(), p = q.body?.password;
    if (!admin || typeof p !== 'string' || p.length > 200 || !await matches(p, admin)) throw new Oops(401, 'That password is not right.');
    await begin(r); r.json({ ok: true });
  });
  api.use(async (q, r, next) => { if (!await signedIn(q)) throw new Oops(401, 'Please sign in again.'); next(); });
  api.post('/logout', async (q, r) => { await store.removeSession(sha(token(q))); cookie(r, '', 0); r.json({ ok: true }); });
  api.post('/password', slow, async (q, r) => {
    const admin = await store.admin();
    if (typeof q.body?.current !== 'string' || q.body.current.length > 200 || !await matches(q.body.current, admin)) throw new Oops(400, 'Your current password is not right.');
    await store.saveAdmin(await hash(pass(q.body.password)));
    await store.clearSessions(); await begin(r); r.json({ ok: true });
  });

  /* ---- content ---- */
  const forAdmin = x => ({ ...forWeb(x), visible: x.visible, showable: !!showable({ ...x, visible: true }), files: Object.fromEntries(MEDIA.map(k => [k, x[k] && { type: x[k].type, bytes: x[k].bytes, local: !!x[k].local, coverAt: x[k].coverAt }])) });
  const localLeft = (items, s) => [...items.flatMap(x => MEDIA.map(k => x[k])), s.showreel, s.showreelCover].filter(a => a?.local).length;
  api.get('/all', async (q, r) => {
    const [items, s] = await Promise.all([store.items(), store.settings()]);
    r.json({ items: items.map(forAdmin), settings: settingsForWeb(s), cloud: cloud.ready && !practice, practice, maxMB, localLeft: localLeft(items, s), move });
  });

  /** Reads uploaded files from the request. null = take the file away. */
  const files = (body, keys, old = {}) => {
    const out = {};
    for (const k of keys) {
      const f = body.files?.[k];
      if (f === undefined) continue;
      if (f === null) { out[k] = null; continue; }
      const a = cloud.ready && cloud.verify(f.upload, f.web), want = /cover/i.test(k) ? 'image' : 'video';
      if (!a || a.type !== want) throw new Oops(400, 'That file could not be checked. Please upload it again.');
      out[k] = a;
    }
    for (const [k, t] of Object.entries(body.coverAt || {})) {
      const a = out[k] ?? old[k];
      if (keys.includes(k) && a?.type === 'video' && Number.isFinite(t) && t >= 0) out[k] = { ...a, coverAt: Math.round(t * 10) / 10 };
    }
    return out;
  };
  // Deletes files from Cloudinary, but never one that another video still uses.
  const inUse = async () => { const [items, s] = await Promise.all([store.items(), store.settings()]); return new Set([...items.flatMap(x => MEDIA.map(k => x[k]?.publicId)), s.showreel?.publicId, s.showreelCover?.publicId]); };
  const clean = async list => { let failed = 0; const used = await inUse(); for (const a of list) if (a?.publicId && !used.has(a.publicId)) await cloud.remove(a).catch(e => { failed++; console.error('Cloudinary delete failed:', a.publicId, e.message || e); }); return failed; };
  const replaced = (old, now) => Object.keys(now).map(k => old[k]).filter((a, i) => a && a.publicId !== now[Object.keys(now)[i]]?.publicId);
  const title = t => { t = text(t, 120); if (!t) throw new Oops(400, 'Please write a title.'); return t; };
  const youtube = u => { if (!u) return ''; const id = youtubeId(u); if (!id) throw new Oops(400, 'That does not look like a YouTube link.'); return id; };
  const find = async q => { const x = await store.item(q.params.id); if (!x) throw new Oops(404, 'That video no longer exists.'); return x; };

  api.post('/sign', (q, r) => {
    if (!cloud.ready || practice) throw new Oops(409, 'Cloudinary is not connected yet.');
    const { type, bytes } = q.body || {};
    if (!['video', 'image'].includes(type) || !(bytes > 0)) throw new Oops(400, 'Choose a video or a picture.');
    const cap = type === 'video' ? maxMB : 10;
    if (bytes > cap * 1024 * 1024) throw new Oops(413, `This file is too big. The limit is ${cap} MB.`);
    r.json(cloud.sign(type, bytes));
  });
  // An upload that was never saved: remove it again.
  api.post('/discard', async (q, r) => {
    const uploads = (Array.isArray(q.body?.uploads) ? q.body.uploads : []).slice(0, 10).map(u => cloud.verify(u)).filter(Boolean);
    await clean(uploads); r.json({ ok: true });
  });
  api.post('/items', async (q, r) => {
    const b = q.body || {};
    if (!SECTIONS.includes(b.section)) throw new Oops(400, 'Choose where the video goes.');
    const x = await store.addItem({ section: b.section, title: title(b.title), youtube: youtube(b.youtube), visible: b.visible !== false, ...files(b, MEDIA) });
    r.status(201).json(forAdmin(x));
  });
  api.put('/items/:id', async (q, r) => {
    const old = await find(q), b = q.body || {}, f = files(b, MEDIA, old), d = { ...f };
    if (b.title !== undefined) d.title = title(b.title);
    if (b.youtube !== undefined) d.youtube = youtube(b.youtube);
    if (b.visible !== undefined) d.visible = !!b.visible;
    if (b.section !== undefined && b.section !== old.section) {
      if (!SECTIONS.includes(b.section)) throw new Oops(400, 'Choose where the video goes.');
      d.section = b.section; d.order = 1 + Math.max(-1, ...(await store.items()).filter(x => x.section === b.section).map(x => x.order));
    }
    const x = await store.saveItem(old.id, d);
    if (!x) throw new Oops(404, 'That video no longer exists.');
    await clean(replaced(old, f)); r.json(forAdmin(x));
  });
  api.delete('/items/:id', async (q, r) => {
    const x = await find(q); await store.removeItem(x.id);
    r.json({ ok: true, leftOnCloud: await clean(MEDIA.map(k => x[k])) });
  });
  api.put('/order', async (q, r) => {
    const { section, ids } = q.body || {}, have = (await store.items()).filter(x => x.section === section).map(x => x.id);
    if (!Array.isArray(ids) || ids.length !== have.length || new Set(ids).size !== ids.length || !ids.every(i => have.includes(i))) throw new Oops(409, 'The list has changed. Refresh and try again.');
    if (ids.length) await store.order(section, ids); r.json({ ok: true });
  });
  api.put('/settings', async (q, r) => {
    const b = q.body || {}, old = await store.settings(), f = files(b, ['showreel', 'showreelCover'], old), d = { ...f };
    if (b.heroLine !== undefined) d.heroLine = text(b.heroLine, 120);
    if (b.bio !== undefined) d.bio = text(b.bio, 3000);
    if (b.email !== undefined) { d.email = text(b.email, 200); if (d.email && !/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(d.email)) throw new Oops(400, 'That email address does not look right.'); }
    if (b.whatsapp !== undefined) { d.whatsapp = text(b.whatsapp, 30).replace(/\D/g, ''); if (d.whatsapp && d.whatsapp.length < 10) throw new Oops(400, 'Write the WhatsApp number with its country code.'); }
    if (b.instagram !== undefined) { d.instagram = text(b.instagram, 60).replace(/^@/, ''); if (d.instagram && !/^[\w.]+$/.test(d.instagram)) throw new Oops(400, 'Write only your Instagram username.'); }
    const s = await store.saveSettings(d); await clean(replaced(old, f)); r.json(settingsForWeb(s));
  });

  /* ---- move the first videos from this computer to Cloudinary ---- */
  const move = { running: false, done: 0, total: 0, error: '' };
  async function moveAll() {
    const known = new Map();   // the same file is uploaded once
    const up = async a => {
      const file = path.join(media, path.basename(a.local));
      if (!known.has(a.local)) known.set(a.local, await cloud.uploadFile(file, a.type));
      move.done++; return { ...known.get(a.local), coverAt: a.coverAt };
    };
    for (const x of await store.items()) for (const k of MEDIA) if (x[k]?.local) await store.saveItem(x.id, { [k]: await up(x[k]) });
    const s = await store.settings();
    for (const k of ['showreel', 'showreelCover']) if (s[k]?.local) await store.saveSettings({ [k]: await up(s[k]) });
  }
  api.post('/move', async (q, r) => {
    if (!cloud.ready || practice) throw new Oops(409, 'Cloudinary is not connected yet.');
    if (!media) throw new Oops(409, 'The original files are not on this computer.');
    if (!move.running) {
      Object.assign(move, { running: true, done: 0, error: '', total: localLeft(await store.items(), await store.settings()) });
      moveAll().catch(e => { console.error(e); move.error = e.message || 'Upload failed'; }).finally(() => { move.running = false; });
    }
    r.status(202).json(move);
  });
  api.get('/move', (q, r) => r.json(move));

  return finish(app, dist, media);
}
