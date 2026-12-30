import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import FileSlot, { discard } from './FileSlot.jsx';

const KEYS = ['heroLine', 'bio', 'email', 'whatsapp', 'instagram'];
export default function Details({ data, onSaved, say, onDirty }) {
  const s = data.settings, start = Object.fromEntries(KEYS.map(k => [k, s[k] || '']));
  const [f, setF] = useState(start), [files, setFiles] = useState({}), [moment, setMoment] = useState(), [busy, setBusy] = useState(0), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const dirty = KEYS.some(k => f[k] !== start[k]) || Object.keys(files).length > 0 || moment !== undefined || busy > 0;
  const pending = useRef(files); pending.current = files;
  useEffect(() => { onDirty(dirty); }, [dirty]);
  useEffect(() => () => { onDirty(false); discard(Object.values(pending.current).filter(Boolean).map(x => x.upload)); }, []);
  const put = k => v => setFiles(o => { const n = { ...o }; if (v === undefined) delete n[k]; else n[k] = v; return n; });
  async function save(e) {
    e.preventDefault(); setError(''); setSaving(true);
    const out = { ...files };
    if (out.showreelCover === undefined && s.showreelCover && (out.showreel || moment !== undefined)) out.showreelCover = null;
    try { await api('/settings', 'PUT', { ...f, files: out, coverAt: moment === undefined ? {} : { showreel: moment } }); pending.current = {}; await onSaved(); say('Site details saved.'); }
    catch (e) { setError(e.message); setSaving(false); }
  }
  const common = { cloud: data.cloud, maxMB: data.maxMB, onBusy: d => setBusy(n => n + d) };
  return <>
    <form className="panel" onSubmit={save}>
      <h2>Site details</h2>
      <div className="fields">
        <label className="wide">Line under your name<input value={f.heroLine} onChange={set('heroLine')} maxLength={120} /></label>
        <label className="wide">Bio<textarea rows="9" value={f.bio} onChange={set('bio')} maxLength={3000} /><small>Leave an empty line between paragraphs. Put ** around words to highlight them, like **CapCut**.</small></label>
        <label>Email<input type="email" value={f.email} onChange={set('email')} /></label>
        <label>WhatsApp number<input value={f.whatsapp} onChange={set('whatsapp')} placeholder="With country code" inputMode="tel" /></label>
        <label>Instagram username<input value={f.instagram} onChange={set('instagram')} /></label>
      </div>
      <p className="note">Empty contact boxes are not shown on the website.</p>
      <div className="slots">
        <FileSlot label="Showreel" {...common} now={s.showreel} value={files.showreel} info={{ local: s.showreel?.src.startsWith('/media/') }} onChange={v => { put('showreel')(v); setMoment(undefined); }} onMoment={setMoment} moment={moment} />
        <FileSlot label="Showreel cover" hint="Optional" type="image" {...common} now={s.showreelCover} value={files.showreelCover} info={{ local: s.showreelCover?.src.startsWith('/media/') }} onChange={put('showreelCover')} />
      </div>
      <footer>{error && <p className="error" role="alert">{error}</p>}<button className="btn yellow" disabled={!dirty || busy > 0 || saving}>{saving ? 'Saving' : 'Save details'}</button></footer>
    </form>
    <Password say={say} />
  </>;
}
function Password({ say }) {
  const [current, setCurrent] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState('');
  async function save(e) { e.preventDefault(); setError(''); try { await api('/password', 'POST', { current, password }); setCurrent(''); setPassword(''); say('Password changed. Other devices are signed out.'); } catch (e) { setError(e.message); } }
  return <form className="panel" onSubmit={save}><h2>Change password</h2><div className="fields">
    <input type="text" autoComplete="username" value="admin" readOnly hidden />
    <label>Current password<input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} required /></label>
    <label>New password<input type="password" autoComplete="new-password" minLength={10} value={password} onChange={e => setPassword(e.target.value)} required /></label></div>
    <footer>{error && <p className="error" role="alert">{error}</p>}<button className="btn">Change password</button></footer></form>;
}
