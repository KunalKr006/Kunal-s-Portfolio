import { items, settings } from '../src/seed.js';
/** Every local file the first version of the website uses. */
export const seedNames = () => [...new Set(JSON.stringify([items, settings]).match(/[\w]+\.(mp4|jpg)/g))];
