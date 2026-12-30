import path from 'node:path';
import fs from 'node:fs';
import { root, problem } from './config.js';

if (problem) { console.error('\nIn server/.env: ' + problem + '\n'); process.exit(1); }
const practice = !process.env.MONGODB_URI;
if (practice && process.env.NODE_ENV === 'production') { console.error('MONGODB_URI is missing.'); process.exit(1); }
// Loaded after .env, because Cloudinary reads its key at that moment.
const [{ connect }, { cloud }, { publicApp, adminApp }] = await Promise.all([import('./store.js'), import('./cloud.js'), import('./app.js')]);
const { v2: cloudinary } = await import('cloudinary'); cloudinary.config({ secure: true });

const production = process.env.NODE_ENV === 'production';
const mediaDir = path.resolve(root, process.env.LOCAL_MEDIA || '../../site/media'), media = fs.existsSync(mediaDir) ? mediaDir : null;
let store;
if (practice) {
  store = (await import('./practice-store.js')).memoryStore();
  console.log('\nPRACTICE MODE: the database is not connected, so changes are forgotten when you stop.\nSETUP.md shows how to connect it.\n');
} else try { store = await connect(process.env.MONGODB_URI); }
catch (e) { console.error('\nCould not reach the database:', e.message, '\nCheck MONGODB_URI in server/.env, and that Atlas allows your internet address.\n'); process.exit(1); }

const dist = n => path.resolve(root, '..', n, 'dist'), only = process.env.SITE;   // online: SITE=public or SITE=admin
const start = (app, port, name) => app.listen(port, production ? '0.0.0.0' : '127.0.0.1', e => { if (e) { console.error(`${name} could not start:`, e.message); process.exit(1); } console.log(`${name}: http://localhost:${port}`); });
if (only !== 'admin') start(publicApp({ store, dist: dist('public-site'), media, production }), Number((only && process.env.PORT) || process.env.PUBLIC_PORT || 4000), 'Public site');
if (only !== 'public') start(adminApp({ store, cloud, dist: dist('admin-site'), media, production, practice, maxMB: Number(process.env.MAX_VIDEO_MB) || 100 }), Number((only && process.env.PORT) || process.env.ADMIN_PORT || 4001), 'Admin site');
if (!cloud.ready && !practice) console.log('Cloudinary is not connected yet, so uploads are off. See SETUP.md, step 2.');
