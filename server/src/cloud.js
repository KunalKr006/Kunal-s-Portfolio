// Everything that talks to Cloudinary lives here.
import { v2 as cloudinary } from 'cloudinary';

const FOLDER = 'kunal-portfolio';
export const WEB = 'c_limit,h_1280,w_1280/q_auto,vc_h264/ac_aac';   // lighter copy for big videos
const HEAVY = 25 * 1024 * 1024;

export const cloud = {
  get ready() { const c = cloudinary.config(); return !!(c.cloud_name && c.api_key && c.api_secret); },

  // The browser uploads straight to Cloudinary. We only hand it a signature, never the secret.
  sign(type, bytes) {
    const c = cloudinary.config(), web = type === 'video' && bytes > HEAVY;
    const params = { timestamp: Math.round(Date.now() / 1000), folder: FOLDER, ...(web && { eager: WEB + '/f_mp4', eager_async: 'true' }) };
    return {
      url: `${c.upload_prefix || 'https://api.cloudinary.com'}/v1_1/${c.cloud_name}/${type}/upload`,
      fields: { ...params, api_key: c.api_key, signature: cloudinary.utils.api_sign_request(params, c.api_secret) }, web,
    };
  },

  // Accept only files that Cloudinary itself confirms it received from us.
  verify(r, web) {
    if (!r || !['video', 'image'].includes(r.resource_type) || !String(r.public_id).startsWith(FOLDER + '/')) return null;
    const c = cloudinary.config(), good = cloudinary.utils.api_sign_request({ public_id: r.public_id, version: r.version }, c.api_secret);
    if (good !== r.signature) return null;
    const n = x => Number.isFinite(Number(x)) ? Number(x) : undefined;
    return { type: r.resource_type, publicId: r.public_id, version: n(r.version), format: String(r.format || ''), bytes: n(r.bytes), duration: n(r.duration), width: n(r.width), height: n(r.height), web: !!web };
  },

  async uploadFile(path, type) {
    const r = await new Promise((ok, no) => cloudinary.uploader.upload_large(path, { resource_type: type, folder: FOLDER, chunk_size: 10_000_000 }, (e, res) => e ? no(new Error(e.message || 'Upload failed')) : ok(res)));
    return { type, publicId: r.public_id, version: r.version, format: r.format, bytes: r.bytes, duration: r.duration, width: r.width, height: r.height, web: false };
  },

  async remove(a) {
    if (!a?.publicId || !this.ready) return;
    await cloudinary.uploader.destroy(a.publicId, { resource_type: a.type, invalidate: true });
  },
};

const enc = s => s.split('/').map(encodeURIComponent).join('/');
/** Turns a stored file into web addresses. */
export function links(a) {
  if (!a) return null;
  if (a.local) return { src: '/media/' + a.local, poster: null, duration: a.duration };
  const base = `https://res.cloudinary.com/${cloudinary.config().cloud_name}/${a.type}/upload/`, id = `v${a.version}/${enc(a.publicId)}`;
  if (a.type === 'image') return { src: `${base}c_limit,w_1280/q_auto,f_auto/${id}`, poster: null };
  const original = `${base}${id}.${a.format === 'mov' ? 'mp4' : a.format || 'mp4'}`;
  return { src: a.web ? `${base}${WEB}/${id}.mp4` : original, original, duration: a.duration, poster: `${base}so_${a.coverAt ?? 1}/c_limit,w_1280/q_auto/${id}.jpg` };
}
