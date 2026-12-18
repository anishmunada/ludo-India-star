import React, { useState } from 'react';
import { call } from '../net';

export default function Lobby({ room, me, onLeave, toast }) {
  const isHost = room.hostUserId === me.id;
  const link = `${window.location.origin}/?room=${room.code}`;
  const [busy, setBusy] = useState(false);
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Copy failed. Select the code manually.'); } };
  const share = async () => {
    const text = `Join my Ludo India Star game! Room code: ${room.code}`;
    if (navigator.share) { try { await navigator.share({ title: 'Ludo India Star', text, url: link }); return; } catch { return; } }
    window.open(`https://wa.me/?text=${encodeURIComponent(text + ' ' + link)}`, '_blank', 'noopener');
  };
  const start = async () => { setBusy(true); try { await call('room:start'); } catch (e) { toast(e.message); } setBusy(false); };
  const empty = Array.from({ length: room.size - room.slots.length });
  return (
    <div className="page lobby">
      <header className="gbar"><button className="icon-btn" onClick={onLeave} aria-label="Leave room">✕</button><div className="gtitle">{room.mode === 'friends' ? 'Play with friends' : 'Private room'}</div><span style={{ width: 44 }} /></header>
      <div className="codebox">
        <span>Room code</span>
        <button className="code" onClick={() => copy(room.code, 'Code copied')} aria-label="Copy room code">{room.code.split('').map((c, i) => <b key={i}>{c}</b>)}</button>
        <div className="row">
          <button className="btn gold" onClick={share}>Invite friends</button>
          <button className="btn ghost" onClick={() => copy(link, 'Invite link copied')}>Copy link</button>
        </div>
      </div>
      <ul className="seats">
        {room.slots.map((s, i) => (
          <li key={i} style={{ '--c': i === 0 ? '#ffb21e' : '#19c3b1' }}>
            <span className="av">{s.avatar}</span><b>{s.name}{s.userId === me.id ? ' (you)' : ''}</b>
            <em>{s.userId === room.hostUserId ? 'Host' : s.connected ? 'Ready' : 'Offline'}</em>
          </li>
        ))}
        {empty.map((_, i) => <li key={'e' + i} className="empty"><span className="av">＋</span><b>Waiting for player…</b></li>)}
      </ul>
      {isHost
        ? <button className="btn big gold" onClick={start} disabled={busy || room.slots.length < 2}>{room.slots.length < 2 ? 'Need 2+ players' : 'Start game'}</button>
        : <p className="muted center">Waiting for the host to start…</p>}
    </div>
  );
}
