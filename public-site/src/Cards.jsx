import { useEffect, useRef, useState } from 'react';
import { fallBack } from './Player.jsx';

const posterOf = (cover, video) => cover?.src || video?.poster || undefined;
let stopCurrent = null;                       // only one before-and-after plays at a time
export const stopAll = () => stopCurrent?.();

function Pair({ item }) {
  const before = useRef(null), after = useRef(null), [on, setOn] = useState(false);
  const stop = useRef(() => { before.current?.pause(); after.current?.pause(); setOn(false); stopCurrent = null; }).current;
  useEffect(() => () => { if (stopCurrent === stop) stopCurrent = null; }, [stop]);
  const toggle = () => {
    if (on) return stop();
    stopAll(); stopCurrent = stop; setOn(true);
    const a = after.current, b = before.current;
    if (a.ended || b.ended) a.currentTime = 0;
    b.currentTime = a.currentTime; b.play().catch(() => {}); a.play().catch(() => {});
  };
  const sync = () => { const a = after.current, b = before.current; if (!a.paused && Math.abs(a.currentTime - b.currentTime) > .1) b.currentTime = a.currentTime; };
  const resume = () => { if (stopCurrent !== stop) return; before.current.currentTime = after.current.currentTime; before.current.play().catch(() => {}); };
  const ended = () => { stop(); after.current.load(); before.current.load(); };
  return (
    <div className={'pair' + (on ? ' on' : '')}>
      <figure><video ref={before} src={item.before.src} poster={posterOf(item.beforeCover, item.before)} preload="none" playsInline muted aria-label={`${item.title}, before the edit`} onError={e => fallBack(e, item.before)} /><figcaption>Before</figcaption></figure>
      <figure className="af"><video ref={after} src={item.after.src} poster={posterOf(item.cover, item.after)} preload="none" playsInline aria-label={`${item.title}, after the edit`} onTimeUpdate={sync} onWaiting={() => before.current.pause()} onPlaying={resume} onEnded={ended} onError={e => fallBack(e, item.after)} /><figcaption>After</figcaption></figure>
      <button className="go" onClick={toggle} aria-label={on ? `Pause ${item.title}` : `Play ${item.title}, before and after`} />
    </div>
  );
}

export function ReelCard({ item, onPlay }) {
  const paired = item.before && item.after, main = item.full || item.after, cover = posterOf(item.cover, paired ? item.after : main);
  const open = () => onPlay(item.youtube && !main ? { title: item.title, youtube: item.youtube } : { title: item.title, video: main, poster: cover });
  if (paired) return <article><Pair item={item} /><div className="foot"><h5>{item.title}</h5>{item.full && <button className="full" onClick={open} aria-label={'Watch full reel: ' + item.title}>Watch full reel</button>}</div></article>;
  return (
    <article className="single"><div className="pair one">
      <figure className="af">{item.youtube && !main ? <YtImage id={item.youtube} own={item.cover} /> : <img src={cover} alt={item.title + ' reel'} loading="lazy" />}</figure>
      <button className="go" onClick={open} aria-label={'Play ' + item.title} /></div>
      <div className="foot"><h5>{item.title}</h5></div></article>
  );
}

function YtImage({ id, own }) {
  const [small, setSmall] = useState(false);
  return <img src={own?.src || `https://i.ytimg.com/vi/${id}/${small ? 'hqdefault' : 'maxresdefault'}.jpg`} alt="" loading="lazy" onError={() => setSmall(true)} />;
}
export function WideCard({ item, onPlay }) {
  const video = item.full || item.after, cover = posterOf(item.cover, video);
  const open = () => onPlay(item.youtube ? { title: item.title, wide: true, youtube: item.youtube } : { title: item.title, wide: true, video, poster: cover });
  return <article><button className="yt" onClick={open} aria-label={'Play ' + item.title}>{item.youtube ? <YtImage id={item.youtube} own={item.cover} /> : <img src={cover} alt="" loading="lazy" />}<i className="go" /></button><h5>{item.title}</h5></article>;
}

export function Row({ title, items, wide, soon, onPlay }) {
  const row = useRef(null), [at, setAt] = useState({ fits: true, start: true, end: true });
  useEffect(() => {
    const r = row.current, look = () => { const max = r.scrollWidth - r.clientWidth; setAt({ fits: max < 8, start: r.scrollLeft < 8, end: r.scrollLeft > max - 8 }); };
    look(); r.addEventListener('scroll', look, { passive: true });
    const o = new ResizeObserver(look); o.observe(r);
    return () => { r.removeEventListener('scroll', look); o.disconnect(); };
  }, [items]);
  const go = d => {
    const r = row.current, [a, b] = r.children;
    r.scrollBy({ left: d * (b ? b.offsetLeft - a.offsetLeft : r.clientWidth), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const Card = wide ? WideCard : ReelCard;
  return (
    <div className="set">
      <div className="bar" data-in><h4>{title}</h4>
        <div className="ar" hidden={at.fits}>
          <button aria-label={'Previous ' + title} disabled={at.start} onClick={() => go(-1)}><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
          <button aria-label={'Next ' + title} disabled={at.end} onClick={() => go(1)}><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg></button>
        </div></div>
      <div className={'reel' + (wide ? ' wide' : '')} ref={row} data-in tabIndex={0} role="region" aria-label={title}>
        {items.length ? items.map(x => <Card key={x.id} item={x} onPlay={onPlay} />) : <article><div className="yt soon"><span>{soon}</span></div></article>}
      </div>
    </div>
  );
}
