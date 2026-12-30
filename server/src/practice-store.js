// Practice mode: used when MongoDB is not connected. Changes are forgotten when the server stops.
import { items as seedItems, settings as seedSettings } from './seed.js';
import { MEDIA } from './store.js';

export function memoryStore() {
  let n = 0, admin = null; const id = () => (++n).toString(16).padStart(24, '0'), copy = x => x && structuredClone(x), sessions = new Map();
  const blank = Object.fromEntries(MEDIA.map(k => [k, null]));
  let items = Object.entries(seedItems).flatMap(([section, l]) => l.map((x, order) => ({ id: id(), visible: true, youtube: '', ...blank, ...x, section, order }))), settings = { id: 'site', ...seedSettings };
  return {
    items: async () => copy([...items].sort((a, b) => a.order - b.order)), item: async i => copy(items.find(x => x.id === i)) || null,
    addItem: async d => { const x = { id: id(), ...blank, ...d, order: 1 + Math.max(-1, ...items.filter(x => x.section === d.section).map(x => x.order)) }; items.push(x); return copy(x); },
    saveItem: async (i, d) => { const x = items.find(x => x.id === i); if (x) Object.assign(x, copy(d)); return copy(x) || null; },
    removeItem: async i => { items = items.filter(x => x.id !== i); }, order: async (s, ids) => ids.forEach((i, o) => { items.find(x => x.id === i).order = o; }),
    settings: async () => copy(settings), saveSettings: async d => copy(Object.assign(settings, copy(d))),
    admin: async () => admin, createAdmin: async d => { if (admin) throw new Error('exists'); admin = d; }, saveAdmin: async d => { Object.assign(admin, d); },
    addSession: async (i, e) => sessions.set(i, e), session: async i => sessions.get(i) > new Date() ? { _id: i } : null, removeSession: async i => sessions.delete(i), clearSessions: async () => sessions.clear(),
  };
}
