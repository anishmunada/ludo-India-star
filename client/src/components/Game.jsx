import React, { useEffect, useMemo, useState } from 'react';
import Board from './Board';
import Dice from './Dice';
import VoiceChat from './VoiceChat';
import Confetti from './Confetti';
import { HEX, NAMES } from '../board';
import { call, socket } from '../net';
import * as sfx from '../sound';

const CORNER = ['red', 'green', 'blue', 'yellow']; // top-left, top-right, bottom-left, bottom-right

export default function Game({ room, vis, fx, me, onLeave, toast, openSettings }) {
  const g = room.game;
  const busy = !vis || vis.phase === 'x';
  const [left, setLeft] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [unread, setUnread] = useState(0);
  const chatEnabled = !room.local && room.mode !== 'ai';

  useEffect(() => {
    const receive = (message) => {
      setMessages((items) => [...items, message].slice(-60));
      if (!chatOpen && message.userId !== me.id) setUnread((n) => n + 1);
    };
    socket.on('chat:message', receive);
    return () => socket.off('chat:message', receive);
  }, [chatOpen, me.id]);

  const addEmoji = (emoji) => setChatText((value) => `${value}${emoji}`);

  const sendSticker = async (sticker) => {
    try { await call('room:chat', { text: sticker }); }
    catch (e) { toast(e.message); }
  };

  const sendChat = async (event) => {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    try { await call('room:chat', { text }); setChatText(''); }
    catch (e) { toast(e.message); }
  };

  const colors = useMemo(() => g.players.map((p) => p.ci), [g]);
  const cur = room.slots[g.turn];
  const myTurn = !busy && room.status === 'playing' && (room.local ? room.hostUserId === me.id : cur.userId === me.id && !cur.isBot);
  const canRoll = myTurn && vis.phase === 'roll';
  const finished = room.status === 'finished';

  useEffect(() => {
    if (room.turnMs == null) { setLeft(null); return undefined; }
    const end = Date.now() + room.turnMs;
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    setLeft(Math.ceil(room.turnMs / 1000));
    return () => clearInterval(t);
  }, [room]);
  useEffect(() => { if (myTurn && !room.local) sfx.turn(); }, [myTurn, room.local, g.turn]);

  const roll = () => call('game:roll').catch((e) => toast(e.message));
  const moveToken = (t) => call('game:move', { token: t }).catch((e) => toast(e.message));
  const movable = (pi, ti) => myTurn && vis.phase === 'move' && pi === g.turn && vis.legal.includes(ti);

  const card = (color) => {
    const i = room.slots.findIndex((s) => s.color === color);
    if (i < 0) return <div className="pcard empty" key={color} />;
    const s = room.slots[i], pl = g.players[i];
    const active = !finished && i === g.turn;
    const home = (vis ? vis.tokens[i] : pl.tokens).filter((t) => t === 56).length;
    return (
      <div key={color} className={`pcard ${active ? 'active' : ''} ${pl.rank ? 'done' : ''}`} style={{ '--c': HEX[color] }}>
        <div className="av">{s.avatar}</div>
        <div className="meta">
          <b>{s.name}{s.userId === me.id && !room.local ? ' (you)' : ''}</b>
          <span>
            {pl.rank ? `Finished #${pl.rank}` : s.left ? 'Left · bot' : s.isBot ? 'Computer' : !s.connected && !room.local ? 'Reconnecting…' : `${home}/4 home`}
          </span>
        </div>
        {active && left != null && <div className="timer" aria-label="seconds left">{left}</div>}
      </div>
    );
  };

  const hint = finished ? 'Game over' : busy ? ' ' : myTurn ? (canRoll ? 'Your turn — roll the dice!' : 'Tap a glowing token to move') : `${cur.name}'s turn`;
  const myRank = room.result && room.result.rewards[me.id];
  const iWon = finished && (room.local || (myRank && myRank.rank === 1));

  return (
    <div className="game">
      <header className="gbar">
        <button className="icon-btn" onClick={onLeave} aria-label="Leave game">✕</button>
        <div className="gtitle">
          {room.mode === 'local' ? 'Pass & play' : room.mode === 'ai' ? 'vs Computer' : room.mode === 'online' ? 'Online match' : `Room ${room.code}`}
        </div>
        <div className="game-actions">
          {chatEnabled && <VoiceChat enabled={chatEnabled} toast={toast} />}
          {chatEnabled && <button className="icon-btn chat-toggle" onClick={() => { setChatOpen((v) => !v); setUnread(0); }} aria-label="Open chat">💬{unread > 0 && <i>{unread > 9 ? '9+' : unread}</i>}</button>}
          <button className="icon-btn" onClick={openSettings} aria-label="Sound settings">🔊</button>
        </div>
      </header>
      <div className="cards top">{card(CORNER[0])}{card(CORNER[1])}</div>
      <div className="board-wrap">
        <Board vis={vis || { tokens: g.players.map((p) => p.tokens) }} colors={colors} movable={movable} onToken={moveToken} fx={fx} theme={me.theme} />
      </div>
      <div className="cards bottom">{card(CORNER[2])}{card(CORNER[3])}</div>
      <div className="dice-zone" style={{ '--c': HEX[cur.color || 'red'] }}>
        <Dice value={vis && vis.dice} rolling={!!(vis && vis.rolling)} enabled={canRoll} onClick={roll} color={HEX[cur.color]} />
        <p className="hint" aria-live="polite">{hint}</p>
      </div>
      {finished && !busy && <Result room={room} me={me} onLeave={onLeave} />}
      {chatEnabled && chatOpen && <section className="chat-panel" aria-label="Room chat">
        <header><b>💬 Room chat</b><button type="button" className="chat-close" onClick={() => setChatOpen(false)} aria-label="Close chat">✕</button></header>
        <div className="chat-messages">{messages.length === 0 ? <p className="chat-empty">Say hello to the other players!</p> : messages.map((m) => <div className={`chat-message ${m.userId === me.id ? 'mine' : ''} ${/^(🎉🎉|😂😂|❤️❤️|👍👍|😎😎|🎲✨)$/.test(m.text) ? 'sticker-message' : ''}`} key={m.id}><b>{m.userId === me.id ? 'You' : m.name}</b><span>{m.text}</span><small>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div>)}</div>
        <div className="chat-extras">
          <button type="button" className="chat-tool" onClick={() => setEmojiOpen((v) => !v)} aria-label="Toggle emoji picker">😊 Emoji</button>
          <div className="chat-stickers" aria-label="Quick stickers">
            {[['🎉🎉','Celebration'],['😂😂','Laugh'],['❤️❤️','Love'],['👍👍','Like'],['😎😎','Cool'],['🎲✨','Lucky roll']].map(([sticker, label]) => <button type="button" key={label} title={label} aria-label={`Send ${label} sticker`} onClick={() => sendSticker(sticker)}>{sticker}</button>)}
          </div>
        </div>
        {emojiOpen && <div className="chat-emoji-picker" aria-label="Emoji picker">{['😀','😂','😍','🥳','😎','😭','❤️','🔥','👏','👍','🙏','🎲','🏆','🎉'].map((emoji) => <button type="button" key={emoji} onClick={() => addEmoji(emoji)}>{emoji}</button>)}</div>}
        <form onSubmit={sendChat}><input value={chatText} onChange={(e) => setChatText(e.target.value)} maxLength={240} placeholder="Type a message…" aria-label="Chat message" /><button type="submit" disabled={!chatText.trim()}>Send</button></form>
      </section>}
      <Confetti active={iWon && !busy} />
    </div>
  );
}

function Result({ room, me, onLeave }) {
  const g = room.game;
  const order = [...g.winners].map((pi) => ({ pi, s: room.slots[pi], pl: g.players[pi] }));
  const mine = room.result && room.result.rewards[me.id];
  useEffect(() => { if (room.local || (mine && mine.rank === 1)) sfx.win(); }, []); // eslint-disable-line
  const [busyBtn, setBusyBtn] = useState(false);
  const again = async () => { setBusyBtn(true); try { await call('room:rematch'); } catch { /* shown by state */ } setBusyBtn(false); };
  const canRematch = room.hostUserId === me.id;
  return (
    <div className="overlay">
      <div className="sheet result">
        <h2>{room.local ? `${order[0].s.name} wins!` : mine && mine.rank === 1 ? 'You won! 🎉' : 'Game over'}</h2>
        <ol className="rank">
          {order.map(({ s, pl }, i) => (
            <li key={pl.color} style={{ '--c': HEX[pl.color] }}>
              <span className="medal">{['🥇', '🥈', '🥉', '4️⃣'][i]}</span>
              <span className="av">{s.avatar}</span><b>{s.name}</b><em>{NAMES[pl.color]} · {pl.captures} cut</em>
            </li>
          ))}
        </ol>
        {mine && (
          <div className="rewards">
            <span>🪙 +{mine.coins}</span><span>✨ +{mine.xp} XP</span>
            {mine.levelUp && <span>⬆️ Level {mine.levelUp.level} (+{mine.levelUp.bonus} 🪙)</span>}
            {mine.badges.length > 0 && <span>🏅 {mine.badges.length} new badge{mine.badges.length > 1 ? 's' : ''}</span>}
          </div>
        )}
        <div className="row">
          {canRematch && <button className="btn gold" onClick={again} disabled={busyBtn}>Play again</button>}
          <button className="btn ghost" onClick={onLeave}>Home</button>
        </div>
        {!canRematch && <p className="muted">Waiting for the host to start a rematch, or head home.</p>}
      </div>
    </div>
  );
}
