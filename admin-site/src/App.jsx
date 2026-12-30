import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import Editor, { SECTIONS } from './Editor.jsx';
import Details from './Details.jsx';

export default function App() {
  const [me, setMe] = useState(null), [error, setError] = useState('');
  const look = useCallback(() => { setError(''); api('/me').then(setMe).catch(e => setError(e.message)); }, []);
  useEffect(() => { look(); addEventListener('signed-out', look); return () => removeEventListener('signed-out', look); }, [look]);
  if (!me) return <main className="gate">{error ? <div className="card"><p className="error">{error}</p><button className="btn" onClick={look}>Try again</button></div> : <p role="status">Loading</p>}</main>;
  return me.signedIn ? <Desk onOut={look} /> : <Gate me={me} onIn={look} />;
}

function Gate({ me, onIn }) {
  const [p, setP] = useState(''), [again, setAgain] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setError('');
    if (me.setup && p !== again) return setError('The two passwords are not the same.');
    setBusy(true);
    try { await api(me.setup ? '/setup' : '/login', 'POST', { password: p }); onIn(); } catch (e) { setError(e.message); setBusy(false); }
  }
  return <main className="gate"><form className="card" onSubmit={go}>
    <h1><small>Kunal’s</small>ADMIN</h1>
    {me.setup && !me.canSetup ? <p>No password has been created yet. Open the admin site on your own computer first to create one.</p> : <>
      {me.setup && <p>Welcome! Create the password you will use to sign in.</p>}
      <input type="text" autoComplete="username" value="admin" readOnly hidden />
      <label>Password<input type="password" autoFocus required minLength={me.setup ? 10 : 1} autoComplete={me.setup ? 'new-password' : 'current-password'} value={p} onChange={e => setP(e.target.value)} />{me.setup && <small>At least 10 characters.</small>}</label>
      {me.setup && <label>Same password again<input type="password" required autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn yellow" disabled={busy}>{me.setup ? 'Create password' : 'Sign in'}</button></>}
  </form></main>;
}

function Desk({ onOut }) {
  const [data, setData] = useState(null), [tab, setTab] = useState('videos'), [edit, setEdit] = useState(null), [msg, setMsg] = useState(null), timer = useRef(), dirty = useRef(false);
  const say = useCallback((text, bad) => { clearTimeout(timer.current); setMsg({ text, bad }); timer.current = setTimeout(() => setMsg(null), bad ? 9000 : 4000); }, []);
  const load = useCallback(() => api('/all').then(setData).catch(e => e.status !== 401 && say(e.message, true)), [say]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const stay = e => { if (dirty.current || edit) e.preventDefault(); }; addEventListener('beforeunload', stay); return () => removeEventListener('beforeunload', stay); }, [edit]);
  if (!data) return <main className="gate"><p role="status">{msg?.text || 'Loading'}</p></main>;
  const go = t => { if (t !== tab && (!dirty.current || confirm('Leave without saving your changes?'))) setTab(t); };
  const act = async (fn, done) => { try { const r = await fn(); await load(); if (done) say(done); return r; } catch (e) { await load(); if (e.status !== 401) say(e.message, true); } };
  return <>
    <header className="top"><b>Kunal</b><nav><button aria-current={tab === 'videos'} onClick={() => go('videos')}>Videos</button><button aria-current={tab === 'details'} onClick={() => go('details')}>Site details</button></nav>
      <button className="btn small" onClick={() => (!dirty.current || confirm('Leave without saving your changes?')) && api('/logout', 'POST').then(onOut).catch(e => say(e.message, true))}>Sign out</button></header>
    <main className="desk">
      <Cloud data={data} load={load} say={say} />
      {tab === 'videos' ? Object.entries(SECTIONS).map(([k, name]) => <Section key={k} name={name} items={data.items.filter(x => x.section === k)} onAdd={() => setEdit({ section: k })} onEdit={x => setEdit({ section: k, item: x })}
        onShow={x => act(() => api('/items/' + x.id, 'PUT', { visible: !x.visible }), x.visible ? `“${x.title}” is hidden.` : `“${x.title}” is on the website.`)}
        onDelete={x => confirm(`Delete “${x.title}”? Its files on Cloudinary are deleted too, unless another video uses them. This cannot be undone.`) && act(() => api('/items/' + x.id, 'DELETE')).then(r => r && (r.leftOnCloud ? say('Deleted from the website, but some files are still on Cloudinary. Remove them there.', true) : say('Deleted.')))}
        onOrder={ids => { setData(d => ({ ...d, items: [...d.items.filter(x => x.section !== k), ...ids.map(i => d.items.find(x => x.id === i))] })); act(() => api('/order', 'PUT', { section: k, ids })); }} />)
        : <Details key={JSON.stringify(data.settings)} data={data} onSaved={load} say={say} onDirty={d => { dirty.current = d; }} />}
    </main>
    {edit && <Editor {...edit} cloud={data.cloud} maxMB={data.maxMB} onClose={() => setEdit(null)} onSaved={async () => { setEdit(null); await load(); say(edit.item ? 'Changes saved.' : 'Video added.'); }} />}
    <div className={'toast' + (msg ? ' on' : '') + (msg?.bad ? ' bad' : '')} role="status">{msg?.text}</div>
  </>;
}

function Cloud({ data, load, say }) {
  const [move, setMove] = useState(data.move);
  useEffect(() => {
    if (!move.running) return;
    const t = setInterval(() => api('/move').then(m => { setMove(m); if (!m.running) { load(); m.error ? say('Stopped: ' + m.error, true) : say('All videos are on Cloudinary now.'); } }).catch(() => {}), 1500);
    return () => clearInterval(t);
  }, [move.running]);
  if (data.practice) return <div className="notice"><p><b>Practice mode.</b> Try anything you like. Changes and your password are forgotten when the server stops, and uploads are off. SETUP.md shows how to connect your accounts.</p></div>;
  if (!data.cloud) return <div className="notice"><p><b>Cloudinary is not connected yet.</b> You can edit titles, order and details, but not upload. SETUP.md, step 2, shows how.</p></div>;
  if (!data.localLeft && !move.running) return null;
  return <div className="notice"><p>{move.running ? <><b>Moving files to Cloudinary: {move.done} of {move.total}.</b> Keep the server running.</> : <><b>{data.localLeft} files are only on this computer.</b> Move them to Cloudinary before the website goes online.</>}</p>
    {move.running ? <progress max={move.total} value={move.done} /> : <button className="btn" onClick={() => api('/move', 'POST').then(setMove).catch(e => say(e.message, true))}>Move to Cloudinary</button>}</div>;
}

function Section({ name, items, onAdd, onEdit, onShow, onDelete, onOrder }) {
  const move = (i, d) => { const ids = items.map(x => x.id);[ids[i], ids[i + d]] = [ids[i + d], ids[i]]; onOrder(ids); };
  return <section className="panel"><div className="head"><h2>{name}</h2><button className="btn yellow" onClick={onAdd} aria-label={'Add a video to ' + name}>Add video</button></div>
    {items.length ? <ul>{items.map((x, i) => {
      const pic = x.cover?.src || (x.before && x.after ? x.after.poster : x.full?.poster) || (x.youtube && `https://i.ytimg.com/vi/${x.youtube}/hqdefault.jpg`);
      return <li key={x.id} className={x.visible ? '' : 'off'}>
        <div className="move"><button aria-label={`Move ${x.title} up`} disabled={!i} onClick={() => move(i, -1)}><svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7" /></svg></button><button aria-label={`Move ${x.title} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7" /></svg></button></div>
        <div className="thumb">{pic && <img src={pic} alt="" loading="lazy" />}</div>
        <div className="what"><b>{x.title}</b><span>{!x.showable ? 'No video yet, so visitors cannot see it' : [x.youtube && !(x.before && x.after) ? 'YouTube' : x.before && x.after ? 'Before and after' : 'Finished video', !x.visible && 'Hidden'].filter(Boolean).join(', ')}</span></div>
        <div className="row"><button className="btn small" onClick={() => onEdit(x)} aria-label={'Edit ' + x.title}>Edit</button><button className="btn small" onClick={() => onShow(x)} aria-label={(x.visible ? 'Hide ' : 'Show ') + x.title}>{x.visible ? 'Hide' : 'Show'}</button><button className="btn small red" onClick={() => onDelete(x)} aria-label={'Delete ' + x.title}>Delete</button></div>
      </li>;
    })}</ul> : <p className="note">No videos here yet.</p>}
  </section>;
}
