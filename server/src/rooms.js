// Room + matchmaking manager. All game state lives here, on the server.
import { randomInt } from 'node:crypto';
import * as E from './engine.js';
import { settleGame } from './rewards.js';
import { publicUser } from './users.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TURN_MS = 30_000;
const IDLE_LIMIT = 3;           // consecutive timeouts before a player is replaced by a bot
const BOT_NAMES = ['Rani', 'Arjun', 'Maya', 'Dev', 'Zoya', 'Kabir'];
const BOT_AVATARS = ['🤖', '🐼', '🦊', '🐯', '🦄'];
const ROOM_TTL = 10 * 60_000;

export class UserError extends Error {}
const fail = (m) => { throw new UserError(m); };

export class RoomManager {
  constructor(io, store) {
    this.io = io; this.store = store;
    this.rooms = new Map();       // code -> room
    this.userRoom = new Map();    // userId -> code
    this.queues = { 2: [], 3: [], 4: [] };
    this.sockets = new Map();     // userId -> socket
    setInterval(() => this.sweep(), 60_000).unref();
  }

  // ---------- helpers ----------
  code() { let c; do { c = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); } while (this.rooms.has(c)); return c; }
  roomOf(userId) { return this.rooms.get(this.userRoom.get(userId)); }
  emitTo(userId, ev, data) { this.sockets.get(userId)?.emit(ev, data); }
  humanSlot(u, extra = {}) { return { userId: u.id, name: u.name, avatar: u.avatar, isBot: false, connected: !!this.sockets.get(u.id)?.connected, left: false, idle: 0, color: null, ...extra }; }
  botSlot(i) { return { userId: null, name: BOT_NAMES[i % BOT_NAMES.length], avatar: BOT_AVATARS[i % BOT_AVATARS.length], isBot: true, connected: true, left: false, idle: 0, color: null }; }

  view(room) {
    const timed = room.status === 'playing' && room.turnEndsAt;
    return {
      code: room.code, mode: room.mode, size: room.size, local: room.local, status: room.status,
      hostUserId: room.hostUserId,
      slots: room.slots.map((s) => ({ userId: s.userId, name: s.name, avatar: s.avatar, isBot: s.isBot, connected: s.connected, left: s.left, color: s.color })),
      game: room.game, result: room.result || null,
      turnMs: timed ? Math.max(0, room.turnEndsAt - Date.now()) : null,
    };
  }
  broadcast(room, events = []) { this.io.to('room:' + room.code).emit('room:update', { room: this.view(room), events }); }

  // ---------- creating / joining ----------
  newRoom(host, mode, size) {
    this.leave(host.id);
    const room = { code: this.code(), mode, size, local: mode === 'local', hostUserId: host.id, slots: [], game: null, status: 'lobby', result: null, timer: null, turnEndsAt: 0, createdAt: Date.now(), touched: Date.now() };
    this.rooms.set(room.code, room);
    return room;
  }
  seat(room, userId) { this.userRoom.set(userId, room.code); this.sockets.get(userId)?.join('room:' + room.code); }

  create(host, { mode, size, bots }) {
    size = Number(size);
    if (![2, 3, 4].includes(size)) fail('Choose 2, 3 or 4 players');
    if (!['local', 'ai', 'private', 'friends'].includes(mode)) fail('Unknown mode');
    const room = this.newRoom(host, mode, size);
    if (mode === 'local') {
      room.slots = Array.from({ length: size }, (_, i) => ({ ...this.humanSlot(host), userId: null, name: i === 0 ? host.name : `Player ${i + 1}`, avatar: i === 0 ? host.avatar : '🙂' }));
      this.seat(room, host.id);
      this.startGame(room);
    } else if (mode === 'ai') {
      room.slots = [this.humanSlot(host), ...Array.from({ length: size - 1 }, (_, i) => this.botSlot(i))];
      this.seat(room, host.id);
      this.startGame(room);
    } else {
      room.slots = [this.humanSlot(host)];
      this.seat(room, host.id);
      this.broadcast(room);
    }
    return room;
  }

  join(user, code) {
    const room = this.rooms.get(String(code || '').toUpperCase().trim());
    if (!room || room.local || room.mode === 'ai') fail('Room not found. Check the code.');
    const existing = room.slots.find((s) => s.userId === user.id);
    if (existing) { this.attach(user); return room; }
    if (room.status !== 'lobby') fail('That game has already started.');
    if (room.slots.length >= room.size) fail('Room is full.');
    this.leave(user.id);
    room.slots.push(this.humanSlot(user));
    this.seat(room, user.id);
    room.touched = Date.now();
    this.broadcast(room);
    return room;
  }

  quick(user, size) {
    size = Number(size);
    if (![2, 3, 4].includes(size)) fail('Choose 2, 3 or 4 players');
    this.leave(user.id);
    this.dequeue(user.id);
    this.queues[size].push(user.id);
    this.pushQueue(size);
    if (this.queues[size].length >= size) {
      const ids = this.queues[size].splice(0, size);
      const users = [];
      for (const id of ids) users.push(this.store.getUser(id));
      return Promise.all(users).then((us) => {
        const live = us.filter((u) => u && this.sockets.get(u.id)?.connected);
        if (live.length < size) { live.forEach((u) => this.queues[size].unshift(u.id)); this.pushQueue(size); return null; }
        const room = this.newRoom(live[0], 'online', size);
        room.slots = live.map((u) => this.humanSlot(u));
        live.forEach((u) => { this.leave(u.id); this.seat(room, u.id); this.emitTo(u.id, 'queue', null); });
        this.startGame(room);
        return room;
      });
    }
    return null;
  }
  dequeue(userId) {
    for (const s of [2, 3, 4]) {
      const i = this.queues[s].indexOf(userId);
      if (i >= 0) { this.queues[s].splice(i, 1); this.pushQueue(s); }
    }
    this.emitTo(userId, 'queue', null);
  }
  pushQueue(size) { this.queues[size].forEach((id) => this.emitTo(id, 'queue', { size, waiting: this.queues[size].length })); }

  start(user) {
    const room = this.roomOf(user.id);
    if (!room || room.hostUserId !== user.id) fail('Only the host can start');
    if (room.status !== 'lobby') fail('Game already started');
    if (room.slots.length < 2) fail('Need at least 2 players. Invite a friend!');
    this.startGame(room);
  }

  startGame(room) {
    const n = room.slots.length;
    const seats = E.seatColors(n);
    room.slots.forEach((s, i) => { s.color = E.COLORS[seats[i]]; s.idle = 0; });
    room.game = E.createGame(seats);
    room.result = null;
    room.status = 'playing';
    room.startedAt = Date.now();
    room.touched = Date.now();
    this.broadcast(room, [{ type: 'start' }]);
    this.schedule(room);
  }

  rematch(user) {
    const room = this.roomOf(user.id);
    if (!room || room.hostUserId !== user.id) fail('Only the host can start a rematch');
    if (room.status !== 'finished') fail('Game is not finished');
    room.slots = room.slots.filter((s) => !(s.userId && s.left));        // players who left are dropped
    if (room.slots.length < 2) { room.status = 'lobby'; room.game = null; this.broadcast(room); return; }
    this.startGame(room);
  }

  // ---------- connection lifecycle ----------
  /** Called after a (re)connect. Returns the room view the player belongs to, if any. */
  attach(user) {
    const room = this.roomOf(user.id);
    if (!room) return null;
    const s = room.slots.find((x) => x.userId === user.id);
    if (!room.local && (!s || s.left)) { this.userRoom.delete(user.id); return null; }
    if (s) { s.connected = true; s.idle = 0; }
    this.sockets.get(user.id)?.join('room:' + room.code);
    room.touched = Date.now();
    this.broadcast(room);
    if (room.status === 'playing') this.schedule(room);
    return room;
  }
  detach(userId) {
    this.dequeue(userId);
    const room = this.roomOf(userId);
    if (!room) return;
    room.slots.filter((s) => s.userId === userId).forEach((s) => { s.connected = false; });
    room.touched = Date.now();
    this.broadcast(room);
    if (room.status === 'playing') this.schedule(room);
  }

  leave(userId) {
    this.dequeue(userId);
    const room = this.roomOf(userId);
    if (!room) return;
    this.userRoom.delete(userId);
    this.sockets.get(userId)?.leave('room:' + room.code);
    const idx = room.slots.findIndex((s) => s.userId === userId);
    if (idx >= 0) {
      const s = room.slots[idx];
      if (room.status === 'lobby') room.slots.splice(idx, 1);
      else if (room.status === 'playing') { s.left = true; s.isBot = true; s.connected = true; }
      else if (room.status === 'finished') s.left = true;
    }
    const humansLeft = room.slots.some((s) => s.userId && !s.left);
    if (!humansLeft || room.local || room.mode === 'ai') return this.destroy(room);
    if (room.hostUserId === userId) room.hostUserId = room.slots.find((s) => s.userId && !s.left).userId;
    this.broadcast(room);
    if (room.status === 'playing') this.schedule(room);
  }

  destroy(room) {
    clearTimeout(room.timer);
    this.rooms.delete(room.code);
    for (const [u, c] of this.userRoom) if (c === room.code) this.userRoom.delete(u);
    this.io.to('room:' + room.code).emit('room:closed');
    this.io.in('room:' + room.code).socketsLeave('room:' + room.code);
  }

  sweep() {
    for (const room of this.rooms.values()) {
      const anyOnline = room.slots.some((s) => s.userId && s.connected && !s.left);
      if (!anyOnline && Date.now() - room.touched > ROOM_TTL) this.destroy(room);
    }
  }

  // ---------- gameplay (server authoritative) ----------
  canAct(room, userId) {
    if (!room.game || room.status !== 'playing') return false;
    if (room.local) return room.hostUserId === userId;
    const s = room.slots[room.game.turn];
    return s.userId === userId && !s.isBot;
  }
  roll(user) {
    const room = this.roomOf(user.id);
    if (!room || !this.canAct(room, user.id)) fail('Not your turn');
    if (room.game.phase !== 'roll') fail('Pick a token to move');
    room.slots[room.game.turn].idle = 0;
    return this.apply(room, () => E.roll(room.game));
  }
  move(user, token) {
    const room = this.roomOf(user.id);
    if (!room || !this.canAct(room, user.id)) fail('Not your turn');
    if (room.game.phase !== 'move') fail('Roll the dice first');
    if (!room.game.legal.includes(token)) fail('That token cannot move');
    room.slots[room.game.turn].idle = 0;
    return this.apply(room, () => E.move(room.game, token));
  }

  async apply(room, fn) {
    clearTimeout(room.timer);
    const events = fn();
    room.touched = Date.now();
    if (room.game.over) {
      room.status = 'finished';
      room.turnEndsAt = 0;
      try { room.result = await settleGame(this.store, room); } catch (e) { console.error('settle failed', e); room.result = { ranking: [], rewards: {} }; }
      this.broadcast(room, events);
      for (const s of room.slots) if (s.userId) this.store.getUser(s.userId).then((u) => u && this.emitTo(s.userId, 'profile', publicUser(u)));
      return;
    }
    this.broadcast(room, events);
    this.schedule(room);
  }

  /** Decides who/what acts next: bots, disconnected/idle humans, single forced moves, or the turn timer. */
  schedule(room) {
    clearTimeout(room.timer);
    room.turnEndsAt = 0;
    if (room.status !== 'playing') return;
    const g = room.game, slot = room.slots[g.turn];
    const solo = room.local || room.mode === 'ai';
    if (solo && !this.sockets.get(room.hostUserId)?.connected) return;   // pause until the player returns

    const auto = () => {
      if (room.status !== 'playing') return;
      try {
        const p = g.phase === 'roll' ? this.apply(room, () => E.roll(g)) : this.apply(room, () => E.move(g, E.chooseMove(g)));
        p.catch((e) => console.error('auto-play error', e.message));
      } catch (e) { console.error('auto-play error', e.message); }
    };
    const humanPresent = !slot.isBot && !slot.left && (room.local || slot.connected);
    if (!humanPresent) { room.timer = setTimeout(auto, 1100 + randomInt(700)); return; }
    if (g.phase === 'move' && E.isForced(g)) { room.timer = setTimeout(() => this.apply(room, () => E.move(g, g.legal[0])).catch(() => {}), 1300); return; }
    if (!solo) {
      room.turnEndsAt = Date.now() + TURN_MS;
      room.timer = setTimeout(() => {
        slot.idle++;
        if (slot.idle >= IDLE_LIMIT) { slot.isBot = true; slot.left = true; }
        auto();
      }, TURN_MS);
    }
  }
}
