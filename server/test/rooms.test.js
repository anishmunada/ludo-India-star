import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { openStore } from '../src/store.js';
import { RoomManager } from '../src/rooms.js';
import { createGuest, claimDaily, buyItem } from '../src/users.js';
import * as E from '../src/engine.js';

process.env.DATA_FILE = path.join(os.tmpdir(), `lis-test-${Date.now()}.json`);
const store = await openStore();
const emitted = [];
const io = { to: () => ({ emit: (...a) => emitted.push(a) }), in: () => ({ socketsLeave() {} }) };
const mgr = new RoomManager(io, store);
const sock = () => ({ connected: true, join() {}, leave() {}, emit() {} });
const mk = async (name) => { const { user } = await createGuest(store, name); mgr.sockets.set(user.id, sock()); return user; };

// Drive a game by calling the public manager API exactly like the socket handlers do.
async function playOut(room, actorFor) {
  let guard = 0;
  while (room.status === 'playing' && guard++ < 30000) {
    const g = room.game;
    const actor = actorFor(room);
    if (g.phase === 'roll') await mgr.roll(actor);
    else await mgr.move(actor, E.chooseMove(g));
  }
}

test('local pass-and-play game runs to completion and is saved to history', async () => {
  const host = await mk('Host');
  const room = mgr.create(host, { mode: 'local', size: 4 });
  assert.equal(room.status, 'playing');
  await playOut(room, () => host);
  assert.equal(room.status, 'finished');
  assert.equal((await store.gamesFor(host.id, 5)).length, 1);
  mgr.leave(host.id);
  assert.equal(mgr.rooms.size, 0);
});

test('private room: join, host-only start, turn enforcement, rewards, rematch', async () => {
  const a = await mk('Alice'), b = await mk('Bob'), c = await mk('Carol');
  const room = mgr.create(a, { mode: 'private', size: 2 });
  assert.equal(room.status, 'lobby');
  mgr.join(b, room.code.toLowerCase());
  assert.throws(() => mgr.join(c, room.code), /full/);
  assert.throws(() => mgr.start(b), /host/);
  mgr.start(a);
  assert.equal(room.status, 'playing');
  const notTurn = room.slots[room.game.turn].userId === a.id ? b : a;
  await assert.rejects(async () => mgr.roll(notTurn), /Not your turn/);
  await assert.rejects(async () => mgr.move(a, 0), /Not your turn|Roll the dice/);
  await playOut(room, (r) => (r.slots[r.game.turn].userId === a.id ? a : b));
  assert.equal(room.status, 'finished');
  const winnerId = room.slots[room.game.winners[0]].userId;
  const wu = await store.getUser(winnerId);
  assert.equal(wu.stats.won, 1);
  assert.ok(wu.coins > 200, 'winner earned coins');
  assert.throws(() => mgr.rematch(b), /host/);
  mgr.rematch(a);
  assert.equal(room.status, 'playing');
  mgr.leave(a.id); mgr.leave(b.id);
});

test('disconnected player is auto-played by the server and can reconnect', async () => {
  const a = await mk('Dina'), b = await mk('Eli');
  const room = mgr.create(a, { mode: 'friends', size: 2 });
  mgr.join(b, room.code); mgr.start(a);
  const idx = room.slots.findIndex((s) => s.userId === b.id);
  room.game.turn = idx;                       // make it Eli's turn
  mgr.sockets.get(b.id).connected = false; mgr.sockets.delete(b.id); mgr.detach(b.id);
  assert.equal(room.slots[idx].connected, false);
  await new Promise((r) => setTimeout(r, 2200));       // bot delay is ~1.1-1.8s
  assert.ok(room.game.moves > 0 || room.game.turn !== idx || room.game.dice !== null, 'server acted for the absent player');
  mgr.sockets.set(b.id, sock());
  assert.ok(mgr.attach(b));
  assert.equal(room.slots[idx].connected, true);
  clearTimeout(room.timer);
  mgr.leave(a.id); mgr.leave(b.id);
});

test('quick match pairs real players by size', async () => {
  const a = await mk('Q1'), b = await mk('Q2');
  await mgr.quick(a, 2);
  assert.equal(mgr.queues[2].length, 1);
  await mgr.quick(b, 2);
  const room = mgr.roomOf(a.id);
  assert.ok(room && room.status === 'playing' && room === mgr.roomOf(b.id));
  clearTimeout(room.timer);
  mgr.leave(a.id); mgr.leave(b.id);
});

test('daily reward only once per day; shop checks coins and ownership', async () => {
  const u = await mk('Shopper');
  const r = await claimDaily(store, u);
  assert.equal(r.coins, 50);
  await assert.rejects(() => claimDaily(store, u), /Already claimed/);
  await assert.rejects(() => buyItem(store, u, 'av_crown'), /Not enough coins/);
  u.coins = 1000;
  await buyItem(store, u, 'av_fox');
  assert.equal(u.coins, 800);
  await assert.rejects(() => buyItem(store, u, 'av_fox'), /already own/);
});

import { after } from 'node:test';
after(async () => { await store.close(); });
