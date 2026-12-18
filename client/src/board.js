// Board geometry. Mirrors server/src/engine.js: 52 shared cells, seat colour c starts at 13*c.
export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const HEX = { red: '#e8404b', green: '#2fb457', yellow: '#f6b800', blue: '#2f7fe8' };
export const NAMES = { red: 'Red', green: 'Green', yellow: 'Yellow', blue: 'Blue' };

export const TRACK = [];
for (let c = 1; c <= 5; c++) TRACK.push([6, c]);
for (let r = 5; r >= 0; r--) TRACK.push([r, 6]);
TRACK.push([0, 7]);
for (let r = 0; r <= 5; r++) TRACK.push([r, 8]);
for (let c = 9; c <= 14; c++) TRACK.push([6, c]);
TRACK.push([7, 14]);
for (let c = 14; c >= 9; c--) TRACK.push([8, c]);
for (let r = 9; r <= 14; r++) TRACK.push([r, 8]);
TRACK.push([14, 7]);
for (let r = 14; r >= 9; r--) TRACK.push([r, 6]);
for (let c = 5; c >= 0; c--) TRACK.push([8, c]);
TRACK.push([7, 0]);
TRACK.push([6, 0]);

export const HOME_COL = [
  [1, 2, 3, 4, 5].map((c) => [7, c]),
  [1, 2, 3, 4, 5].map((r) => [r, 7]),
  [13, 12, 11, 10, 9].map((c) => [7, c]),
  [13, 12, 11, 10, 9].map((r) => [r, 7]),
];
const YARD = [[0, 0], [0, 9], [9, 9], [9, 0]];
const CENTER_OFF = [[-0.9, 0], [0, -0.9], [0.9, 0], [0, 0.9]];

/** Centre point (in cell units) of a token of seat `ci` at relative position `pos`. */
export function tokenPoint(ci, pos, ti = 0) {
  if (pos === -1) { const [r0, c0] = YARD[ci]; return { x: c0 + 2 + (ti % 2) * 2, y: r0 + 2 + (ti >> 1) * 2 }; }
  if (pos <= 50) { const [r, c] = TRACK[(ci * 13 + pos) % 52]; return { x: c + 0.5, y: r + 0.5 }; }
  if (pos <= 55) { const [r, c] = HOME_COL[ci][pos - 51]; return { x: c + 0.5, y: r + 0.5 }; }
  const [dx, dy] = CENTER_OFF[ci];
  const sp = [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]][ti];
  return { x: 7.5 + dx * 0.55 + sp[0] * 0.5, y: 7.5 + dy * 0.55 + sp[1] * 0.5 };
}
export const isStarCell = (i) => i % 13 === 8;
export const isStartCell = (i) => i % 13 === 0;
export const YARD_ORIGIN = YARD;
export const starPoints = (cx, cy, R = 0.34, r = 0.15) =>
  Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + (k * Math.PI) / 5; const d = k % 2 ? r : R; return `${(cx + d * Math.cos(a)).toFixed(3)},${(cy + d * Math.sin(a)).toFixed(3)}`; }).join(' ');
