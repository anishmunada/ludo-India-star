import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { Server } from 'socket.io';
import { openStore } from './store.js';
import { RoomManager, UserError } from './rooms.js';
import { BADGES, CATALOG, DAILY, buyItem, claimDaily, createGuest, hashToken, publicUser, updateProfile } from './users.js';

const PORT = process.env.PORT || 4000;
const ORIGINS = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const store = await openStore();
const app = express();
app.use(cors({ origin: ORIGINS }));
app.use(compression());
app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size, uptime: process.uptime() }));

const dist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: ORIGINS }, pingInterval: 10_000, pingTimeout: 12_000, maxHttpBufferSize: 1e5 });
const rooms = new RoomManager(io, store);

io.on('connection', (socket) => {
  // Basic flood protection: 40 events/second per socket.
  let bucket = 0;
  const tick = setInterval(() => { bucket = 0; }, 1000);
  socket.use((_p, next) => (++bucket > 40 ? next(new Error('Too many requests')) : next()));

  const handle = (name, fn, { auth = true } = {}) => socket.on(name, async (data, ack) => {
    if (typeof data === 'function') { ack = data; data = {}; }
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      let user = null;
      if (auth) {
        if (!socket.data.userId) throw new UserError('Not signed in');
        user = await store.getUser(socket.data.userId);
        if (!user) throw new UserError('Account not found');
      }
      const out = (await fn(user, data && typeof data === 'object' ? data : {})) || {};
      reply({ ok: true, ...out });
    } catch (e) {
      if (!(e instanceof UserError) && !e.message?.match(/^(Not |Illegal)/)) console.error(name, e);
      reply({ ok: false, error: e instanceof UserError || /^(Not |Illegal|Already|Unknown|Avatar|Theme|You )/.test(e.message) ? e.message : 'Something went wrong' });
    }
  });

  handle('auth', async (_u, { token }) => {
    let user = null, secret = null;
    if (typeof token === 'string' && token.length > 20) user = await store.findByTokenHash(hashToken(token));
    if (!user) ({ user, secret } = await createGuest(store, null));
    // one live session per account
    const old = rooms.sockets.get(user.id);
    if (old && old.id !== socket.id) { old.emit('session:replaced'); old.data.userId = null; old.disconnect(true); }
    socket.data.userId = user.id;
    rooms.sockets.set(user.id, socket);
    const room = rooms.attach(user);
    return { user: publicUser(user), token: secret || undefined, room: room ? rooms.view(room) : null };
  }, { auth: false });

  handle('lobby:data', async (user) => {
    const top = await store.topUsers(20);
    const history = await store.gamesFor(user.id, 20);
    return {
      user: publicUser(user), catalog: CATALOG, badges: BADGES.map(({ test, ...b }) => b), daily: DAILY,
      leaderboard: top.map((u, i) => ({ rank: i + 1, id: u.id, name: u.name, avatar: u.avatar, wins: u.stats.won, played: u.stats.played, xp: u.xp, me: u.id === user.id })),
      history,
    };
  });
  handle('profile:update', async (user, d) => { await updateProfile(store, user, d); return { user: publicUser(user) }; });
  handle('daily:claim', async (user) => { const r = await claimDaily(store, user); return { reward: r, user: publicUser(user) }; });
  handle('shop:buy', async (user, { itemId }) => { await buyItem(store, user, itemId); return { user: publicUser(user) }; });

  handle('room:create', async (user, d) => { const r = rooms.create(user, d); return { room: rooms.view(r) }; });
  handle('room:join', async (user, { code }) => ({ room: rooms.view(rooms.join(user, code)) }));
  handle('room:quick', async (user, { size }) => { await rooms.quick(user, size); return {}; });
  handle('room:cancelQuick', async (user) => { rooms.dequeue(user.id); return {}; });
  handle('room:start', async (user) => { rooms.start(user); return {}; });
  handle('room:rematch', async (user) => { rooms.rematch(user); return {}; });
  handle('room:leave', async (user) => { rooms.leave(user.id); return {}; });
  handle('game:roll', async (user) => { await rooms.roll(user); return {}; });
  handle('game:move', async (user, { token }) => { await rooms.move(user, token); return {}; });
  handle('voice:join', async (user) => {
    const room = rooms.roomOf(user.id);
    if (!room || !socket.rooms.has('room:' + room.code) || room.local || room.mode === 'ai') throw new UserError('Join an online private room first');
    const peers = (await io.in('room:' + room.code).fetchSockets())
      .filter((peer) => peer.id !== socket.id && peer.data.voiceRoom === room.code)
      .map((peer) => peer.id);
    socket.data.voiceRoom = room.code;
    socket.to('room:' + room.code).emit('voice:peer-joined', { peerId: socket.id });
    return { peers };
  });
  socket.on('voice:leave', () => {
    const code = socket.data.voiceRoom;
    if (code) socket.to('room:' + code).emit('voice:peer-left', { peerId: socket.id });
    socket.data.voiceRoom = null;
  });
  socket.on('voice:signal', ({ target, signal } = {}) => {
    const code = socket.data.voiceRoom;
    if (!code || typeof target !== 'string' || !signal || !socket.rooms.has('room:' + code)) return;
    const targetSocket = io.sockets.sockets.get(target);
    if (!targetSocket || targetSocket.data.voiceRoom !== code || !targetSocket.rooms.has('room:' + code)) return;
    targetSocket.emit('voice:signal', { from: socket.id, signal });
  });

  handle('room:chat', async (user, { text }) => {
    const message = typeof text === 'string' ? text.trim().slice(0, 240) : '';
    if (!message) throw new UserError('Write a message first');
    const now = Date.now();
    if (now - (socket.data.lastChatAt || 0) < 700) throw new UserError('Please wait before sending another message');
    const room = rooms.roomOf(user.id);
    if (!room || !socket.rooms.has('room:' + room.code)) throw new UserError('You are not in a room');
    socket.data.lastChatAt = now;
    io.to('room:' + room.code).emit('chat:message', { id: `${now}-${socket.id}`, userId: user.id, name: user.name, text: message, at: now });
    return {};
  });

  socket.on('disconnect', () => {
    if (socket.data.voiceRoom) socket.to('room:' + socket.data.voiceRoom).emit('voice:peer-left', { peerId: socket.id });
    clearInterval(tick);
    const id = socket.data.userId;
    if (id && rooms.sockets.get(id) === socket) { rooms.sockets.delete(id); rooms.detach(id); }
  });
});

server.listen(PORT, () => console.log(`Ludo India Star server on :${PORT}`));
const shutdown = async () => { await store.close?.(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
