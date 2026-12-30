import { useEffect, useRef, useState } from 'react';
import { api, upload } from './api.js';

const mb = n => n > 1e6 ? Math.round(n / 1048576) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
export const discard = list => list.length && api('/discard', 'POST', { uploads: list }).catch(() => {});

/** One file: shows what is there now, uploads a new one, or takes it away.
 *  value: undefined = unchanged, null = removed, { upload, web } = new file */
export default function FileSlot({ label, hint, type = 'video', now, info, value, onChange, onBusy, cloud, maxMB, onMoment, moment }) {
  const [state, setState] = useState(null), [error, setError] = useState(''), [local, setLocal] = useState(''), stop = useRef(null), video = useRef(null), input = useRef(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);

  async function pick(e) {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const cap = type === 'video' ? maxMB : 10;
    setError('');
    if (!file.type.startsWith(type + '/')) return setError(type === 'video' ? 'Please choose a video file.' : 'Please choose a picture.');
    if (file.size > cap * 1048576) return setError(`This file is ${mb(file.size)}. The limit is ${cap} MB.${type === 'video' ? ' Export it at 1080p with a lower bitrate and try again.' : ''}`);
    const c = new AbortController(); stop.current = c; setState(0); onBusy(1);
    try {
      const done = await upload(file, type, setState, c.signal);
      if (c.signal.aborted) return void discard([done.upload]);
      if (value) discard([value.upload]);
      setLocal(URL.createObjectURL(file)); onChange(done);
    } catch (e) { if (!c.signal.aborted) setError(e.message); }
    finally { setState(null); onBusy(-1); }
  }
  function remove() { if (value) discard([value.upload]); setLocal(''); setError(''); onChange(value ? undefined : null); }

  const shown = value ? local : value === null ? '' : now?.src, busy = state !== null;
  return (
    <div className={'slot ' + type}>
      <div className="slot-head"><b>{label}</b>{hint && <span>{hint}</span>}</div>
      {shown ? (type === 'video' ? <video ref={video} src={shown} poster={(!value && now.poster) || undefined} controls preload="metadata" playsInline /> : <img src={shown} alt="" />) : <div className="none">{value === null ? 'Will be removed when you save' : 'Nothing here yet'}</div>}
      {busy && <div className="progress" role="status"><progress max="100" value={state} /><span>{state < 99 ? `Uploading ${state}%` : 'Finishing'}</span></div>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        {busy ? <button type="button" className="btn small" onClick={() => stop.current.abort()}>Stop upload</button> : <>
          <button type="button" className="btn small yellow" disabled={!cloud} onClick={() => input.current.click()}>{shown ? 'Replace' : 'Upload'}</button>
          {(shown || value === null) && <button type="button" className="btn small" onClick={value === null ? () => onChange(undefined) : remove}>{value ? 'Undo' : value === null ? 'Keep it' : 'Remove'}</button>}
          {onMoment && shown && (value || !info?.local) && <button type="button" className="btn small" onClick={() => onMoment(video.current.currentTime)}>Use this moment as cover</button>}</>}
        <input ref={input} type="file" accept={type + '/*'} onChange={pick} hidden aria-label={label} />
      </div>
      {moment !== undefined && <p className="note">Cover picture: {moment.toFixed(1)} seconds in.</p>}
      {!value && info?.local && value !== null && <p className="note">Saved on this computer only.</p>}
    </div>
  );
}
