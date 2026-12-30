// Stand-ins used only by the tests: a database in memory and a pretend Cloudinary.
import http from 'node:http';
export { memoryStore } from '../src/practice-store.js';

/** Checks signatures the way Cloudinary does and joins file pieces together. */
export async function pretendCloudinary(cloudinary) {
  const secret = 'test-secret', deleted = [], uploads = [], parts = new Map(); let count = 0;
  const server = http.createServer((q, r) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, send = (s, d) => { r.writeHead(s, { ...cors, 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); };
    if (q.method === 'OPTIONS') return send(200, {});
    const chunks = []; q.on('data', c => chunks.push(c)).on('end', () => {
      const body = Buffer.concat(chunks), type = q.url.split('/')[3], get = k => (/multipart/.test(q.headers['content-type']) ? (body.toString('latin1').match(new RegExp(`name="${k}"\\r\\n(?:[^\\r]+\\r\\n)*\\r\\n([^\\r]*)`)) || [])[1] : new URLSearchParams(body.toString()).get(k)) || undefined;
      const signed = Object.fromEntries(['timestamp', 'folder', 'eager', 'eager_async', 'public_id', 'invalidate'].map(k => [k, get(k)]).filter(e => e[1]));
      if (cloudinary.utils.api_sign_request(signed, secret) !== get('signature')) return send(401, { error: { message: 'Invalid Signature' } });
      if (q.url.endsWith('/destroy')) { deleted.push(get('public_id')); return send(200, { result: 'ok' }); }
      const uid = q.headers['x-unique-upload-id'], range = q.headers['content-range']?.match(/bytes (\d+)-(\d+)\/(-?\d+)/); let bytes = body.length;
      if (uid) { const p = parts.get(uid) || { next: 0, n: 0 }; if (+range[1] !== p.next) return send(400, { error: { message: 'Wrong piece' } }); p.next = +range[2] + 1; p.n++; parts.set(uid, p); if (+range[3] < 0 || p.next < +range[3]) return send(200, { done: false }); bytes = +range[3]; uploads.push({ type, bytes, pieces: p.n, eager: get('eager') }); }
      else uploads.push({ type, bytes, pieces: 1, eager: get('eager') });
      const public_id = `${get('folder')}/f${++count}`, version = 1700000000 + count;
      send(200, { public_id, version, signature: cloudinary.utils.api_sign_request({ public_id, version }, secret), resource_type: type, format: type === 'video' ? 'mp4' : 'jpg', bytes, duration: 10, width: 540, height: 960 });
    });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const origin = `http://127.0.0.1:${server.address().port}`;
  cloudinary.config({ cloud_name: 'demo-test', api_key: '123', api_secret: secret, upload_prefix: origin, secure: true });
  return { origin, deleted, uploads, secret, close: () => { server.closeAllConnections(); server.close(); } };
}
