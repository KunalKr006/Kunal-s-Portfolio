export async function api(path, method = 'GET', body) {
  let r;
  try { r = await fetch('/api' + path, { method, ...(method !== 'GET' && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }) }); }
  catch { throw new Error('The server is not answering. Check that it is running.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Something went wrong.'); e.status = r.status; if (r.status === 401 && path !== '/login') dispatchEvent(new Event('signed-out')); throw e; }
  return d;
}

const CHUNK = 10 * 1024 * 1024;
/** Sends a file straight to Cloudinary in 10 MB pieces. Returns what the server needs to accept it. */
export async function upload(file, type, onProgress, signal) {
  const { url, fields, web } = await api('/sign', 'POST', { type, bytes: file.size }), id = crypto.randomUUID();
  let last;
  for (let at = 0; at < file.size; at += CHUNK) {
    const end = Math.min(at + CHUNK, file.size);
    for (let tries = 0; ; tries++) {
      try { last = await send(file.slice(at, end), at, end); break; }
      catch (e) { if (signal.aborted || !e.retry || tries >= 2) throw e; await new Promise(r => setTimeout(r, 1500 * (tries + 1))); }
    }
  }
  return { upload: last, web };

  function send(part, at, end) {
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest(), form = new FormData(), stop = () => x.abort();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      form.append('file', part, file.name);
      x.open('POST', url);
      if (file.size > CHUNK) { x.setRequestHeader('X-Unique-Upload-Id', id); x.setRequestHeader('Content-Range', `bytes ${at}-${end - 1}/${file.size}`); }
      x.upload.onprogress = e => e.lengthComputable && onProgress(Math.min(99, Math.round((at + (end - at) * e.loaded / e.total) / file.size * 100)));
      const fail = (m, retry) => { signal.removeEventListener('abort', stop); no(Object.assign(new Error(m), { retry })); };
      x.onload = () => {
        let d = {}; try { d = JSON.parse(x.responseText); } catch { /* handled below */ }
        if (x.status >= 200 && x.status < 300) { signal.removeEventListener('abort', stop); ok(d); }
        else fail(d.error?.message ? 'Cloudinary said: ' + d.error.message : 'The upload failed. Please try again.', x.status >= 500);
      };
      x.onerror = () => fail('The internet connection dropped. Please try again.', true);
      x.onabort = () => fail('Upload stopped.', false);
      signal.addEventListener('abort', stop); if (signal.aborted) return stop();
      x.send(form);
    });
  }
}
