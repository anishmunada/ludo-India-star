// Pure Ludo rules engine. No I/O. The server is the only place this runs for real games.
//
// Board model
//   Track: 52 shared cells, indexed 0..51 clockwise. Seat colour c starts at cell 13*c.
//   A token's position is RELATIVE to its owner:
//     -1        in the yard
//     0..50     on the shared track (0 = own start cell)
//     51..55    own home column
//     56        home (finished)
//   Safe cells: every start cell and the star cell 8 steps after it (abs % 13 is 0 or 8).
import { randomInt } from 'node:crypto';

export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const HOME = 56;
export const TRACK_LEN = 52;
export const rollDie = () => randomInt(1, 7);

export const seatColors = (n) => ({ 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] })[n];
export const absIndex = (ci, rel) => (rel >= 0 && rel <= 50 ? (ci * 13 + rel) % TRACK_LEN : null);
export const isSafeAbs = (a) => a % 13 === 0 || a % 13 === 8;

export function createGame(seatIdx) {
  return {
    players: seatIdx.map((ci) => ({ ci, color: COLORS[ci], tokens: [-1, -1, -1, -1], rank: null, captures: 0 })),
    turn: 0,
    phase: 'roll', // 'roll' | 'move'
    dice: null,
    sixes: 0,
    legal: [],
    winners: [],
    over: false,
    moves: 0,
  };
}

export function legalMoves(g, pi, dice) {
  const out = [];
  g.players[pi].tokens.forEach((pos, i) => {
    if (pos === HOME) return;
    if (pos === -1) { if (dice === 6) out.push(i); }
    else if (pos + dice <= HOME) out.push(i);
  });
  return out;
}

function nextActive(g, from) {
  const n = g.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (g.players[i].rank === null) return i;
  }
  return from;
}

function endTurn(g, extra, events) {
  g.legal = [];
  g.phase = 'roll';
  if (!extra) {
    g.sixes = 0;
    g.turn = nextActive(g, g.turn);
  }
  events.push({ type: 'turn', player: g.turn });
}

/** Roll the dice for the current player. `value` is injectable for tests only. */
export function roll(g, value = rollDie()) {
  if (g.over || g.phase !== 'roll') throw new Error('Not time to roll');
  const p = g.players[g.turn];
  const events = [{ type: 'roll', player: g.turn, color: p.color, value }];
  g.dice = value;
  g.sixes = value === 6 ? g.sixes + 1 : 0;
  if (g.sixes === 3) {
    events.push({ type: 'triple-six', player: g.turn });
    endTurn(g, false, events);
    return events;
  }
  g.legal = legalMoves(g, g.turn, value);
  if (!g.legal.length) {
    events.push({ type: 'no-move', player: g.turn });
    endTurn(g, false, events);
    return events;
  }
  g.phase = 'move';
  return events;
}

/** Move one token by the current dice. Throws on any illegal request. */
export function move(g, token) {
  if (g.over || g.phase !== 'move') throw new Error('Not time to move');
  if (!Number.isInteger(token) || !g.legal.includes(token)) throw new Error('Illegal move');
  const pi = g.turn;
  const p = g.players[pi];
  const from = p.tokens[token];
  const to = from === -1 ? 0 : from + g.dice;
  p.tokens[token] = to;
  g.moves++;

  const captured = [];
  const a = absIndex(p.ci, to);
  if (a !== null && !isSafeAbs(a)) {
    g.players.forEach((q, qi) => {
      if (qi === pi) return;
      q.tokens.forEach((pos, k) => {
        if (absIndex(q.ci, pos) === a) { q.tokens[k] = -1; captured.push({ player: qi, color: q.color, token: k, at: a }); }
      });
    });
  }
  p.captures += captured.length;
  const reached = to === HOME;
  const events = [{ type: 'move', player: pi, color: p.color, token, from, to, captured, reached }];

  if (p.tokens.every((t) => t === HOME)) {
    g.winners.push(pi);
    p.rank = g.winners.length;
    events.push({ type: 'finish', player: pi, rank: p.rank });
  }
  const active = g.players.filter((q) => q.rank === null);
  if (active.length <= 1) {
    if (active.length === 1) { const li = g.players.indexOf(active[0]); g.winners.push(li); active[0].rank = g.winners.length; }
    g.over = true; g.legal = []; g.phase = 'over';
    events.push({ type: 'over' });
    return events;
  }
  const extra = p.rank === null && (g.dice === 6 || captured.length > 0 || reached);
  endTurn(g, extra, events);
  return events;
}

/** Heuristic used by computer players, idle players and disconnected players. */
export function chooseMove(g) {
  const pi = g.turn, p = g.players[pi];
  let best = g.legal[0], bestScore = -Infinity;
  for (const t of g.legal) {
    const from = p.tokens[t];
    const to = from === -1 ? 0 : from + g.dice;
    let s = to;
    if (to === HOME) s += 120;
    if (from === -1) s += 60;
    const a = absIndex(p.ci, to);
    if (a !== null) {
      if (isSafeAbs(a)) s += 25;
      else {
        let cap = 0, danger = 0;
        g.players.forEach((q, qi) => {
          if (qi === pi) return;
          q.tokens.forEach((pos) => {
            const qa = absIndex(q.ci, pos);
            if (qa === null) return;
            if (qa === a) cap++;
            const d = (a - qa + TRACK_LEN) % TRACK_LEN;
            if (d >= 1 && d <= 6) danger++;
          });
        });
        s += cap * 90 - danger * 15;
      }
    }
    const fa = absIndex(p.ci, from);
    if (fa !== null && !isSafeAbs(fa)) s += 8;
    if (s > bestScore) { bestScore = s; best = t; }
  }
  return best;
}

/** True if all legal moves are equivalent (e.g. several tokens still in the yard), so the server can auto-play. */
export function isForced(g) {
  const positions = new Set(g.legal.map((t) => g.players[g.turn].tokens[t]));
  return positions.size === 1;
}
