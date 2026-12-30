// Vercel runs this file for every /api request. The pages themselves are plain files that Vercel serves.
// The same code makes both websites: SITE=public or SITE=admin decides which one.
import { problem } from '../server/src/config.js';

let ready;
async function start() {
  const { SITE, MONGODB_URI, CLOUDINARY_URL } = process.env;
  if (problem) throw new Error(problem);
  if (!['public', 'admin'].includes(SITE)) throw new Error('Set SITE to public or admin in the Vercel settings.');
  if (!MONGODB_URI || !CLOUDINARY_URL) throw new Error('MONGODB_URI and CLOUDINARY_URL must both be set in the Vercel settings.');
  process.env.TRUST_PROXY ||= '1';   // Vercel stands in front of us and passes on the visitor's address
  const { connect } = await import('../server/src/store.js'), { cloud } = await import('../server/src/cloud.js'), { publicApp, adminApp } = await import('../server/src/app.js');
  const o = { store: await connect(MONGODB_URI), cloud, dist: '', media: null, production: true, maxMB: Number(process.env.MAX_VIDEO_MB) || 100 };
  return SITE === 'admin' ? adminApp(o) : publicApp(o);
}

export default async function handler(q, r) {
  let app;
  try { app = await (ready ??= start()); }
  catch (e) {
    ready = undefined;   // try again on the next visit
    console.error('Could not start:', e.message);
    r.statusCode = 503; r.setHeader('Content-Type', 'application/json'); r.setHeader('Cache-Control', 'no-store');
    return r.end(JSON.stringify({ error: 'The website could not start. The reason is in the Vercel logs.' }));
  }
  return app(q, r);
}
