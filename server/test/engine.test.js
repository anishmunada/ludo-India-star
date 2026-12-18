import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';

const fresh = (n = 4) => E.createGame(E.seatColors(n));

test('needs a six to leave the yard; no legal move passes the turn', () => {
  const g = fresh();
  const ev = E.roll(g, 3);
  assert.ok(ev.some((e) => e.type === 'no-move'));
  assert.equal(g.turn, 1);
  assert.equal(g.phase, 'roll');
});

test('a six lets a token out and grants another roll', () => {
  const g = fresh();
  E.roll(g, 6);
  assert.deepEqual(g.legal, [0, 1, 2, 3]);
  E.move(g, 0);
  assert.equal(g.players[0].tokens[0], 0);
  assert.equal(g.turn, 0);
  assert.equal(g.phase, 'roll');
});

test('three sixes in a row forfeit the turn', () => {
  const g = fresh();
  E.roll(g, 6); E.move(g, 0);
  E.roll(g, 6); E.move(g, 0);
  const ev = E.roll(g, 6);
  assert.ok(ev.some((e) => e.type === 'triple-six'));
  assert.equal(g.turn, 1);
});

test('capture on a normal cell sends the opponent home and grants an extra turn', () => {
  const g = fresh();
  g.players[0].tokens[0] = 2;            // red abs 2
  g.players[1].tokens[0] = 39;           // green abs (13+39)%52 = 0 -> not 5
  g.players[1].tokens[1] = 44;           // green abs (13+44)%52 = 5
  E.roll(g, 3);
  const ev = E.move(g, 0);               // red lands on abs 5
  assert.equal(ev[0].captured.length, 1);
  assert.equal(g.players[1].tokens[1], -1);
  assert.equal(g.turn, 0);
});

test('no capture on safe cells (start cells and stars)', () => {
  const g = fresh();
  g.players[0].tokens[0] = 5;            // abs 5, lands on abs 8 (star)
  g.players[1].tokens[0] = 47;           // green abs (13+47)%52 = 8
  E.roll(g, 3);
  const ev = E.move(g, 0);
  assert.equal(ev[0].captured.length, 0);
  assert.equal(g.players[1].tokens[0], 47);
});

test('exact roll needed to reach home; overshoot is illegal', () => {
  const g = fresh();
  g.players[0].tokens = [54, -1, -1, -1];
  E.roll(g, 3);                           // 57 > 56 -> no legal move
  assert.equal(g.turn, 1);
  g.turn = 0; g.phase = 'roll';
  E.roll(g, 2);
  const ev = E.move(g, 0);
  assert.equal(g.players[0].tokens[0], 56);
  assert.ok(ev[0].reached);
  assert.equal(g.turn, 0);                // reaching home gives another roll
});

test('illegal tokens and out-of-phase actions are rejected', () => {
  const g = fresh();
  assert.throws(() => E.move(g, 0));
  E.roll(g, 6);
  assert.throws(() => E.move(g, 9));
  assert.throws(() => E.move(g, '0'));
  E.move(g, 0);
  g.phase = 'move';
  assert.throws(() => E.roll(g, 2));
});

test('finishing ranks players; game ends when one remains', () => {
  const g = fresh(2);
  g.players[0].tokens = [56, 56, 56, 55];
  E.roll(g, 1);
  const ev = E.move(g, 3);
  assert.ok(ev.some((e) => e.type === 'over'));
  assert.equal(g.over, true);
  assert.equal(g.players[0].rank, 1);
  assert.equal(g.players[1].rank, 2);
});

test('track geometry: every colour has 51 shared cells and its start is safe', () => {
  for (let c = 0; c < 4; c++) {
    assert.ok(E.isSafeAbs(E.absIndex(c, 0)));
    assert.ok(E.isSafeAbs(E.absIndex(c, 8)));
    assert.equal(E.absIndex(c, 51), null);
  }
});

test('1000 random bot games always terminate with valid ranks', () => {
  for (let n = 2; n <= 4; n++) {
    for (let k = 0; k < 330; k++) {
      const g = fresh(n);
      let guard = 0;
      while (!g.over && guard++ < 20000) {
        E.roll(g);
        if (g.phase === 'move') E.move(g, E.chooseMove(g));
        for (const p of g.players) for (const t of p.tokens) assert.ok(t >= -1 && t <= 56);
      }
      assert.ok(g.over, 'game did not finish');
      assert.deepEqual(g.players.map((p) => p.rank).sort(), g.players.map((_, i) => i + 1));
    }
  }
});
