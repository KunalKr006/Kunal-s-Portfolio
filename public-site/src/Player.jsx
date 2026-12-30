import { useEffect, useRef } from 'react';

/** Full-screen player. `play` is { title, wide, youtube } or { title, wide, video, poster }. */
export default function Player({ play, onClose }) {
  const box = useRef(null);
  useEffect(() => { if (play) box.current.showModal(); else if (box.current.open) box.current.close(); }, [play]);
  return (
    <dialog id="player" ref={box} aria-label="Video player" onClose={onClose} onClick={e => e.target === box.current && box.current.close()}>
      <div className="top"><span className="name">{play?.title}</span>
        <button className="close" aria-label="Close video" onClick={() => box.current.close()}><svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4L4 20" /></svg></button></div>
      <div className={'stage ' + (play?.wide ? 'land' : 'port')}>
        {play && (play.youtube
          ? <iframe src={`https://www.youtube-nocookie.com/embed/${play.youtube}?autoplay=1&rel=0`} title={play.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          : <video key={play.video.src} src={play.video.src} poster={play.poster || undefined} controls autoPlay playsInline onError={e => fallBack(e, play.video)} />)}
      </div>
    </dialog>
  );
}
/** Cloudinary may still be making the lighter copy, so use the original until it is ready. */
export function fallBack(e, v) {
  const el = e.currentTarget;
  if (v.original && v.original !== v.src && el.src !== v.original) { el.src = v.original; el.play().catch(() => {}); }
}
