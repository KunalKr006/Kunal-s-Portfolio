import './env.js';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { cloud, links } from '../src/cloud.js';
import { publicApp, adminApp, youtubeId } from '../src/app.js';
import { seedNames } from './names.js';
import { memoryStore, pretendCloudinary } from './helpers.js';

let pub, adm, fake, store, cookie = '', media; const servers = [];
const listen = app => new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => { servers.push(s); ok(`http://localhost:${s.address().port}`.replace('localhost', '127.0.0.1')); }); });
const call = async (p, method = 'GET', body, headers = {}) => {
  const r = await fetch(adm + '/api' + p, { method, headers: { cookie, ...(method !== 'GET' && { 'Content-Type': 'application/json' }), ...headers }, ...(method !== 'GET' && { body: JSON.stringify(body ?? {}) }) });
  const c = r.headers.get('set-cookie'); return { status: r.status, body: await r.json(), set: c };
};
const site = async () => (await fetch(pub + '/api/site')).json();
const send = async (type = 'video', bytes = 1000) => {
  const s = (await call('/sign', 'POST', { type, bytes })).body, f = new FormData();
  for (const [k, v] of Object.entries(s.fields)) f.append(k, v);
  f.append('file', new Blob(['x'])); return { upload: await (await fetch(s.url, { method: 'POST', body: f })).json(), web: s.web };
};
before(async () => {
  fake = await pretendCloudinary(cloudinary); store = memoryStore();
  media = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')); for (const n of seedNames()) fs.writeFileSync(path.join(media, n), 'x');
  pub = await listen(publicApp({ store, dist: media, media })); adm = await listen(adminApp({ store, cloud, dist: media, media, uploadOrigin: fake.origin }));
});
after(() => { servers.forEach(s => { s.closeAllConnections(); s.close(); }); fake.close(); fs.rmSync(media, { recursive: true }); });

test('public site shows the videos and cannot change anything', async () => {
  const d = await site(); assert.equal(d.sections.ugc.length, 5); assert.equal(d.sections.vlogs[0].youtube, 'btyCc1VY7JQ');
  for (const [m, p] of [['POST', '/items'], ['DELETE', '/items/1'], ['PUT', '/settings'], ['GET', '/all'], ['POST', '/setup']]) assert.equal((await fetch(pub + '/api' + p, { method: m })).status, 404);
});
test('everything private is locked before signing in', async () => {
  for (const [m, p] of [['GET', '/all'], ['POST', '/sign'], ['POST', '/items'], ['PUT', '/items/1'], ['DELETE', '/items/1'], ['PUT', '/order'], ['PUT', '/settings'], ['POST', '/move'], ['GET', '/move'], ['POST', '/discard'], ['POST', '/password']]) assert.equal((await call(p, m)).status, 401, m + p);
});
test('first password: only on this computer, long enough, only once', async () => {
  assert.equal((await call('/setup', 'POST', { password: 'short' })).status, 400);
  assert.equal((await call('/setup', 'POST', { password: 'long enough 1' }, { 'x-forwarded-for': '8.8.8.8' })).status, 403);
  const r = await call('/setup', 'POST', { password: 'long enough 1' }); assert.equal(r.status, 200);
  assert.match(r.set, /HttpOnly/); assert.match(r.set, /SameSite=Strict/); cookie = r.set.split(';')[0];
  assert.equal((await call('/setup', 'POST', { password: 'another long 1' })).status, 409);
  assert.equal((await call('/login', 'POST', { password: 'wrong' })).status, 401);
  assert.equal((await call('/login', 'POST', { password: { $ne: null } })).status, 401);
  assert.ok(!JSON.stringify(await store.admin()).includes('long enough'));
});
test('other websites cannot send changes', async () => {
  assert.equal((await call('/settings', 'PUT', { heroLine: 'x' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await fetch(adm + '/api/settings', { method: 'PUT', headers: { cookie, 'Content-Type': 'text/plain' }, body: '{}' })).status, 403);
});
test('add, edit, hide, order and delete', async () => {
  assert.equal((await call('/items', 'POST', { section: 'ugc', title: ' ' })).status, 400);
  assert.equal((await call('/items', 'POST', { section: 'nope', title: 'A' })).status, 400);
  const full = await send(), x = (await call('/items', 'POST', { section: 'cinematic', title: 'New reel', files: { full } })).body;
  assert.equal((await site()).sections.cinematic.at(-1).title, 'New reel');
  const next = await send(), e = await call('/items/' + x.id, 'PUT', { title: 'Better', files: { full: next }, coverAt: { full: 2.34 } });
  assert.match(e.body.full.poster, /so_2\.3\//); assert.deepEqual(fake.deleted, [full.upload.public_id]);
  await call('/items/' + x.id, 'PUT', { coverAt: { full: 4 } }); assert.equal(fake.deleted.length, 1, 'a new cover moment keeps the video');
  await call('/items/' + x.id, 'PUT', { visible: false }); assert.ok(!(await site()).sections.cinematic.some(i => i.id === x.id));
  const ids = (await store.items()).filter(i => i.section === 'cinematic').map(i => i.id).reverse();
  assert.equal((await call('/order', 'PUT', { section: 'cinematic', ids })).status, 200); assert.equal((await store.items()).filter(i => i.section === 'cinematic')[0].id, ids[0]);
  assert.equal((await call('/order', 'PUT', { section: 'cinematic', ids: ids.slice(1) })).status, 409);
  await call('/items/' + x.id, 'PUT', { section: 'ugc' }); assert.equal((await store.item(x.id)).order, 5);
  assert.equal((await call('/items/' + x.id, 'DELETE')).status, 200); assert.equal(fake.deleted.at(-1), next.upload.public_id); assert.equal((await call('/items/' + x.id, 'DELETE')).status, 404);
});
test('only real uploads of the right kind are accepted', async () => {
  const v = await send(), p = await send('image'), add = files => call('/items', 'POST', { section: 'ugc', title: 'A', files });
  assert.equal((await add({ full: { upload: { ...v.upload, public_id: 'kunal-portfolio/other' } } })).status, 400);
  assert.equal((await add({ full: p })).status, 400); assert.equal((await add({ cover: v })).status, 400);
  assert.equal((await call('/sign', 'POST', { type: 'video', bytes: 101 * 1048576 })).status, 413);
  assert.equal((await call('/sign', 'POST', { type: 'raw', bytes: 5 })).status, 400);
  assert.ok((await call('/sign', 'POST', { type: 'video', bytes: 30 * 1048576 })).body.fields.eager);
  const n = fake.deleted.length; await call('/discard', 'POST', { uploads: [v.upload, p.upload] }); assert.equal(fake.deleted.length, n + 2);
});
test('youtube links and contact details are checked', async () => {
  for (const u of ['https://youtu.be/agH5KCa_yjs?si=x', 'https://www.youtube.com/watch?v=agH5KCa_yjs&t=3', 'https://youtube.com/shorts/agH5KCa_yjs']) assert.equal(youtubeId(u), 'agH5KCa_yjs');
  assert.equal((await call('/items', 'POST', { section: 'vlogs', title: 'A', youtube: 'hello' })).status, 400);
  assert.equal((await call('/settings', 'PUT', { email: 'nope' })).status, 400); assert.equal((await call('/settings', 'PUT', { instagram: 'a/b' })).status, 400);
  assert.equal((await call('/settings', 'PUT', { whatsapp: '+91 00000 00000', instagram: '@test' })).body.whatsapp, '910000000000');
  await call('/settings', 'PUT', { whatsapp: '', instagram: '' });
});
test('first videos move to Cloudinary, then nothing is left on this computer', async () => {
  assert.ok((await call('/all')).body.localLeft > 20); await call('/move', 'POST');
  let m; for (let i = 0; i < 100; i++) { m = (await call('/move')).body; if (!m.running) break; await new Promise(r => setTimeout(r, 50)); }
  assert.equal(m.error, ''); assert.equal(m.done, m.total); assert.equal((await call('/all')).body.localLeft, 0);
  assert.ok(!JSON.stringify(await site()).includes('/media/')); assert.match(links((await store.settings()).showreel).src, /^https:\/\/res\.cloudinary\.com\/demo-test\/video\/upload\//);
});
test('a video shown in two sections keeps its files until both are deleted', async () => {
  const { id, ...copy } = (await store.items()).find(x => x.title === 'Lupungutu'); await store.addItem({ ...copy, section: 'cinematic' });
  const [a, b] = (await store.items()).filter(x => x.title === 'Lupungutu'); assert.equal(a.full.publicId, b.full.publicId);
  await call('/items/' + a.id, 'DELETE'); assert.ok(!fake.deleted.includes(b.full.publicId));
  await call('/items/' + b.id, 'DELETE'); assert.ok(fake.deleted.includes(b.full.publicId));
});
test('changing the password signs out everyone else, and signing out works', async () => {
  const old = cookie; assert.equal((await call('/password', 'POST', { current: 'bad', password: 'new password 1' })).status, 400);
  const r = await call('/password', 'POST', { current: 'long enough 1', password: 'new password 1' }); cookie = r.set.split(';')[0];
  assert.equal((await call('/all', 'GET', null, { cookie: old })).status, 401); assert.equal((await call('/all')).status, 200);
  await call('/logout', 'POST'); assert.equal((await call('/all')).status, 401);
});
test('guessing the password gets blocked', async () => { let s; for (let i = 0; i < 12; i++) s = (await call('/login', 'POST', { password: 'guess' + i })).status; assert.equal(s, 429); });
