import React, { useEffect, useState } from 'react';
import { call } from '../net';
import * as sfx from '../sound';
import { THEMES } from './Board';

const iconOf = (id) => ({ av_lion: '🦁', av_smile: '😀', av_cool: '😎', av_tiger: '🐯', av_fox: '🦊', av_panda: '🐼', av_unicorn: '🦄', av_rocket: '🚀', av_dragon: '🐲', av_crown: '👑' }[id] || id || '🙂');

export function Modal({ title, onClose, children }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function Page({ title, onBack, children }) {
  return (
    <div className="page">
      <header className="gbar"><button className="icon-btn" onClick={onBack} aria-label="Back">←</button><div className="gtitle">{title}</div><span style={{ width: 44 }} /></header>
      {children}
    </div>
  );
}

export function Shop({ data, me, onBack, refresh, toast, setMe }) {
  const [busy, setBusy] = useState('');
  if (!data) return <Page title="Shop" onBack={onBack}><p className="muted center">Loading…</p></Page>;
  const buy = async (it) => { setBusy(it.id); try { const r = await call('shop:buy', { itemId: it.id }); setMe(r.user); toast(`${it.name} unlocked!`); sfx.home(); } catch (e) { toast(e.message); } setBusy(''); };
  const equip = async (it) => { try { const r = await call('profile:update', it.type === 'avatar' ? { avatar: it.id } : { theme: it.id }); setMe(r.user); toast('Equipped'); } catch (e) { toast(e.message); } };
  const group = (type, label) => (
    <section>
      <h3>{label}</h3>
      <div className="shopgrid">
        {data.catalog.filter((c) => c.type === type).map((it) => {
          const owned = me.inventory.includes(it.id);
          const on = (type === 'avatar' ? me.avatar : me.theme) === it.id;
          return (
            <div key={it.id} className={`item ${on ? 'on' : ''}`}>
              <div className="pic">{type === 'theme' ? <ThemeSwatch id={it.id} /> : it.icon}</div>
              <b>{it.name}</b>
              {on ? <span className="muted">Equipped</span>
                : owned ? <button className="btn small ghost" onClick={() => equip(it)}>Equip</button>
                  : <button className="btn small gold" disabled={busy === it.id || me.coins < it.price} onClick={() => buy(it)}>🪙 {it.price}</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
  return (
    <Page title="Coin shop" onBack={onBack}>
      <p className="balance">Your balance: <b>🪙 {me.coins}</b></p>
      {group('avatar', 'Avatars')}{group('theme', 'Board themes')}
      <p className="muted center small">Coins are virtual and earned by playing. Nothing here costs real money.</p>
    </Page>
  );
}
function ThemeSwatch({ id }) {
  const t = THEMES[id];
  return <span className="swatch" style={{ background: t.frame }}><i style={{ background: t.cell }} /><i style={{ background: '#e8404b' }} /><i style={{ background: '#2fb457' }} /><i style={{ background: '#f6b800' }} /></span>;
}

export function Leaders({ data, onBack }) {
  return (
    <Page title="Leaderboard" onBack={onBack}>
      {!data ? <p className="muted center">Loading…</p> : data.leaderboard.length === 0 ? <p className="muted center">No games played yet. Be the first on the board!</p> : (
        <ol className="list">
          {data.leaderboard.map((p) => (
            <li key={p.id} className={p.me ? 'me' : ''}>
              <span className="pos">{p.rank <= 3 ? ['🥇', '🥈', '🥉'][p.rank - 1] : p.rank}</span>
              <span className="av">{iconOf(p.avatar)}</span><b>{p.name}</b><em>{p.wins} wins · {p.played} played</em>
            </li>
          ))}
        </ol>
      )}
    </Page>
  );
}

export function History({ data, me, onBack }) {
  const fmt = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const label = { ai: 'vs Computer', local: 'Pass & play', online: 'Online', private: 'Private room', friends: 'Friends' };
  return (
    <Page title="Game history" onBack={onBack}>
      {!data ? <p className="muted center">Loading…</p> : data.history.length === 0 ? <p className="muted center">Your finished games will show up here.</p> : (
        <ul className="list">
          {data.history.map((g) => {
            const mine = g.players.find((p) => p.userId === me.id);
            const won = mine && mine.rank === 1;
            return (
              <li key={g.id}>
                <span className="pos">{mine ? (won ? '🏆' : '#' + mine.rank) : '🎲'}</span>
                <div className="grow"><b>{label[g.mode] || g.mode} · {g.size} players</b><small>{g.players.map((p) => p.name).join(', ')}</small></div>
                <em>{fmt(g.endedAt)}<br />{Math.max(1, Math.round(g.durationSec / 60))} min</em>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

export function Profile({ data, me, onBack, toast, setMe }) {
  const [name, setName] = useState(me.name);
  const save = async () => { try { const r = await call('profile:update', { name }); setMe(r.user); setName(r.user.name); toast('Profile saved'); } catch (e) { toast(e.message); } };
  const setAvatar = async (id) => { try { const r = await call('profile:update', { avatar: id }); setMe(r.user); } catch (e) { toast(e.message); } };
  const avatars = (data ? data.catalog : []).filter((c) => c.type === 'avatar' && me.inventory.includes(c.id));
  return (
    <Page title="Profile" onBack={onBack}>
      <div className="card center"><span className="av huge">{iconOf(me.avatar)}</span><h2>{me.name}</h2><small className="muted">Level {me.level} · {me.xp} XP · 🪙 {me.coins}</small></div>
      <div className="card">
        <label htmlFor="nm">Display name</label>
        <div className="joinrow"><input id="nm" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} /><button className="btn gold" onClick={save}>Save</button></div>
        <label>Avatar</label>
        <div className="avatars">{avatars.map((a) => <button key={a.id} className={me.avatar === a.id ? 'on' : ''} onClick={() => setAvatar(a.id)} aria-label={a.name}>{a.icon}</button>)}</div>
      </div>
      <div className="stats">
        <div><b>{me.stats.played}</b><span>Played</span></div><div><b>{me.stats.won}</b><span>Won</span></div>
        <div><b>{me.stats.captures}</b><span>Tokens cut</span></div><div><b>{me.stats.tokensHome}</b><span>Tokens home</span></div>
      </div>
      <h3>Badges</h3>
      <div className="badges">
        {(data ? data.badges : []).map((b) => (
          <div key={b.id} className={me.badges.includes(b.id) ? 'badge got' : 'badge'} title={b.desc}><span>{b.icon}</span><b>{b.name}</b><small>{b.desc}</small></div>
        ))}
      </div>
    </Page>
  );
}

export function Settings({ onBack, onReset, onClose }) {
  const [s, setS] = useState({ ...sfx.settings });
  const set = (p) => { sfx.configure(p); setS({ ...sfx.settings }); };
  const body = (
    <>
      <label className="switch"><input type="checkbox" checked={s.sfx} onChange={(e) => set({ sfx: e.target.checked })} /><span>Sound effects</span></label>
      <label className="switch"><input type="checkbox" checked={s.music} onChange={(e) => set({ music: e.target.checked })} /><span>Background music</span></label>
      <label htmlFor="vol">Volume</label>
      <input id="vol" type="range" min="0" max="1" step="0.05" value={s.vol} onChange={(e) => set({ vol: Number(e.target.value) })} />
      {onReset && <button className="btn ghost danger" onClick={() => { if (window.confirm('Start a new guest account? Your current coins and progress on this device will be lost.')) onReset(); }}>Start a new guest account</button>}
    </>
  );
  if (onClose) return <Modal title="Sound" onClose={onClose}>{body}</Modal>;
  return <Page title="Settings" onBack={onBack}><div className="card">{body}</div><p className="muted center small">Ludo India Star · virtual coins only, no real-money play.</p></Page>;
}

export function Daily({ data, me, onBack, toast, setMe }) {
  const [busy, setBusy] = useState(false);
  const days = data ? data.daily : [50, 75, 100, 150, 200, 300, 500];
  const day = ((me.dailyDay - 1) % 7);
  const claim = async () => {
    setBusy(true);
    try { const r = await call('daily:claim'); setMe(r.user); toast(`+${r.reward.coins} coins! ${r.reward.streak}-day streak`); sfx.home(); }
    catch (e) { toast(e.message); }
    setBusy(false);
  };
  return (
    <Page title="Daily reward" onBack={onBack}>
      <p className="muted center">Log in every day to grow your streak and your reward.</p>
      <div className="days">
        {days.map((c, i) => {
          const claimed = me.dailyReady ? i < day : i <= day;
          return <div key={i} className={`day ${claimed ? 'claimed' : ''} ${me.dailyReady && i === day ? 'today' : ''}`}><small>Day {i + 1}</small><span>{claimed ? '✅' : '🪙'}</span><b>{c}</b></div>;
        })}
      </div>
      <button className="btn big gold" disabled={!me.dailyReady || busy} onClick={claim}>{me.dailyReady ? `Claim ${days[day]} coins` : 'Come back tomorrow'}</button>
      {me.streak > 0 && <p className="center">🔥 {me.streak}-day streak</p>}
    </Page>
  );
}
