// Everything that talks to MongoDB lives here.
import mongoose from 'mongoose';
import * as seed from './seed.js';

export const SECTIONS = ['ugc', 'cinematic', 'vlogs', 'educational'];
export const MEDIA = ['full', 'before', 'after', 'cover', 'beforeCover'];

const asset = new mongoose.Schema({
  type: { type: String, enum: ['video', 'image'], required: true },
  publicId: String, version: Number, format: String, bytes: Number, duration: Number, width: Number, height: Number,
  web: Boolean,   // a lighter copy was made for visitors
  coverAt: Number, // second used for the cover picture
  local: String,  // file still on this computer, not yet on Cloudinary
}, { _id: false });

const Item = mongoose.model('Item', new mongoose.Schema({
  section: { type: String, enum: SECTIONS, required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  order: { type: Number, default: 0 }, visible: { type: Boolean, default: true }, youtube: { type: String, default: '' },
  ...Object.fromEntries(MEDIA.map(k => [k, { type: asset, default: null }])),
}, { timestamps: true }));

const Settings = mongoose.model('Settings', new mongoose.Schema({
  _id: { type: String, default: 'site' }, heroLine: String, bio: String, email: String, whatsapp: String, instagram: String,
  showreel: { type: asset, default: null }, showreelCover: { type: asset, default: null },
}));
const Admin = mongoose.model('Admin', new mongoose.Schema({ _id: { type: String, default: 'admin' }, hash: String, salt: String }));
const Session = mongoose.model('Session', new mongoose.Schema({ _id: String, expires: { type: Date, index: { expireAfterSeconds: 0 } } }));

const Tries = mongoose.model('Tries', new mongoose.Schema({ _id: String, hits: Number, expires: { type: Date, index: { expireAfterSeconds: 0 } } }));

const plain = d => { if (!d) return null; const { _id, __v, createdAt, updatedAt, ...r } = d; return { id: String(_id), ...r }; };

export async function connect(uri) {
  const named = /^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(uri);   // no name in the address? use "portfolio"
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, ...(!named && { dbName: 'portfolio' }) });
  await Promise.all([Item.init(), Admin.init(), Session.init(), Tries.init()]);
  if (!await Settings.exists({ _id: 'site' })) {   // first start: fill in the current website
    if (!await Item.exists({})) await Item.insertMany(Object.entries(seed.items).flatMap(([section, list]) => list.map((x, order) => ({ ...x, section, order }))));
    await Settings.create({ _id: 'site', ...seed.settings });
  }
  return store;
}

export const store = {
  items: async () => (await Item.find().sort({ order: 1, createdAt: 1 }).lean()).map(plain),
  item: async id => mongoose.isValidObjectId(id) ? plain(await Item.findById(id).lean()) : null,
  addItem: async d => {
    const last = await Item.findOne({ section: d.section }).sort({ order: -1 }).lean();
    return plain((await Item.create({ ...d, order: last ? last.order + 1 : 0 })).toObject());
  },
  saveItem: async (id, d) => plain(await Item.findByIdAndUpdate(id, { $set: d }, { returnDocument: 'after', runValidators: true }).lean()),
  removeItem: id => Item.deleteOne({ _id: id }),
  order: (section, ids) => Item.bulkWrite(ids.map((id, order) => ({ updateOne: { filter: { _id: id, section }, update: { $set: { order } } } }))),
  settings: async () => plain(await Settings.findById('site').lean()),
  saveSettings: async d => plain(await Settings.findByIdAndUpdate('site', { $set: d }, { returnDocument: 'after', runValidators: true }).lean()),
  admin: () => Admin.findById('admin').lean(),
  createAdmin: async d => { await Admin.create({ _id: 'admin', ...d }); },          // fails if one already exists
  saveAdmin: d => Admin.updateOne({ _id: 'admin' }, { $set: d }),
  addSession: (id, expires) => Session.create({ _id: id, expires }),
  session: id => Session.findOne({ _id: id, expires: { $gt: new Date() } }).lean(),
  removeSession: id => Session.deleteOne({ _id: id }),
  clearSessions: () => Session.deleteMany({}),
  // Failed sign-ins are counted here, because online several copies of the server can run at once.
  addTry: async (id, ms) => {
    const now = new Date(), live = { $gt: ['$expires', now] };
    return Tries.collection.findOneAndUpdate({ _id: id }, [{ $set: { hits: { $cond: [live, { $add: ['$hits', 1] }, 1] }, expires: { $cond: [live, '$expires', new Date(+now + ms)] } } }], { upsert: true, returnDocument: 'after' });
  },
  removeTry: id => Tries.updateOne({ _id: id, hits: { $gt: 0 } }, { $inc: { hits: -1 } }),
  clearTries: id => Tries.deleteOne({ _id: id }),
};
