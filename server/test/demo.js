// Runs both real sites with the pretend database and pretend Cloudinary. Nothing is saved.
import './env.js';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { cloud } from '../src/cloud.js';
import { publicApp, adminApp } from '../src/app.js';
import { memoryStore, pretendCloudinary } from './helpers.js';
const at = p => path.resolve(import.meta.dirname, '../..', p), fake = await pretendCloudinary(cloudinary), store = memoryStore(), media = path.resolve(at('.'), '../site/media');
publicApp({ store, dist: at('public-site/dist'), media }).listen(4100, '127.0.0.1');
adminApp({ store, cloud, dist: at('admin-site/dist'), media, uploadOrigin: fake.origin }).listen(4101, '127.0.0.1', () => console.log('demo ready'));
process.on('message', () => process.send({ uploads: fake.uploads, deleted: fake.deleted }));
