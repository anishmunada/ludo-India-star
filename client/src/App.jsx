import React, { useCallback, useEffect, useRef, useState } from 'react';
import { call, socket } from './net';
import { useAnimator } from './useAnimator';
import * as sfx from './sound';
import Home from './components/Home';
import Lobby from './components/Lobby';
import Game from './components/Game';
import { Daily, History, Leaders, Profile, Settings, Shop } from './components/Screens';

export default function App() {
  const [me, setMe] = useState(null);
  const [room, setRoom] = useState(null);
  const [screen, setScreen] = useState('home');
  const [data, setData] = useState(null);
  const [queue, setQueue] = useState(null);
  const [conn, setConn] = useState('connecting');
  const [msg, setMsg] = useState('');
  const [sound, setSound] = useState(false);
  const roomRef = useRef(null);
  const anim = useAnimator();

  const toast = useCallback((m) => { setMsg(m); clearTimeout(toast.t); toast.t = setTimeout(() => setMsg(''), 3000); }, []);
  const applyRoom = useCallback((r, events, animate) => { roomRef.current = r; setRoom(r); anim.ingest(r, events, animate); }, [anim.ingest]); // eslint-disable-line
  const refresh = useCallback(async () => { try { const r = await call('lobby:data'); setData(r); setMe(r.user); } catch { /* offline */ } }, []);

  useEffect(() => {
    const auth = async () => {
      try {
        const r = await call('auth', { token: localStorage.getItem('lis-token') });
        if (r.token) localStorage.setItem('lis-token', r.token);
        setMe(r.user); setConn('online');
        if (r.room) applyRoom(r.room, [], false);
        else {
          roomRef.current = null; setRoom(null); anim.reset();
          const code = new URLSearchParams(window.location.search).get('room');
          if (code) { window.history.replaceState({}, '', window.location.pathname); try { await call('room:join', { code }); } catch (e) { toast(e.message); } }
        }
      } catch (e) { toast(e.message); }
    };
    const onConnect = () => auth();
    const onDisconnect = () => setConn('offline');
    const onUpdate = ({ room: r, events }) => applyRoom(r, events, true);
    const onClosed = () => { roomRef.current = null; setRoom(null); anim.reset(); setScreen('home'); };
    const onReplaced = () => { setConn('replaced'); };
    socket.on('connect', onConnect); socket.on('disconnect', onDisconnect);
    socket.on('room:update', onUpdate); socket.on('room:closed', onClosed);
    socket.on('profile', setMe); socket.on('queue', setQueue); socket.on('session:replaced', onReplaced);
    socket.connect();
    return () => { socket.off(); socket.disconnect(); };
  }, []); // eslint-disable-line

  useEffect(() => { document.documentElement.dataset.sound = sound; }, [sound]);

  const act = async (fn) => { try { return await fn(); } catch (e) { toast(e.message); return null; } };
  const createRoom = (d) => act(async () => { sfx.click(); const r = await call('room:create', d); if (!roomRef.current) applyRoom(r.room, [], false); });
  const joinRoom = (code) => act(async () => { const r = await call('room:join', { code }); if (!roomRef.current) applyRoom(r.room, [], false); });
  const quick = (size) => act(async () => { sfx.click(); setQueue({ size, waiting: 1 }); await call('room:quick', { size }); });
  const cancelQuick = () => act(async () => { await call('room:cancelQuick'); setQueue(null); });
  const leave = () => act(async () => {
    const r = roomRef.current;
    if (r && r.status === 'playing' && !r.local && r.mode !== 'ai' && !window.confirm('Leave the game? A computer player will take your seat.')) return;
    await call('room:leave'); roomRef.current = null; setRoom(null); anim.reset(); setScreen('home'); refresh();
  });
  const nav = (s) => { sfx.click(); if (s !== 'home') refresh(); setScreen(s); };
  const resetAccount = () => { localStorage.removeItem('lis-token'); window.location.reload(); };

  if (conn === 'replaced') return <Splash title="Signed in elsewhere" text="This account was opened in another tab or device." action={() => window.location.reload()} label="Use it here" />;
  if (!me) return <Splash title="Ludo India Star" text={conn === 'offline' ? 'Can’t reach the server. Retrying…' : 'Connecting…'} spinner />;

  let view;
  const back = () => setScreen('home');
  if (room && room.status === 'lobby') view = <Lobby room={room} me={me} onLeave={leave} toast={toast} />;
  else if (room && room.game) view = <Game room={room} vis={anim.vis} fx={anim.fx} me={me} onLeave={leave} toast={toast} openSettings={() => setScreen('sound')} />;
  else if (screen === 'shop') view = <Shop data={data} me={me} onBack={back} refresh={refresh} toast={toast} setMe={setMe} />;
  else if (screen === 'leaders') view = <Leaders data={data} onBack={back} />;
  else if (screen === 'history') view = <History data={data} me={me} onBack={back} />;
  else if (screen === 'profile') view = <Profile data={data} me={me} onBack={back} toast={toast} setMe={setMe} />;
  else if (screen === 'settings') view = <Settings onBack={back} onReset={resetAccount} />;
  else if (screen === 'daily') view = <Daily data={data} me={me} onBack={back} toast={toast} setMe={setMe} />;
  else view = <Home me={me} createRoom={createRoom} joinRoom={joinRoom} quick={quick} nav={nav} toast={toast} />;

  return (
    <div className={`app theme-${me.theme}`}>
      {conn === 'offline' && <div className="banner" role="status">Connection lost. Reconnecting — your game is safe.</div>}
      {view}
      {room && screen === 'sound' && <Settings onClose={() => setScreen('home')} />}
      {queue && !room && (
        <div className="overlay"><div className="sheet center">
          <div className="spinner" aria-hidden="true" />
          <h2>Finding players…</h2>
          <p className="muted">{queue.waiting} of {queue.size} in the queue</p>
          <button className="btn ghost" onClick={cancelQuick}>Cancel</button>
        </div></div>
      )}
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}

function Splash({ title, text, spinner, action, label }) {
  return <div className="splash"><h1>{title}</h1>{spinner && <div className="spinner" aria-hidden="true" />}<p>{text}</p>{action && <button className="btn gold" onClick={action}>{label}</button>}</div>;
}
