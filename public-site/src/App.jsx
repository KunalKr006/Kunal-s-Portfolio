import { useCallback, useEffect, useRef, useState } from 'react';
import Player from './Player.jsx';
import { Row, stopAll } from './Cards.jsx';

const MENU = [['bio', 'river1', 'Bio'], ['reels', 'bike2', 'Reels'], ['long', 'lup1', 'Long form'], ['contact', 'aarti_reel', 'Contact']];
// Starts a new email. Phones open their mail app; computers open Gmail, since many have no mail app set up.
const SUBJECT = encodeURIComponent('Video project');
const mailLink = to => matchMedia('(pointer: coarse)').matches ? `mailto:${to}?subject=${SUBJECT}` : `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${SUBJECT}`;
const newTab = url => url.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {};
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const Bio = ({ text }) => text.split(/\n\s*\n/).filter(Boolean).map((p, i) => <p key={i}>{p.split(/\*\*(.+?)\*\*/g).map((t, j) => j % 2 ? <b key={j}>{t}</b> : t)}</p>);

function Timeline() {
  const [x, setX] = useState(0), first = useRef(null);
  const to = e => setX(e.currentTarget.offsetLeft - first.current.offsetLeft);
  return <nav className="tl" aria-label="Sections"><div className="tr">{MENU.map(([id, img, name], i) => <a key={id} ref={i ? null : first} href={'#' + id} onPointerEnter={to} onFocus={to} onClick={to}><img src={`/img/${img}.jpg`} alt="" /><span>{name}</span></a>)}</div><div className="p" style={{ transform: `translateX(${x}px)` }} /></nav>;
}

export default function App() {
  const [data, setData] = useState(null), [failed, setFailed] = useState(false), [play, setPlay] = useState(null);
  const load = useCallback(() => { setFailed(false); fetch('/api/site').then(r => r.ok ? r.json() : Promise.reject()).then(setData).catch(() => setFailed(true)); }, []);
  useEffect(load, [load]);
  // Links like /#contact: the page is drawn after loading, so jump there now.
  useEffect(() => { if (data && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [data]);
  // Parts of the page glide in the first time they are scrolled into view.
  useEffect(() => {
    if (!data) return;
    const o = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.dataset.seen = ''; o.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    document.querySelectorAll('[data-in]').forEach(e => o.observe(e));
    return () => o.disconnect();
  }, [data]);
  if (!data) return <div className="state" role="status">{failed ? <><span>The page could not load.</span><button className="btn" onClick={load}>Try again</button></> : 'Loading'}</div>;

  const { settings: s, sections: v } = data, open = p => { stopAll(); setPlay(p); };
  const reel = s.showreel && (() => open({ title: 'Showreel', wide: true, video: s.showreel, poster: s.showreelCover?.src || s.showreel.poster }));
  const contact = [s.whatsapp && ['WhatsApp', 'https://wa.me/' + s.whatsapp], s.instagram && ['Instagram', `https://www.instagram.com/${s.instagram}/`], s.email && [s.email, mailLink(s.email)]].filter(Boolean);
  const write = s.email ? mailLink(s.email) : contact[0]?.[1] || '#contact';
  return <>
    <div className="scrub" aria-hidden="true" />
    <header><b>Kunal</b><nav><a href="#bio">Bio</a><a href="#work">Work</a><a className="btn y" href={write} {...newTab(write)}>Message me</a></nav></header>
    <section className="hero"><div className="disc" /><h1>KUNAL</h1><img className="me" src="/img/p_wave.webp" alt="Kunal's animated character waving" /><p className="thin l">{s.heroLine}</p>
      {reel && <button className="btn r showreel" onClick={reel}><i />Play showreel{s.showreel.duration ? ', ' + clock(s.showreel.duration) : ''}</button>}</section>
    <Timeline />
    <section className="about" id="bio"><img className="pic" data-in src="/img/p_present.webp" alt="Kunal's animated character" /><div className="txt" data-in><h2><small>Hello, I’m</small>KUNAL</h2><Bio text={s.bio || ''} /></div></section>
    <section className="work" id="work"><h2 data-in><small>Here are some of</small><span className="hl">MY WORKS</span></h2>
      <div className="kind" id="reels" data-in><h3>Reels</h3><p>The same shot, before and after my edit.</p></div>
      <Row title="UGC promos" items={v.ugc} soon="Promos coming soon" onPlay={open} />
      <Row title="Cinematic" items={v.cinematic} soon="Cinematic reels coming soon" onPlay={open} />
      <div className="kind" id="long" data-in><h3>Long form</h3></div>
      <Row wide title="YouTube vlogs" items={v.vlogs} soon="Vlogs coming soon" onPlay={open} />
      <Row wide title="Educational" items={v.educational} soon="Educational videos coming soon" onPlay={open} />
    </section>
    <section className="talk" id="talk"><div className="txt" data-in><h2><small>If you think I’m the best fit,</small><span className="hl">LET’S TALK</span></h2><p>Send me your idea or your raw footage, and we’ll plan your video together.</p></div><img className="pic" data-in src="/img/p_thumb.webp" alt="Kunal's animated character giving a thumbs up" /></section>
    <section className="end" id="contact"><h2 data-in><small>Let’s make</small>YOUR VIDEO</h2>{reel && <button className="play showreel" aria-label="Play showreel" onClick={reel} />}
      <div className="lk" data-in>{contact.map(([name, url], i) => <a key={name} className={'btn' + (i ? ' w' : '')} href={url} {...newTab(url)}>{name}</a>)}</div><footer>Kunal, video editor</footer></section>
    <Player play={play} onClose={() => setPlay(null)} />
  </>;
}
