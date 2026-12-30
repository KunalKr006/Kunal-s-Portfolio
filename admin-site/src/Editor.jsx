import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import FileSlot, { discard } from './FileSlot.jsx';

export const SECTIONS = { ugc: 'UGC promos', cinematic: 'Cinematic', vlogs: 'YouTube vlogs', educational: 'Educational' };
const isReel = s => s === 'ugc' || s === 'cinematic';

export default function Editor({ item, section, cloud, maxMB, onClose, onSaved }) {
  const box = useRef(null), [f, setF] = useState({ section, title: item?.title || '', youtube: item?.youtube ? 'https://youtu.be/' + item.youtube : '', visible: item?.visible ?? true });
  const [files, setFiles] = useState({}), [moment, setMoment] = useState(), [busy, setBusy] = useState(0), [saving, setSaving] = useState(false), [error, setError] = useState('');
  useEffect(() => { box.current.showModal(); }, []);
  const set = k => e => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const put = k => v => setFiles(o => { setError(''); const n = { ...o }; if (v === undefined) delete n[k]; else n[k] = v; return n; });
  const has = k => files[k] === undefined ? !!item?.[k] : !!files[k];
  const pair = has('before') && has('after'), main = pair ? 'after' : has('full') ? 'full' : 'after', reel = isReel(f.section);
  const dirty = Object.keys(files).length > 0 || moment !== undefined || f.title !== (item?.title || '') || f.visible !== (item?.visible ?? true) || f.section !== section || f.youtube !== (item?.youtube ? 'https://youtu.be/' + item.youtube : '');

  function leave(e) {
    e?.preventDefault();
    if (saving) return;
    if ((dirty || busy) && !confirm('Close without saving your changes?')) return;
    discard(Object.values(files).filter(Boolean).map(x => x.upload)); onClose();
  }
  async function save(e) {
    e.preventDefault(); setError('');
    if (!f.youtube.trim() && !has('full') && !pair) return setError(reel ? 'Add the finished reel, or both a Before and an After clip.' : 'Add a YouTube link or a video file.');
    const out = { ...files };
    // A new video, or a new moment, makes the old cover picture wrong.
    if (out.cover === undefined && item?.cover && (out[main] || moment !== undefined)) out.cover = null;
    if (item?.beforeCover && (out.before !== undefined || moment !== undefined)) out.beforeCover = null;
    const coverAt = moment === undefined ? {} : pair ? { before: moment, after: moment } : { [main]: moment };
    setSaving(true);
    try { const x = await api(item ? '/items/' + item.id : '/items', item ? 'PUT' : 'POST', { ...f, files: out, coverAt }); onSaved(x); }
    catch (e) { setError(e.message); setSaving(false); }
  }
  const slot = (k, label, hint, type) => <FileSlot key={k} {...{ label, hint, type, cloud, maxMB }} now={item?.[k]} info={item?.files[k]} value={files[k]} onChange={v => { put(k)(v); if (k === main) setMoment(undefined); }} onBusy={d => setBusy(n => n + d)}
    {...(k === main && type !== 'image' && { onMoment: setMoment, moment })} />;
  return (
    <dialog ref={box} className="editor" aria-labelledby="ed" onCancel={leave}>
      <form onSubmit={save}>
        <header><h2 id="ed">{item ? 'Edit video' : 'Add a video'}</h2><button type="button" className="btn small" onClick={leave}>Close</button></header>
        <div className="fields">
          <label>Title<input value={f.title} onChange={set('title')} maxLength={120} required autoFocus={!item} /></label>
          <label>Where it goes<select value={f.section} onChange={set('section')}>{Object.entries(SECTIONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {(!reel || f.youtube) && <label className="wide">YouTube link<input value={f.youtube} onChange={set('youtube')} placeholder="https://youtu.be/..." inputMode="url" /></label>}
          <label className="check wide"><input type="checkbox" checked={f.visible} onChange={set('visible')} />Show on the website</label>
        </div>
        {!cloud && <p className="tip">Uploading is off until Cloudinary is connected. SETUP.md, step 2, shows how.</p>}
        <div className="slots">
          {reel ? <>{slot('full', 'Finished reel', 'The full video')}{slot('before', 'Before clip', 'Raw, short')}{slot('after', 'After clip', 'Same moment, edited')}</> : slot('full', 'Video file', 'Only if it is not on YouTube')}
          {slot('cover', 'Cover picture', 'Optional', 'image')}
        </div>
        {reel && <p className="note">Before and After play together, so both clips must start at the same moment and be the same length.</p>}
        <footer>{error && <p className="error" role="alert">{error}</p>}<button className="btn yellow" disabled={busy > 0 || saving}>{saving ? 'Saving' : busy ? 'Waiting for upload' : 'Save'}</button></footer>
      </form>
    </dialog>
  );
}
