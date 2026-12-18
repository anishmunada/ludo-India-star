import React, { useMemo } from 'react';
import { COLORS, HEX, HOME_COL, TRACK, YARD_ORIGIN, isStarCell, isStartCell, starPoints, tokenPoint } from '../board';

export const THEMES = {
  th_classic: { cell: '#ffffff', line: '#d8cfee', frame: '#3a2a86', yard: '#ffffff', star: '#b9a9e6' },
  th_ocean: { cell: '#f1fbff', line: '#a3d3e6', frame: '#0b4f6c', yard: '#e6f7ff', star: '#7fb8d1' },
  th_sunset: { cell: '#fff5ee', line: '#f0c2ad', frame: '#8a2b4a', yard: '#fff0e6', star: '#e29a7f' },
  th_midnight: { cell: '#2b3060', line: '#4a5199', frame: '#0d1030', yard: '#232852', star: '#ffd45e' },
};
const OFFS = [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]];

export default function Board({ vis, colors, movable, onToken, fx, theme = 'th_classic' }) {
  const T = THEMES[theme] || THEMES.th_classic;
  const static_ = useMemo(() => (
    <g>
      {COLORS.map((c, ci) => {
        const [r0, c0] = YARD_ORIGIN[ci];
        return (
          <g key={c}>
            <rect x={c0} y={r0} width="6" height="6" fill={HEX[c]} />
            <rect x={c0 + 0.9} y={r0 + 0.9} width="4.2" height="4.2" rx="0.7" fill={T.yard} />
            {[0, 1, 2, 3].map((k) => <circle key={k} cx={c0 + 2 + (k % 2) * 2} cy={r0 + 2 + (k >> 1) * 2} r="0.62" fill={HEX[c]} opacity="0.28" />)}
          </g>
        );
      })}
      {TRACK.map(([r, c], i) => (
        <g key={i}>
          <rect x={c} y={r} width="1" height="1" fill={isStartCell(i) ? HEX[COLORS[i / 13]] : T.cell} stroke={T.line} strokeWidth="0.04" />
          {isStarCell(i) && <polygon points={starPoints(c + 0.5, r + 0.5)} fill={T.star} />}
          {isStartCell(i) && <polygon points={starPoints(c + 0.5, r + 0.5)} fill="#fff" opacity="0.85" />}
        </g>
      ))}
      {HOME_COL.map((col, ci) => col.map(([r, c], k) => (
        <rect key={ci + '-' + k} x={c} y={r} width="1" height="1" fill={HEX[COLORS[ci]]} stroke="#fff" strokeOpacity="0.5" strokeWidth="0.04" />
      )))}
      <polygon points="6,6 7.5,7.5 6,9" fill={HEX.red} />
      <polygon points="6,6 9,6 7.5,7.5" fill={HEX.green} />
      <polygon points="9,6 9,9 7.5,7.5" fill={HEX.yellow} />
      <polygon points="6,9 9,9 7.5,7.5" fill={HEX.blue} />
      <polygon points={starPoints(7.5, 7.5, 0.42, 0.18)} fill="#fff" opacity="0.9" />
    </g>
  ), [T]);

  // group tokens that share a cell so they sit side by side instead of overlapping
  const items = [];
  if (vis) {
    const buckets = {};
    vis.tokens.forEach((ts, pi) => ts.forEach((pos, ti) => {
      const ci = colors[pi];
      const p = tokenPoint(ci, pos, ti);
      const key = pos >= 0 && pos < 56 ? `${p.x},${p.y}` : null;
      const item = { pi, ti, ci, pos, ...p, scale: 1 };
      if (key) (buckets[key] ||= []).push(item);
      items.push(item);
    }));
    Object.values(buckets).forEach((b) => { if (b.length > 1) b.forEach((it, k) => { it.x += OFFS[k % 4][0]; it.y += OFFS[k % 4][1]; it.scale = 0.68; }); });
  }

  return (
    <svg className="board" viewBox="-0.35 -0.35 15.7 15.7" role="img" aria-label="Ludo board">
      <rect x="-0.35" y="-0.35" width="15.7" height="15.7" rx="0.9" fill={T.frame} />
      <rect x="0" y="0" width="15" height="15" fill={T.cell} />
      {static_}
      {items.map((it) => {
        const can = movable(it.pi, it.ti);
        return (
          <g key={it.pi + '-' + it.ti} className="tk" style={{ transform: `translate(${it.x}px, ${it.y}px)` }}
             onClick={can ? () => onToken(it.ti) : undefined} role={can ? 'button' : undefined} aria-label={can ? 'Move this token' : undefined}>
            <g className={can ? 'tk-in movable' : 'tk-in'} style={{ transform: `scale(${it.scale})` }}>
              {can && <circle r="0.56" fill="none" stroke="#fff" strokeWidth="0.09" strokeDasharray="0.25 0.18" className="tk-ring" />}
              <ellipse cx="0" cy="0.27" rx="0.34" ry="0.12" fill="rgba(0,0,0,.3)" />
              <circle r="0.36" fill={HEX[COLORS[it.ci]]} stroke="#fff" strokeWidth="0.07" />
              <circle r="0.21" fill="none" stroke="rgba(0,0,0,.22)" strokeWidth="0.05" />
              <circle cx="-0.1" cy="-0.11" r="0.09" fill="#fff" opacity="0.55" />
              {can && <circle r="0.62" fill="transparent" />}
            </g>
          </g>
        );
      })}
      {fx.map((f) => (
        <g key={f.id} transform={`translate(${f.x} ${f.y})`} pointerEvents="none">
          <circle className="burst" r="0.35" fill="none" stroke={HEX[f.color]} strokeWidth="0.16" />
          <circle className="burst b2" r="0.35" fill="none" stroke="#fff" strokeWidth="0.1" />
          {[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} className="spark" r="0.09" fill="#ffd45e" style={{ '--a': a + 'deg' }} />)}
        </g>
      ))}
    </svg>
  );
}
