import React, { useState } from 'react';
import { Modal } from './Screens';

const TILES = [
  { id: 'ai', icon: '🤖', title: 'Play with computer', sub: 'Solo against 1–3 bots', tone: 'teal', wide: true },
  { id: 'online', icon: '🌐', title: 'Online multiplayer', sub: 'Match with real players', tone: 'pink', wide: true },
  { id: 'private', icon: '🔑', title: 'Private room', sub: 'Create or join with a code', tone: 'gold' },
  { id: 'friends', icon: '👥', title: 'Play with friends', sub: 'Invite by link or WhatsApp', tone: 'violet' },
  { id: 'l2', icon: '2', title: '2 players', sub: 'Pass & play', tone: 'red' },
  { id: 'l3', icon: '3', title: '3 players', sub: 'Pass & play', tone: 'green' },
  { id: 'l4', icon: '4', title: '4 players', sub: 'Pass & play', tone: 'blue' },
];

export default function Home({ me, createRoom, joinRoom, quick, nav, toast }) {
  const [modal, setModal] = useState(null);
  const [code, setCode] = useState('');
  const pick = (id) => {
    if (id[0] === 'l') return createRoom({ mode: 'local', size: Number(id[1]) });
    setModal(id);
  };
  const pct = Math.min(100, Math.round(((me.xp - me.levelFloor) / (me.levelNext - me.levelFloor)) * 100));
  const Sizes = ({ onPick, from = 2, label = 'players' }) => (
    <div className="sizes">{[2, 3, 4].filter((n) => n >= from).map((n) => <button key={n} className="btn gold" onClick={() => onPick(n)}>{n} {label}</button>)}</div>
  );
  return (
    <div className="page home">
      <header className="profilebar">
        <button className="me" onClick={() => nav('profile')} aria-label="Open profile">
          <span className="av big">{iconOf(me.avatar)}</span>
          <span className="who"><b>{me.name}</b><span className="xp"><i style={{ width: pct + '%' }} /></span><small>Level {me.level}</small></span>
        </button>
        <button className="coins" onClick={() => nav('shop')} aria-label={`${me.coins} coins, open shop`}>🪙 {me.coins}</button>
      </header>

      <div className="hero">
        <svg viewBox="0 0 64 64" className="logo" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="13" fill="#ffb21e" transform="rotate(-8 32 32)" /><polygon points="32,13 37,26 51,27 40,36 43.5,50 32,42.5 20.5,50 24,36 13,27 27,26" fill="#d6246e" transform="rotate(-8 32 32)" /><circle cx="32" cy="32" r="4" fill="#fff" /></svg>
        <h1>Ludo India Star</h1>
        <p>Roll a six, cut a token, race home.</p>
      </div>

      <div className="tiles">
        {TILES.map((t) => (
          <button key={t.id} className={`tile ${t.tone} ${t.wide ? 'wide' : ''}`} onClick={() => pick(t.id)}>
            <span className="ti">{t.icon}</span><b>{t.title}</b><small>{t.sub}</small>
          </button>
        ))}
      </div>

      <nav className="dock" aria-label="More">
        <button onClick={() => nav('daily')}>{me.dailyReady && <i className="dot" />}🎁<span>Daily</span></button>
        <button onClick={() => nav('leaders')}>🏆<span>Leaders</span></button>
        <button onClick={() => nav('history')}>📜<span>History</span></button>
        <button onClick={() => nav('shop')}>🛍️<span>Shop</span></button>
        <button onClick={() => nav('settings')}>⚙️<span>Settings</span></button>
      </nav>

      {modal === 'ai' && <Modal title="Play with computer" onClose={() => setModal(null)}>
        <p className="muted">How many computer opponents?</p>
        <div className="sizes">{[1, 2, 3].map((n) => <button key={n} className="btn gold" onClick={() => { setModal(null); createRoom({ mode: 'ai', size: n + 1 }); }}>{n} bot{n > 1 ? 's' : ''}</button>)}</div>
      </Modal>}
      {modal === 'online' && <Modal title="Online multiplayer" onClose={() => setModal(null)}>
        <p className="muted">Pick a match size. We pair you with real players as soon as the table is full.</p>
        <Sizes onPick={(n) => { setModal(null); quick(n); }} />
      </Modal>}
      {(modal === 'private' || modal === 'friends') && <Modal title={modal === 'friends' ? 'Play with friends' : 'Private room'} onClose={() => setModal(null)}>
        <p className="muted">Create a room for up to…</p>
        <Sizes onPick={(n) => { setModal(null); createRoom({ mode: modal, size: n }); }} />
        <hr />
        <p className="muted">Have a code?</p>
        <form className="joinrow" onSubmit={(e) => { e.preventDefault(); if (code.trim().length < 4) return toast('Enter the 5-letter room code'); setModal(null); joinRoom(code); }}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))} placeholder="ABCDE" inputMode="text" autoCapitalize="characters" autoComplete="off" aria-label="Room code" />
          <button className="btn pink" type="submit">Join</button>
        </form>
      </Modal>}
    </div>
  );
}

export const ICONS = { av_lion: '🦁', av_smile: '😀', av_cool: '😎', av_tiger: '🐯', av_fox: '🦊', av_panda: '🐼', av_unicorn: '🦄', av_rocket: '🚀', av_dragon: '🐲', av_crown: '👑' };
export const iconOf = (id) => ICONS[id] || id || '🙂';
