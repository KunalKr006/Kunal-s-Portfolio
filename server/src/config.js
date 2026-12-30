// Reads server/.env and checks the two addresses. Used on this computer and on Vercel.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });

// Copying from Cloudinary or Atlas often brings the name, quotes or spaces along. Clean that up.
for (const k of ['MONGODB_URI', 'CLOUDINARY_URL']) if (process.env[k]) process.env[k] = process.env[k].trim().replace(new RegExp(`^(${k}\\s*=\\s*)+`), '').replace(/^["']|["']$/g, '');
const { MONGODB_URI, CLOUDINARY_URL } = process.env;
export const problem =
  CLOUDINARY_URL && !/^cloudinary:\/\/[^:<>]+:[^@<>]+@[^<>]+$/.test(CLOUDINARY_URL) ? 'CLOUDINARY_URL is not right. It should look like cloudinary://KEY:SECRET@CLOUDNAME' :
  MONGODB_URI && !/^mongodb(\+srv)?:\/\/[^<>]+$/.test(MONGODB_URI) ? 'MONGODB_URI is not right. It should start with mongodb+srv:// and have your real database password in it.' : '';
// Cloudinary reads its key as soon as it is loaded, so an empty or wrong one must be gone by then.
if (!CLOUDINARY_URL || problem) delete process.env.CLOUDINARY_URL;
